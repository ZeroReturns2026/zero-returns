import type { Review } from './fit';
// Keep identifiers stable for existing event orders, shares and comparison votes.
// An empty cut means the catalog specifies the style only.
export const polos = [
  ['Peter Millar', 'Summer Comfort', 'Classic'],
  ['Holderness & Bourne', 'Signature', ''],
  ['FootJoy', 'Performance', 'Traditional'],
  ['Nike', 'Dri-FIT Micro Pique 2.0', ''],
  ['Under Armour', 'Tech', 'Loose'],
  ['TravisMathew', 'Coto Performance', ''],
  ['Peter Millar', 'Crown Sport', 'Classic'],
  ['Under Armour', 'Performance', 'Athletic'],
  ['Nike', 'Dri-FIT Crosshatch Performance', ''],
].map(([brand, style, cut]) => ({
  brand,
  style,
  cut,
  line: [style, cut].filter(Boolean).join(' '),
}));
export const styles = polos.map(({ brand, line }) => [brand, line]);
export const products = styles.map(([brand, line]) => brand + ' · ' + line);
export const sizes = ['S', 'M', 'L', 'XL', '2XL'];
export type Label = { brand: string; style: string; cut: string; size: string; review?: Review };
export type Item = { product: string; size: string; review?: Review };
export const blankLabel = (): Label => ({ brand: '', style: '', cut: '', size: '' });
export function labelFor(item: Item): Label {
  const p = polos[products.indexOf(item.product)];
  return p ? { brand: p.brand, style: p.style, cut: p.cut, size: item.size } : blankLabel();
}

const spellings: Record<string, string[]> = {
  'Peter Millar': ['Peter Miller', 'Peter Milar', 'Peter Miler', 'Peter Milllar', 'PM'],
  'Holderness & Bourne': [
    'Holderness and Bourne',
    'Holderness Bourne',
    'H and B',
    'H&B',
    'H&B Golf',
  ],
  TravisMathew: ['Travis Matthew', 'Travis Mathew'],
  FootJoy: ['FJ'],
  'Under Armour': ['Under Armor', 'UA'],
  Nike: ['Nike Golf'],
  'Polo Ralph Lauren': ['Ralph Lauren', 'Polo RL', 'RLX', 'Ralph Lauren RLX'],
  'G/FORE': [],
  'Johnnie-O': ['Johnny O', 'Johnnio'],
  'Vineyard Vines': ['VV'],
  Lululemon: ['Lulu'],
  adidas: ['Adidas Golf'],
  Puma: ['Puma Golf'],
  Bonobos: [],
  Greyson: ['Greyson Clothiers'],
  Criquet: [],
  'B. Draddy': ['Billy Draddy'],
  'Southern Shirt Co': ['Southern Shirt', 'Southern Shirt Company'],
  Faherty: ['Faherty Brand'],
};
// Short fragments and uncertain spellings can suggest a brand but never set it.
const hints: Record<string, string[]> = {
  'Peter Millar': ['Miller', 'Milar', 'Millar', 'Miler'],
  TravisMathew: ['Travis', 'TM'],
  'Polo Ralph Lauren': ['Polo'],
};
export const key = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s.\-’'&/]+/g, '');
const brandMap = new Map<string, string>();
for (const [brand, aliases] of Object.entries(spellings))
  for (const s of [brand, ...aliases]) brandMap.set(key(s), brand);
export const exactBrand = (s: string) => brandMap.get(key(s)) ?? s.trim();
const tagAliases = new Map<string, string>();
for (const [tag, ...names] of [
  ['XXS', '2XS'],
  ['XS', 'extra small', 'x small'],
  ['S', 'small', 'sm'],
  ['M', 'medium', 'med'],
  ['L', 'large', 'lg'],
  ['XL', 'extra large', 'x large', 'xlarge', 'xtra large'],
  ['2XL', 'XXL', 'XX large', '2X large', 'double extra large', 'extra extra large'],
  ['3XL', 'XXXL', 'XXX large'],
  ['4XL', 'XXXXL'],
])
  for (const name of [tag, ...names]) tagAliases.set(name.toLowerCase().replace(/[\s-]/g, ''), tag);
