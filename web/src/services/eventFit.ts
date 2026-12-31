import { query } from '../db';
import { summarize, matchText, type Preferences, type Group } from '../fit';
import { exactBrand, identify, products, sizes, tagSize, type Label } from '../shirt';

type Filter = { products: string[]; size: string };

// Each filter must be satisfied by a confirmed favorite. Broadening a filter
// never adds unverified labels to the voting pool or drops fit preferences.
export async function compareFavorites(
  uid: number,
  target: string,
  filters: Filter[],
  pref: Preferences,
) {
  if (!filters.length) return summarize([], sizes);
  const result = await query<Group>(
    `WITH favorites AS (
        SELECT u.id, i.brand || ' · ' || i.product_name AS product, i.size_label AS size,
          c.detail_opt_in AS detailed, s.polo_preferences AS prefs,i.wear_review AS notes
        FROM club_passports c JOIN auth_users u ON c.uid=u.id JOIN profile_items i ON i.profile_id=u.profile_id
          JOIN shopper_profiles s ON s.id=i.profile_id
        WHERE c.consent AND NOT i.pending_label AND i.club_favorite AND i.fit_rating='perfect' AND u.id<>$1
        ) SELECT f.size,COUNT(DISTINCT f.id)::int AS n,
        COUNT(DISTINCT f.id) FILTER (WHERE f.detailed AND f.notes->>'again'='Yes')::int AS repeat
        FROM favorites f WHERE f.product=$2
        AND ($4::text IS NULL OR (f.detailed AND f.prefs->>'shape'=$4))
        AND ($5::text IS NULL OR (f.detailed AND f.notes->>($5::text)='right'))
        AND NOT EXISTS(
          SELECT 1 FROM jsonb_to_recordset($3::jsonb) AS r(products jsonb,size text) WHERE NOT EXISTS(
          SELECT 1 FROM favorites m WHERE m.id=f.id AND r.products ? m.product AND m.size=r.size))
        GROUP BY f.size`,
    [uid, target, JSON.stringify(filters), pref.shape ?? null, pref.area ?? null],
  );
  return summarize(result, sizes);
}

export type FitResult = { selection: string | null; title: string; reason: string };
const unique = (values: string[]) => [...new Set(values)];
export async function eventFit(
  uid: number,
  target: string,
  labels: Label[],
  pref: Preferences,
): Promise<FitResult> {
  const [brand, line] = target.split(' · ');
  const refs = labels.map((l) => ({
    brand: exactBrand(l.brand),
    size: tagSize(l.size),
    product: identify(l)?.product,
  }));
  const own = unique(refs.filter((r) => r.product === target).map((r) => r.size));
  if (own.length === 1)
    return {
      selection: own[0],
      title: 'Your size in this polo · ' + own[0],
      reason:
        'You already wear this style in ' + own[0] + '. Confirm it below or choose another size.',
    };

  const same = unique(refs.filter((r) => r.brand === brand).map((r) => r.size));
  const sameSize = same.length === 1 && sizes.includes(same[0]) ? same[0] : null;
  const exact: Filter[] = [];
  const partial: Filter[] = [];
  for (const r of refs) {
    if (!sizes.includes(r.size) || r.product === target) continue;
    if (r.product) exact.push({ products: [r.product], size: r.size });
    // A reference to the event brand must never select a group by its own outcome.
    if (r.brand !== brand) {
      const candidates = products.filter((p) => p.split(' · ')[0] === r.brand);
      if (candidates.length) partial.push({ products: candidates, size: r.size });
    }
  }
  // Broaden an undersized comparison only. Never shop for a different result
  // when a sufficiently large set of style matches disagrees.
  let group = await compareFavorites(uid, target, exact, pref);
  const broad =
    !group.total &&
    partial.length > 0 &&
    (partial.some((r) => r.products.length > 1) || !exact.length || partial.length > exact.length);
  if (broad) group = await compareFavorites(uid, target, partial, pref);
  if (group.pick && (!same.length || sameSize === group.pick)) {
    const source = broad
      ? 'We compared brand and size across styles. '
      : 'We used your identified polo styles. ';
    return {
      selection: group.pick,
      title: 'Suggested size · ' + group.pick,
      reason: source + matchText(group, pref),
    };
  }
  if (sameSize && !group.pick) {
    return {
      selection: sameSize,
      title: 'Starting size · ' + sameSize,
      reason:
        'You wear ' +
        sameSize +
        ' in ' +
        brand +
        '. The ' +
        line +
        ' may have a different cut. Confirm your choice or request a try-on.',
    };
  }
  if (group.pick && sameSize) {
    return {
      selection: null,
      title: 'Compare ' + sameSize + ' and ' + group.pick,
      reason:
        'You wear ' +
        sameSize +
        ' in ' +
        brand +
        '. ' +
        matchText(group, pref) +
        ' Choose the fit you prefer or request a try-on.',
    };
  }
  const usual = unique(refs.map((r) => r.size));
  if (!same.length && usual.length === 1 && sizes.includes(usual[0]) && !group.total) {
    return {
      selection: usual[0],
      title: 'Your usual size · ' + usual[0],
      reason:
        'This is the size you entered. We have limited fit data for this comparison, so the event polo may fit differently.',
    };
  }
  const options = same.length ? same : usual;
  const available = options.filter((s) => sizes.includes(s));
  return {
    selection: null,
    title: 'Choose your event size',
    reason:
      available.length > 1
        ? 'Your favorites include ' +
          new Intl.ListFormat('en-US').format(available) +
          '. Pick the size you prefer or request a try-on.'
        : !available.length
          ? 'Your tag size isn’t offered for this event. Request a try-on or choose an available size.'
          : 'Sizes vary across these polos. Pick your preferred size or request a try-on.',
  };
}
