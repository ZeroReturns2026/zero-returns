import { people } from './people';
import { favorite } from '../fit';
import { compareFavorites, eventFit } from '../services/eventFit';
import { preferenceSchema, reviewSchema } from '../fitValidation';
import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { db, query, queryOne } from '../db';
import { member, admin } from '../access';
import { products, sizes, eastern, Item } from '../clubModel';
import { normalizeProduct, tagSize } from '../shirt';

const id = z.string().uuid();
const label = z
  .string()
  .trim()
  .min(1)
  .max(90)
  .regex(/^[^\x00-\x1f]+$/);
const optionalText = z
  .string()
  .trim()
  .max(90)
  .regex(/^[^\x00-\x1f]*$/);
const privateLabels = z
  .array(
    z
      .object({
        brand: label,
        style: optionalText,
        cut: optionalText.max(48),
        size: label.max(24),
        review: reviewSchema.optional(),
      })
      .strict(),
  )
  .max(100);
const product = label.transform(normalizeProduct).refine((v) => products.includes(v));
const size = label.transform(tagSize).refine((v) => sizes.includes(v));
const deadline = z
  .string()
  .date()
  .refine((v) => v >= eastern());
const items = z
  .array(z.object({ product, size }))
  .max(products.length)
  .refine((a) => new Set(a.map((v) => v.product)).size === a.length);
const wardrobeItems = z
  .array(z.object({ product, size, review: reviewSchema.optional() }))
  .max(products.length)
  .refine((a) => new Set(a.map((v) => v.product)).size === a.length);
const roster = z
  .array(z.object({ player: label, role: label.max(32) }))
  .min(1)
  .max(500);
const create = z.object({ club: label, title: label, product, deadline, roster });
const eventCols = 'id,title,club,product,deadline::text,locked';
const playerCols = 'token,event,player,role,num,size,outcome,rev';
const open = "NOT locked AND deadline >= (now() AT TIME ZONE 'America/New_York')::date";
const code = () => randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase();
const revision = z.number().int().nonnegative();
const event = (key: string) =>
  queryOne('SELECT ' + eventCols + ' FROM club_events WHERE id=$1', [key]);
const canonical = (brand: string, line: string) => normalizeProduct(brand + ' · ' + line);

async function wardrobeFor(uid: number, profileId: number) {
  const pass = await queryOne(
    'SELECT consent,rev,private_labels,detail_opt_in FROM club_passports WHERE uid=$1',
    [uid],
  );
  const saved = await query(
    "SELECT brand,product_name,size_label,wear_review FROM profile_items WHERE profile_id=$1 AND NOT pending_label AND (club_favorite OR ($2 AND (fit_rating='perfect' OR wear_review IS NOT NULL))) ORDER BY club_favorite DESC,id DESC",
    [profileId, !pass?.rev],
  );
  const wardrobe: Item[] = [];
  for (const row of saved) {
    const product = canonical(row.brand, row.product_name);
    if (
      products.includes(product) &&
      sizes.includes(tagSize(row.size_label)) &&
      !wardrobe.some((v) => v.product === product)
    )
      wardrobe.push({
        product,
        size: tagSize(row.size_label),
        review: row.wear_review ?? undefined,
      });
  }
  return { wardrobe, pass };
}

const giftCard = z.object({
  name: z
    .string()
    .trim()
    .max(32)
    .regex(/^[^\x00-\x1f@]*$/)
    .default(''),
  fit: z.enum(['', 'Trim', 'Classic', 'Relaxed']).default(''),
  style: z
    .string()
    .trim()
    .max(100)
    .regex(/^[^\x00-\x1f@]*$/)
    .default(''),
  items,
});

// Do not expose player records or issue edit credentials from a name.
const nameKey = (value: string) =>
  value.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ').replace(/[’‘]/g, "'");