// Do not conflate numeric, tall, regional, or plus sizing with an alpha tag.
export const tagSize = (s: string) =>
  tagAliases.get(s.normalize('NFKC').toLowerCase().replace(/[\s-]/g, '')) ?? s.trim();
export const sizeChoices = [...new Set(tagAliases.values())];
export const cuts = [
  'Classic',
  'Slim',
  'Tailored',
  'Athletic',
  'Regular',
  'Relaxed',
  'Loose',
  'Traditional',
];
export const cleanLabel = (l: Label): Label => ({
  brand: l.brand.trim(),
  style: l.style.trim(),
  cut: l.cut.trim(),
  size: l.size.trim(),
});
export const labelKey = (l: Label) =>
  JSON.stringify(
    [exactBrand(l.brand), l.style.trim(), l.cut.trim(), tagSize(l.size)].map((v) =>
      v.toLowerCase(),
    ),
  );
const styleKey = (s: string) =>
  key(
    s
      .trim()
      .replace(/(\d)\.(?=\d)/g, '$1∶')
      .replace(/\s+polo$/i, ''),
  )
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
const cutKey = (s: string) => key(s.trim().replace(/\s+fit$/i, ''));
export function identify(l: Label): Item | null {
  const size = tagSize(l.size);
  const product = identifyLine(l);
  return product && sizes.includes(size) ? { product, size } : null;
}
function identifyLine(l: Pick<Label, 'brand' | 'style' | 'cut'>) {
  const brand = exactBrand(l.brand);
  if (!l.style.trim()) return null;
  const name = styleKey(l.style),
    cut = cutKey(l.cut);
  const found = polos.filter((p) => {
    if (brand !== p.brand) return false;
    // A cut can be typed in its own box or included in a full line name.
    // Missing or conflicting tag information is never inferred from the brand.
    if (name === styleKey(p.style) && cut === cutKey(p.cut) && !!l.cut.trim() === !!p.cut)
      return true;
    if (!p.cut || (l.cut.trim() && cut !== cutKey(p.cut))) return false;
    return [p.line, p.line + ' fit', p.style + ' polo ' + p.cut + ' fit'].some(
      (v) => styleKey(v) === name,
    );
  });
  return found.length === 1 ? found[0].brand + ' · ' + found[0].line : null;
}
// Typo tolerance is used for suggestions only. A close string is not evidence of fit.
export function near(a: string, b: string) {
  if (a.length < 4 || Math.abs(a.length - b.length) > 2) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + Number(a[i - 1] !== b[j - 1]));
    row = next;
  }
  return row[b.length] <= (a.length >= 6 ? 2 : 1);
}
export function suggestBrands(input: string, extra: string[] = []) {
  const q = key(input);
  const all = [
    ...new Set([...polos.map((p) => p.brand), ...Object.keys(spellings), ...extra.map(exactBrand)]),
  ];
  if (!q) return all;
  return all
    .map((brand) => {
      const names = [
        brand,
        ...(Object.hasOwn(spellings, brand) ? spellings[brand] : []),
        ...(Object.hasOwn(hints, brand) ? hints[brand] : []),
      ].map(key);
      const rank = names.includes(q)
        ? 0
        : names.some((n) => n.startsWith(q))
          ? 1
          : names.some((n) => n.includes(q))
            ? 2
            : names.some((n) => near(q, n))
              ? 3
              : 4;
      return { brand, rank };
    })
    .filter((v) => v.rank < 4)
    .sort((a, b) => a.rank - b.rank)
    .map((v) => v.brand);
}

// Compatibility with saved profile rows and clients using the original string ID.
export function normalizeProduct(input: string) {
  const parts = input.split('·');
  if (parts.length !== 2) return input.trim();
  return identifyLine({ brand: parts[0], style: parts[1], cut: '' }) ?? input.trim();
}
