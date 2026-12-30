import { Request, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { queryOne } from './db';

export function secret() {
  const key = process.env.JWT_SECRET;
  if (!key?.trim()) throw Error('Set JWT_SECRET before starting Zero Returns');
  return key;
}
export type Member = { id: number; email: string; profile_id: number };
export async function member(req: Request): Promise<Member | null> {
  const token = req.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return null;
  let payload;
  try {
    payload = jwt.verify(token, secret(), { algorithms: ['HS256'] });
  } catch {
    return null;
  }
  if (typeof payload === 'string' || !Number.isInteger(payload.userId)) return null;
  return queryOne<Member>(
    'SELECT id,email,profile_id FROM auth_users WHERE id=$1 AND profile_id IS NOT NULL',
    [payload.userId],
  );
}
export function admin(id: number) {
  return (process.env.ZR_ADMIN_IDS || '')
    .split(',')
    .map((x) => x.trim())
    .includes(String(id));
}
export const guard: RequestHandler = async (req, res, next) => {
  try {
    const user = await member(req);
    if (!user) return void res.status(401).json({ error: 'Sign in to your Zero Returns account.' });
    const base = req.baseUrl.toLowerCase();
    const read = req.method === 'GET' || req.method === 'HEAD';
    const requested = decodeURIComponent(req.path).replace(/\/+$/, '').toLowerCase();
    const adminOnly =
      base === '/api/conversions' ||
      (base === '/api/profiles' && read && ['', '/export'].includes(requested));
    if (adminOnly) {
      if (!admin(user.id)) return void res.sendStatus(403);
    } else if (base === '/api/profiles' && read) {
      if (requested !== '/' + user.email) return void res.sendStatus(403);
    } else if (base === '/api/profiles' && req.method === 'DELETE') {
      // The item route verifies its profile owner before deletion.
    } else {
      const who = read ? req.query.email : req.body?.email;
      if (typeof who !== 'string' || who.trim().toLowerCase() !== user.email)
        return void res.sendStatus(403);
    }
    res.set('Cache-Control', 'private, no-store');
    next();
  } catch {
    res.sendStatus(400);
  }
};
