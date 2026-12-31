export { products, sizes, styles, type Item } from './shirt';
export type Player = {
  token: string;
  code: string;
  player: string;
  by_name?: boolean;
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