const byNameLimit = rateLimit({
  windowMs: 60000,
  limit: 120,
  skip: (req) => req.body?.op !== 'submitName',
  message: { error: 'Please wait a minute before submitting another size.' },
});
export const clubRouter = Router();
clubRouter.use(byNameLimit);
clubRouter.use(
  rateLimit({ windowMs: 60000, limit: 2400, standardHeaders: true, legacyHeaders: false }),
);
clubRouter.post('/', async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const error = (status: number, message: string) => res.status(status).json({ error: message });
  if (!req.is('application/json') || req.get('sec-fetch-site') === 'cross-site')
    return error(403, 'Open this page directly.');
  try {
    const b = req.body,
      op = b.op,
      user = await member(req);
    if (op === 'readGift') {
      const share = await queryOne(
        'SELECT card,expires_at FROM club_passport_shares WHERE token=$1 AND expires_at > now()',
        [id.parse(b.token)],
      );
      return share ? res.json(share) : error(404, 'Ask for a new Fit Passport link.');
    }
    if (op === 'init') {
      const staging = process.env.ZR_STAGING === '1';
      if (!user) return res.json({ staging, auth: false, events: [], wardrobe: [] });
      const events = await query(
        'SELECT ' + eventCols + ' FROM club_events WHERE owner=$1 ORDER BY created DESC',
        [user.id],
      );
      const { wardrobe, pass } = await wardrobeFor(user.id, user.profile_id);
      return res.json({
        auth: true,
        staging,
        outings: await query(
          `SELECT e.title,e.club,e.product,e.deadline::text,e.locked,p.size,p.token
          FROM club_bookmarks b JOIN club_players p ON p.token=b.token JOIN club_events e ON e.id=p.event
          WHERE b.uid=$1 ORDER BY e.deadline DESC`,
          [user.id],
        ),
        admin: admin(user.id),
        email: user.email,
        events,
        wardrobe,
        labels: pass?.private_labels ?? [],
        preferences:
          (
            await queryOne('SELECT polo_preferences FROM shopper_profiles WHERE id=$1', [
              user.profile_id,
            ])
          )?.polo_preferences ?? {},
        detailOptIn: !!pass?.detail_opt_in,
        consent: !!pass?.consent,
        rev: pass?.rev || 0,
      });
    }
    if (op === 'event') {
      const t = await event(id.parse(b.id));
      return t ? res.json(t) : error(404, 'Check the event link.');
    }
    if (op === 'submitName') {
      const key = id.parse(b.id),
        entered = label.parse(b.name),
        choice = b.size === 'Try-on' ? 'Try-on' : size.parse(b.size);
      const conn = await db.connect();
      try {
        await conn.query('BEGIN');
        const active = await conn.query(
          'SELECT id FROM club_events WHERE id=$1 AND ' + open + ' FOR UPDATE',
          [key],
        );
        if (!active.rows.length) {
          await conn.query('ROLLBACK');
          return error(409, 'Ordering has closed. Contact your event organizer.');
        }
        const players = await conn.query(
          'SELECT num,player,size FROM club_players WHERE event=$1 FOR UPDATE',
          [key],
        );
        const matches = players.rows.filter((p) => nameKey(p.player) === nameKey(entered));
        if (matches.length === 1 && !matches[0].size) {
          await conn.query(
            'UPDATE club_players SET size=$3,by_name=true,rev=rev+1 WHERE event=$1 AND num=$2 AND size IS NULL',
            [key, matches[0].num, choice],
          );
        } else if (matches.length !== 1 || matches[0].size !== choice) {
          await conn.query(
            'INSERT INTO club_review(id,event,entered,choice) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',
            [randomUUID(), key, entered, choice],
          );
        }
        await conn.query('COMMIT');
        return res.json({ received: true });
      } catch (e) {
        await conn.query('ROLLBACK');
        throw e;
      } finally {
        conn.release();
      }
    }
    if (op === 'invite') {
      const player = b.code
        ? await queryOne('SELECT ' + playerCols + ' FROM club_players WHERE event=$1 AND code=$2', [
            id.parse(b.id),
            label.parse(b.code).toUpperCase(),
          ])
        : await queryOne('SELECT ' + playerCols + ' FROM club_players WHERE token=$1', [
            id.parse(b.token),
          ]);
      if (!player) return error(404, 'Check your invitation or ask for a new player link.');
      return res.json({ event: await event(player.event), player });
    }
    if (op === 'save' || op === 'feedback') {
      const token = id.parse(b.token),
        rev = revision.parse(b.rev);
      const updating = op === 'save';
      const choice = updating
        ? b.size === 'Try-on'
          ? 'Try-on'
          : size.parse(b.size)
        : z.enum(['Just right', 'Too small', 'Too large']).parse(b.outcome);
      const fields = updating ? 'size=$1, outcome=NULL,by_name=false' : 'outcome=$1';
      const gate = updating ? open : 'NOT (' + open + ") AND size IS NOT NULL AND size <> 'Try-on'";
      const player = await queryOne(
        'UPDATE club_players SET ' +
          fields +
          ',rev=rev+1 WHERE token=$2 AND rev=$3 AND EXISTS (SELECT 1 FROM club_events WHERE id=club_players.event AND ' +
          gate +
          ' FOR SHARE) RETURNING ' +
          playerCols,
        [choice, token, rev],
      );
      if (!player)
        return error(409, 'The order closed or this selection changed. Reload your invitation.');
      return res.json({ player });
    }
    if (op === 'eventFit') {
      const input = z
        .array(
          z
            .object({
              brand: label,
              size: label.max(24),
              style: optionalText.default(''),
              cut: optionalText.max(48).default(''),
            })
            .strict(),
        )
        .min(1)
        .max(3)
        .parse(b.labels);
      return res.json(
        await eventFit(
          user?.id || 0,
          product.parse(b.target),
          input,
          preferenceSchema.parse(b.preferences ?? {}),
          z.enum(['passport', 'event']).default('event').parse(b.context),
        ),
      );
    }
    if (op === 'match') {
      const target = product.parse(b.target),
        refs = items.parse(b.items);
      if (refs.length < 1 || refs.length > 3 || refs.some((i) => i.product === target))
        return error(400, 'Choose 1–3 other styles.');
      const pref = preferenceSchema.parse(b.preferences ?? {});
      const filters = refs.map((r) => ({ products: [r.product], size: r.size }));
      return res.json(await compareFavorites(user?.id || 0, target, filters, pref));
    }
    if (!user) return error(401, 'Please sign in again.');
    if (typeof op === 'string' && op.startsWith('people')) return await people(op, b, user.id, res);
    // Only load account details on demand. Keep measurements out of event and share payloads.
    if (op === 'personalDetails') {
      const profile = await queryOne(
        'SELECT first_name, last_name, height, weight, build_type, chest_measurement FROM shopper_profiles WHERE id=$1',
        [user.profile_id],
      );
      const earlier = await query(
        'SELECT id,brand,product_name,size_label,fit_rating,wear_review FROM profile_items WHERE profile_id=$1 AND NOT club_favorite ORDER BY id DESC',
        [user.profile_id],
      );
      return res.json({ profile, earlier });
    }
    if (op === 'editDetails') {
      const measurement = optionalText.max(32);
      const d = z
        .object({
          first_name: optionalText,
          last_name: optionalText,
          height: measurement,
          weight: measurement,
          build_type: measurement,
          chest_measurement: measurement,
        })
        .strict()
        .parse(b.details);
      await query(
        `UPDATE shopper_profiles SET first_name=$1,last_name=$2,height=$3,weight=$4,
            build_type=$5,chest_measurement=$6,updated_at=now() WHERE id=$7`,
        [
          d.first_name,
          d.last_name,
          d.height,
          d.weight,
          d.build_type,
          d.chest_measurement,
          user.profile_id,
        ],
      );
      return res.json({ ok: true });
    }
    if (op === 'bookmark') {
      const token = id.parse(b.token);
      if (z.boolean().parse(b.keep)) {
        const found = await queryOne(
          'INSERT INTO club_bookmarks(uid,token) SELECT $1,token FROM club_players WHERE token=$2 ON CONFLICT(uid,token) DO UPDATE SET token=excluded.token RETURNING uid',
          [user.id, token],
        );
        if (!found) return error(404, 'Ask for a current invitation.');
      } else await query('DELETE FROM club_bookmarks WHERE uid=$1 AND token=$2', [user.id, token]);
      return res.json({ ok: true });
    }
    if (op === 'shareGet') {
      const share = await queryOne(
        'SELECT token,card,expires_at FROM club_passport_shares WHERE uid=$1 AND expires_at > now()',
        [user.id],
      );
      return res.json({ share });
    }
    if (op === 'shareCreate') {
      const card = giftCard.parse(b.card);
      if (!card.items.length) return error(400, 'Choose at least one favorite.');
      const { wardrobe } = await wardrobeFor(user.id, user.profile_id);
      if (
        !card.items.every((x) =>
          wardrobe.some((y) => favorite(y) && y.product === x.product && y.size === x.size),
        )
      )
        return error(409, 'Your favorites changed. Reload before sharing.');
      const previous = id.nullish().parse(b.previous);
      await query('DELETE FROM club_passport_shares WHERE expires_at <= now()');
      // A stale tab must not replace another link or recreate a revoked one.
      const share = await queryOne(
        (previous
          ? "UPDATE club_passport_shares SET token=$2,card=$3,expires_at=now()+interval '30 days' WHERE uid=$1 AND token=$4"
          : "INSERT INTO club_passport_shares(uid,token,card,expires_at) VALUES ($1,$2,$3,now()+interval '30 days') ON CONFLICT(uid) DO NOTHING") +
          ' RETURNING token,card,expires_at',
        [user.id, randomUUID(), JSON.stringify(card), ...(previous ? [previous] : [])],
      );
      return share
        ? res.json({ share })
        : error(409, 'Sharing changed. Reload before creating a link.');
    }
    if (op === 'shareRevoke') {
      const removed = await queryOne(
        'DELETE FROM club_passport_shares WHERE uid=$1 AND token=$2 RETURNING uid',
        [user.id, id.parse(b.token)],
      );
      return removed
        ? res.json({ share: null })
        : error(404, 'Link unavailable. Reload to check sharing.');
    }
    if (op === 'passport') {
      const refs = wardrobeItems.parse(b.items),
        opt = z.boolean().parse(b.consent) && refs.some(favorite),
        pref = preferenceSchema.optional().parse(b.preferences),
        detail = opt && z.boolean().parse(b.detailOptIn ?? false),
        labels = b.labels === undefined ? null : JSON.stringify(privateLabels.parse(b.labels));
      const client = await db.connect();
      try {
        await client.query('BEGIN');
        await client.query('INSERT INTO club_passports(uid) VALUES($1) ON CONFLICT DO NOTHING', [
          user.id,
        ]);
        const { rows } = await client.query(
          'UPDATE club_passports SET rev=rev+1,consent=$1,private_labels=COALESCE($4::jsonb,private_labels),detail_opt_in=$5 WHERE uid=$2 AND rev=$3 RETURNING rev',
          [opt, user.id, revision.parse(b.rev), labels, detail],
        );
        if (!rows.length) {
          await client.query('ROLLBACK');
          return error(409, 'Your Passport changed. Reload before editing.');
        }
        if (pref)
          await client.query(
            'UPDATE shopper_profiles SET polo_preferences=$1::jsonb,fit_preference=$2 WHERE id=$3',
            [
              JSON.stringify(pref),
              pref.shape === 'Trim' ? 'trim' : pref.shape === 'Relaxed' ? 'relaxed' : 'standard',
              user.profile_id,
            ],
          );
        // Preserve stamps created outside the club flow.
        await client.query('DELETE FROM profile_items WHERE profile_id=$1 AND club_favorite', [
          user.profile_id,
        ]);
        for (const item of refs) {
          const [brand, line] = item.product.split(' · ');
          await client.query(
            'INSERT INTO profile_items(profile_id,brand,product_name,size_label,fit_rating,club_favorite,wear_review) VALUES ($1,$2,$3,$4,$5,true,$6::jsonb)',
            [
              user.profile_id,
              brand,
              line,
              item.size,
              favorite(item)
                ? 'perfect'
                : item.review?.overall === 'perfect'
                  ? ''
                  : (item.review?.overall ?? ''),
              item.review ? JSON.stringify(item.review) : null,
            ],
          );
        }
        const reviewed = refs.filter((i) => i.review !== undefined);
        if (reviewed.length)
          await client.query(
            `DELETE FROM survey_items si USING survey_respondents sr,jsonb_to_recordset($2::jsonb) AS r(product text,size text)
           WHERE sr.email=$1 AND si.respondent_id=sr.id AND si.brand || ' · ' || si.product_name=r.product AND si.size_label=r.size`,
            [user.email, JSON.stringify(reviewed.map(({ product, size }) => ({ product, size })))],
          );
        await client.query('COMMIT');
        return res.json({ rev: rows[0].rev });
      } catch (e) {
        await client.query('ROLLBACK');
        throw e;
      } finally {
        client.release();
      }
    }
    if (op === 'create') {
      const v = create.parse(b),
        key = randomUUID();
      if (new Set(v.roster.map((p) => p.player.toLowerCase())).size !== v.roster.length)
        return error(400, 'Please distinguish duplicate names with a player number.');
      const rows = v.roster.map((p, num) => ({ ...p, num, token: randomUUID(), code: code() }));
      await query(
        `WITH inserted AS (INSERT INTO club_events(id,owner,club,title,deadline,product) VALUES($1,$2,$3,$4,$5,$6) RETURNING id)
 INSERT INTO club_players (event,num,player,role,token,code)
 SELECT e.id,r.num,r.player,r.role,r.token,r.code FROM inserted e CROSS JOIN jsonb_to_recordset($7::jsonb) AS r(num int,player text,role text,token uuid,code text)`,
        [key, user.id, v.club, v.title, v.deadline, v.product, JSON.stringify(rows)],
      );
      return res.json(await event(key));
    }
    const key = id.parse(b.id);
    if (!(await queryOne('SELECT id FROM club_events WHERE id=$1 AND owner=$2', [key, user.id])))
      return error(403, 'This event belongs to another organizer.');
    if (op === 'resolveName') {
      const ticket = id.parse(b.ticket);
      if (b.dismiss === true)
        await query('DELETE FROM club_review WHERE event=$1 AND id=$2', [key, ticket]);
      else {
        const updated = await queryOne(
          `WITH chosen AS (
          SELECT r.id, r.choice FROM club_review r JOIN club_events e ON r.event=e.id
          WHERE r.event=$1 AND r.id=$2 AND ${open} FOR UPDATE OF e,r
        ), changed AS (
          UPDATE club_players p SET size=c.choice, outcome=NULL,by_name=false,rev=rev+1
          FROM chosen c WHERE p.event=$1 AND p.num=$3 AND p.rev=$4 RETURNING c.id
        ) DELETE FROM club_review r USING changed WHERE r.id=changed.id RETURNING r.id`,
          [key, ticket, revision.parse(b.num), revision.parse(b.rev)],
        );
        if (!updated)
          return error(409, 'The roster changed or the order closed. Refresh and check again.');
      }
    } else if (op === 'lock')
      await query('UPDATE club_events SET locked=$1 WHERE id=$2', [
        z.boolean().parse(b.locked),
        key,
      ]);
    else if (op === 'extend')
      await query('UPDATE club_events SET deadline=$1 WHERE id=$2', [
        deadline.parse(b.deadline),
        key,
      ]);
    else if (op === 'reissue')
      await query('UPDATE club_players SET token=$1,code=$2 WHERE token=$3 AND event=$4', [
        randomUUID(),
        code(),
        id.parse(b.token),
        key,
      ]);
    else if (op !== 'roster') return error(400, 'Invalid operation.');
    const players = await query(
      'SELECT ' + playerCols + ',code,by_name FROM club_players WHERE event=$1 ORDER BY num',
      [key],
    );
    const stats = await queryOne('SELECT COUNT(*)::int AS n FROM club_passports WHERE source=$1', [
      key,
    ]);
    const review = await query(
      'SELECT id,entered,choice FROM club_review WHERE event=$1 ORDER BY created',
      [key],
    );
    return res.json({ event: await event(key), players, review, saves: stats?.n || 0 });
  } catch (e) {
    if (e instanceof z.ZodError)
      return error(400, 'Check the event details, player link and selected sizes.');
    console.error('Club operation failed', e instanceof Error ? e.name : 'unknown');
    return error(500, 'Could not complete your request. Please try again.');
  }
});
