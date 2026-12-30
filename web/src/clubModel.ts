export const sizes = ['S', 'M', 'L', 'XL', '2XL'];
export const styles = [
  ['Peter Millar', 'Summer Comfort Classic'],
  ['Holderness & Bourne', 'Signature'],
  ['FootJoy', 'Performance Traditional'],
  ['Nike', 'Dri-FIT Micro Pique 2.0'],
  ['Under Armour', 'Tech Loose'],
  ['TravisMathew', 'Coto Performance'],
  ['Peter Millar', 'Crown Sport Classic'],
  ['Under Armour', 'Performance Athletic'],
  ['Nike', 'Dri-FIT Crosshatch Performance'],
];
export const products = styles.map(([brand, line]) => brand + ' · ' + line);
export type Item = { product: string; size: string };
export type Player = {
  token: string;
  code: string;
  player: string;
  num: number;
  role: string;
  size: string | null;
  outcome: string | null;
  rev: number;
};
export type Tour = {
  id: string;
  title: string;
  club: string;
  deadline: string;
  product: string;
  locked: boolean;
};
export const eastern = () =>
  new Date().toLocaleDateString('sv-SE', { timeZone: 'America/New_York' });
export const closed = (e: Tour) => !!e.locked || e.deadline < eastern();
export const fmt = (d: string) =>
  new Date(d + 'T12:00:00').toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
