import { query } from '../db';
import { summarize, matchText, type Preferences, type Group } from '../fit';
import { exactBrand, identify, products, sizes, tagSize, type Label } from '../shirt';

type Filter = { products: string[]; size: string };

// Evaluate overlap in a single snapshot. A person contributes once per group,
// even when several shirts match. The caller never receives individual records.
type Pool = Group & { tier: number };
async function pools(
  uid: number,
  target: string,
  exact: Filter[],
  brands: Filter[],
  pref: Preferences,
) {
  if (!exact.length && !brands.length) return [];
  const result = await query<Pool>(
    `WITH favorites AS (
       SELECT u.id, i.brand || ' · ' || i.product_name AS product, i.size_label AS size,
         c.detail_opt_in AS detailed, s.polo_preferences AS prefs, i.wear_review AS notes
       FROM club_passports c JOIN auth_users u ON c.uid=u.id JOIN profile_items i ON i.profile_id=u.profile_id
       JOIN shopper_profiles s ON s.id=i.profile_id
       WHERE c.consent AND NOT i.pending_label AND i.club_favorite AND i.fit_rating='perfect' AND u.id<>$1
     ), refs AS (
       SELECT * FROM jsonb_to_recordset($3::jsonb) AS r(products jsonb,size text,precise boolean)
     ), overlap AS (
       SELECT f.id, f.size, f.detailed AND f.notes->>'again'='Yes' AS repeat_vote,
         ($4::text IS NULL OR (f.detailed AND f.prefs->>'shape'=$4))
           AND ($5::text IS NULL OR (f.detailed AND f.notes->>($5::text)='right')) AS preferred,
         count(*) FILTER (WHERE r.precise AND r.hit) AS exact_hits,
         count(*) FILTER (WHERE NOT r.precise AND r.hit) AS brand_hits
       FROM favorites f CROSS JOIN LATERAL (
         SELECT ref.precise, EXISTS (
           SELECT 1 FROM favorites m WHERE m.id=f.id AND ref.products ? m.product AND m.size=ref.size
         ) AS hit FROM refs ref
       ) r
       WHERE f.product=$2 GROUP BY f.id, f.size, f.detailed, f.notes, f.prefs
     )
     SELECT tier::int, size, count(DISTINCT id)::int AS n,
       count(DISTINCT id) FILTER (WHERE repeat_vote)::int AS repeat
     FROM overlap CROSS JOIN generate_series(0,7) AS levels(tier)
     WHERE (tier>=4 OR preferred) AND CASE tier%4
       WHEN 0 THEN exact_hits>0 AND exact_hits=$6
       WHEN 1 THEN exact_hits>0
       WHEN 2 THEN brand_hits>0 AND brand_hits=$7
       ELSE brand_hits>0 OR exact_hits>0 END
     GROUP BY tier,size`,
    [
      uid,
      target,
      JSON.stringify([
        ...exact.map((r) => ({ ...r, precise: true })),
        ...brands.map((r) => ({ ...r, precise: false })),
      ]),
      pref.shape ?? null,
      pref.area ?? null,
      exact.length,
      brands.length,
    ],
  );
  return Array.from({ length: 8 }, (_, n) =>
    summarize(
      result.filter((r) => r.tier === n),
      sizes,
    ),
  );
}

// Gift links use the original strict comparison, including the preference filters.
export async function compareFavorites(
  uid: number,
  target: string,
  filters: Filter[],
  pref: Preferences,
) {
  return (await pools(uid, target, filters, [], pref))[0] ?? summarize([], sizes);
}

export type FitResult = { selection: string | null; title: string; reason: string };
const unique = (values: string[]) => [...new Set(values)];
export async function eventFit(
  uid: number,
  target: string,
  labels: Label[],
  pref: Preferences,
  context: 'passport' | 'event' = 'event',
): Promise<FitResult> {
  const inEvent = context === 'event';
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
  const candidates = await pools(uid, target, exact, partial, pref);
  // Stop at the first sufficiently large group, even if its votes are split.
  const tier = candidates.findIndex((g) => g.total > 0);
  const group = candidates[tier] ?? summarize([], sizes);
  const relaxed = tier >= 4;
  const explanation = [
    'We used your identified polo styles. ',
    'These golfers matched at least one of your polo styles and sizes. ',
    'We compared brand and size across styles. ',
    'These golfers matched at least one of your brand and size pairs. ',
  ][tier % 4];
  const resultText = group.pick
    ? explanation +
      (relaxed ? 'This wider comparison leaves out fit preferences. ' : '') +
      matchText(group, relaxed ? {} : pref)
    : '';
  if (group.pick && (!same.length || sameSize === group.pick)) {
    return { selection: group.pick, title: 'Suggested size · ' + group.pick, reason: resultText };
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
        ' may have a different cut.' +
        (inEvent ? ' Confirm your choice or request a try-on.' : ''),
    };
  }
  if (group.pick && sameSize) {
    return {
      selection: null,
      title: 'Compare ' + sameSize + ' and ' + group.pick,
      reason: 'You wear ' + sameSize + ' in ' + brand + '. ' + resultText + ' Try both if you can.',
    };
  }
  const usual = unique(refs.map((r) => r.size));
  if (!same.length && usual.length === 1 && sizes.includes(usual[0]) && !group.total) {
    return {
      selection: usual[0],
      title: 'Your usual size · ' + usual[0],
      reason:
        'This is the size you entered. We have limited fit data for this comparison, so this polo may fit differently.',
    };
  }
  const options = same.length ? same : usual;
  const available = options.filter((s) => sizes.includes(s));
  return {
    selection: null,
    title:
      available.length > 1
        ? 'Compare ' + new Intl.ListFormat('en-US').format(available)
        : inEvent
          ? 'Choose your event size'
          : 'Check the fit',
    reason:
      available.length > 1
        ? 'Your favorites span these sizes. There isn’t enough agreement to recommend one.' +
          (inEvent ? ' Choose your size or request a try-on.' : ' Try both sizes if possible.')
        : !available.length
          ? 'Your tag size is outside the listed range.' +
            (inEvent
              ? ' Request a try-on or choose an available size.'
              : ' Check with the shop for this style.')
          : 'Sizes vary across these polos. A try-on can help you decide.',
  };
}
