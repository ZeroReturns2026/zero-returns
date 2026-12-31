import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { query, queryOne } from '../db';
import { favorite } from '../fit';
import { products, tagSize, sizes } from '../shirt';
import { normalizeProduct } from '../shirt';
import type { Response } from 'express';

const uuid = z.string().uuid();
const nickname = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[^@\x00-\x1f]+$/);
const active = '(approved IS NOT NULL OR expires>now())';
export async function people(op: string, b: Record<string, unknown>, uid: number, res: Response) {
  const gone = () =>
    res.status(404).json({ error: 'This invitation is no longer available. Ask for a new link.' });
  try {
    if (op === 'peopleList') {
      // The invitation key is only recoverable by its creator before redemption.
      const rows = await query(
        `SELECT id,kind,invite,expires,approved,reference,
        CASE WHEN owner_id=$1 THEN 'owner' ELSE 'viewer' END AS side,
        CASE WHEN owner_id=$1 THEN viewer_name ELSE owner_name END AS name,
        CASE WHEN owner_id=$1 THEN owner_name ELSE viewer_name END AS alias
        FROM passport_people WHERE (owner_id=$1 OR viewer_id=$1) AND ${active}
        ORDER BY created DESC`,
        [uid],
      );
      return res.json({ rows });
    }
    if (op === 'peopleNew') {
      const kind = z.enum(['request', 'offer']).parse(b.kind),
        alias = nickname.parse(b.name),
        offer = kind === 'offer';
      const row = await queryOne(
        `INSERT INTO passport_people(id,invite,kind,owner_id,owner_name,viewer_id,viewer_name)
       SELECT $1,$2,$3,$4,$5,$6,$7 WHERE
        (SELECT count(*) FROM passport_people WHERE (owner_id=$8 OR viewer_id=$8) AND approved IS NULL AND expires>now())<50 RETURNING id`,
        [
          randomUUID(),
          randomUUID(),
          kind,
          offer ? uid : null,
          offer ? alias : null,
          offer ? null : uid,
          offer ? null : alias,
          uid,
        ],
      );
      return row
        ? res.json(row)
        : res.status(409).json({ error: 'Cancel an unused invitation before creating more.' });
    }
    if (op === 'peopleCheck') {
      const r = await queryOne(
        `SELECT kind,COALESCE(owner_name,viewer_name) AS name,expires,
        COALESCE(owner_id,viewer_id)=$2 AS mine FROM passport_people WHERE invite=$1 AND expires>now()`,
        [uuid.parse(b.token), uid],
      );
      return r ? res.json(r) : gone();
    }
    if (op === 'peopleAccept') {
      const kind = z.enum(['request', 'offer']).parse(b.kind);
      const assignment =
        kind === 'request'
          ? 'owner_id=$2,owner_name=$3,approved=now()'
          : 'viewer_id=$2,viewer_name=$3';
      const row = await queryOne(
        `UPDATE passport_people SET ${assignment},invite=NULL,reference=$5
        WHERE invite=$1 AND kind=$4 AND expires>now() AND COALESCE(owner_id,viewer_id)<>$2
        AND approved IS NULL RETURNING id`,
        [
          uuid.parse(b.token),
          uid,
          nickname.parse(b.name),
          kind,
          randomUUID().slice(0, 8).toUpperCase(),
        ],
      );
      return row ? res.json(row) : gone();
    }
    if (op === 'peopleApprove') {
      const row = await queryOne(
        `UPDATE passport_people SET approved=now()
        WHERE id=$1 AND owner_id=$2 AND kind='offer' AND viewer_id IS NOT NULL AND invite IS NULL
        AND reference=$3 AND approved IS NULL AND expires>now() RETURNING id`,
        [uuid.parse(b.id), uid, z.string().length(8).parse(b.reference)],
      );
      return row ? res.json(row) : gone();
    }
    if (op === 'peopleRemove') {
      const row = await queryOne(
        'DELETE FROM passport_people WHERE id=$1 AND (owner_id=$2 OR viewer_id=$2) RETURNING id',
        [uuid.parse(b.id), uid],
      );
      return row ? res.json({ ok: true }) : gone();
    }
    if (op === 'peopleRead') {
      // Read permission and current items in one snapshot. Never return a raw profile or review.
      const rows = await query(
        `SELECT c.owner_name, i.brand,i.product_name,i.size_label,i.wear_review
        FROM passport_people c JOIN auth_users u ON u.id=c.owner_id
        LEFT JOIN club_passports cp ON cp.uid=u.id
        LEFT JOIN profile_items i ON i.profile_id=u.profile_id AND NOT i.pending_label
          AND (i.club_favorite OR (COALESCE(cp.rev,0)=0 AND (i.fit_rating='perfect' OR i.wear_review IS NOT NULL)))
        WHERE c.id=$1 AND c.viewer_id=$2 AND c.approved IS NOT NULL
        ORDER BY i.club_favorite DESC,i.id DESC`,
        [uuid.parse(b.id), uid],
      );
      if (!rows.length)
        return res.status(404).json({ error: 'This Passport is no longer shared with you.' });
      const seen = new Set<string>(),
        items: { product: string; size: string }[] = [];
      for (const row of rows) {
        if (!row.brand) continue;
        const product = normalizeProduct(row.brand + ' · ' + row.product_name),
          size = tagSize(row.size_label);
        if (!products.includes(product) || !sizes.includes(size) || seen.has(product)) continue;
        seen.add(product);
        if (favorite({ review: row.wear_review ?? undefined })) items.push({ product, size });
      }
      return res.json({ name: rows[0].owner_name, items });
    }
    return res.status(400).json({ error: 'Unknown sharing action.' });
  } catch (e: any) {
    if (e?.code === '23505')
      return res
        .status(409)
        .json({ error: 'This Passport is already shared. Cancel the duplicate invitation.' });
    if (e instanceof z.ZodError)
      return res
        .status(400)
        .json({ error: 'Check the link and use a display name without email or contact details.' });
    throw e;
  }
}
