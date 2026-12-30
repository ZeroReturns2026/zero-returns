import type { Item } from './shirt';

export const shapes = ['Trim', 'Classic', 'Relaxed'] as const;
export const areas = ['chest', 'shoulders', 'waist', 'sleeves', 'length'] as const;
export const areaName = {
  chest: 'Chest',
  shoulders: 'Shoulders',
  waist: 'Waist',
  sleeves: 'Sleeve length',
  length: 'Shirt length',
};
export const ratings = [
  'too_tight',
  'slightly_snug',
  'perfect',
  'slightly_loose',
  'too_loose',
] as const;
export const ratingText = {
  too_tight: 'Too tight to wear',
  slightly_snug: 'A little tight, but I wear it',
  perfect: 'Perfect',
  slightly_loose: 'A little loose, but I wear it',
  too_loose: 'Too loose to wear',
};
export type Area = (typeof areas)[number];
export type Preferences = { shape?: (typeof shapes)[number]; area?: Area };
export type Review = {
  overall?: (typeof ratings)[number];
  again?: 'Yes' | 'No' | 'Unsure';
} & Partial<Record<Area, 'less' | 'right' | 'more'>>;
export const answers = (a: Area) =>
  a === 'sleeves' || a === 'length'
    ? ['Too short', 'Just right', 'Too long']
    : ['Too tight', 'Just right', 'Too loose'];
export const issue = (r: Review) => areas.filter((a) => r[a] && r[a] !== 'right');
export const hasReview = (r?: Review) => !!r && Object.values(r).some(Boolean);
// Pre-review records were explicitly saved as favorite sizes. A new unreviewed
// record is {}, not a favorite. Neither is a purchase or an event order.
export function favorite(item: Pick<Item, 'review'>) {
  const r = item.review;
  if (r === undefined) return true;
  if (r.again === 'No' || r.again === 'Unsure' || issue(r).length > 0) return false;
  return r.overall ? r.overall === 'perfect' : r.again === 'Yes';
}
export function describe(r?: Review) {
  if (!r) return 'Saved favorite';
  const chunks: string[] = [];
  if (r.overall) chunks.push(ratingText[r.overall]);
  if (r.again)
    chunks.push(
      r.again === 'Yes'
        ? 'Would choose again'
        : r.again === 'No'
          ? 'Wouldn’t choose again'
          : 'Unsure about this size',
    );
  for (const a of areas)
    if (r[a])
      chunks.push(
        areaName[a] +
          ' ' +
          answers(a)[r[a] === 'less' ? 0 : r[a] === 'right' ? 1 : 2].toLowerCase(),
      );
  return chunks.join(' · ') || 'Not rated yet';
}
export function fitTip(r: Review) {
  if (!hasReview(r)) return 'Unrated polos stay in your wardrobe until you rate them.';
  if (favorite({ review: r })) return 'This size can be used as a favorite for comparisons.';
  const issues = issue(r);
  if (issues.length) {
    const directions = issues.map((a) =>
      a === 'sleeves' || a === 'length'
        ? (r[a] === 'less' ? 'longer ' : 'shorter ') +
          (a === 'sleeves' ? 'sleeves' : 'shirt length')
        : (r[a] === 'less' ? 'more room at the ' : 'less room at the ') + areaName[a].toLowerCase(),
    );
    return 'Look for ' + directions.join(' and ') + '. Try another cut before changing sizes.';
  }
  if (r.overall === 'too_tight' || r.overall === 'slightly_snug')
    return 'Try a roomier cut before sizing up. This size won’t count as a favorite.';
  if (r.overall === 'too_loose' || r.overall === 'slightly_loose')
    return 'Try a trimmer cut before sizing down. This size won’t count as a favorite.';
  return 'We’ll keep this in your wardrobe and leave it out of size comparisons.';
}
export const basis = (prefs: Preferences) => {
  const details = [];
  if (prefs.shape) details.push('prefer a ' + prefs.shape.toLowerCase() + ' fit');
  if (prefs.area)
    details.push('rated the ' + areaName[prefs.area].toLowerCase() + ' on this polo just right');
  return details.length ? ' who ' + details.join(' and ') : '';
};
export type Match = {
  pick: string | null;
  total: number;
  best: number;
  repeat?: boolean;
  counts?: number[];
};
export function matchText(m: Match, prefs: Preferences, demo = false) {
  const group = (demo ? 'sample golfers' : 'golfers') + basis(prefs);
  if (!m.total)
    return 'Fewer than 10 ' + group + ' matched your favorites. Try the polo on before deciding.';
  if (!m.pick)
    return (
      'The ' + m.total + ' ' + group + ' didn’t agree on a size. A try-on is the safest choice.'
    );
  return (
    m.best +
    ' of ' +
    m.total +
    ' ' +
    group +
    ' ' +
    (m.repeat ? 'would choose ' : 'liked ') +
    m.pick +
    (m.repeat ? ' again.' : '.')
  );
}
export function orderFavorites(items: Item[], prefs: Preferences) {
  const rank = (i: Item) =>
    Number(i.review?.again === 'Yes') * 2 +
    Number(!!prefs.area && i.review?.[prefs.area] === 'right');
  return items.filter(favorite).sort((a, b) => rank(b) - rank(a));
}
export const sameSize = (i: Item, j: Item) => i.product === j.product && i.size === j.size;
export function remember(items: Item[], added: Item[]) {
  const result = items.slice();
  for (const i of added) {
    const idx = result.findIndex((j) => j.product === i.product);
    if (idx === -1) result.push(i);
    else if (i.review !== undefined || !sameSize(i, result[idx])) result[idx] = i;
  }
  return result;
}
export type Group = { size: string; n: number; repeat: number };
// One vote per consenting person. Require a minimum group even for a narrow
// preference. Use stated repeat choices first when that group is large enough.
export function summarize(groups: Group[], sizes: string[]): Match & { counts: number[] } {
  const repeat = groups.reduce((n, g) => n + Number(g.repeat), 0) >= 10;
  const counts = sizes.map((s) =>
    groups.filter((g) => g.size === s).reduce((n, g) => n + Number(repeat ? g.repeat : g.n), 0),
  );
  const total = counts.reduce((a, b) => a + b, 0),
    best = Math.max(...counts);
  if (total < 10)
    return { total: 0, best: 0, pick: null, counts: sizes.map(() => 0), repeat: false };
  return {
    total,
    best,
    pick: best / total >= 0.65 ? sizes[counts.indexOf(best)] : null,
    counts,
    repeat,
  };
}
