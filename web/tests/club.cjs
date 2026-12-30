// Full Express routes with a throwaway PostgreSQL engine. No network or live database required.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { PGlite } = require('@electric-sql/pglite');
const supertest = require('supertest');
const fs = require('node:fs');
const path = require('node:path');
process.env.JWT_SECRET = randomUUID();
process.env.ZR_ADMIN_IDS = '';
const db = new PGlite();
const sql = require('../dist/src/db.js');
sql.db.query = (q, args) => db.query(q, args);
sql.db.connect = async () => ({ query: (q, args) => db.query(q, args), release() {} });
const { products } = require('../dist/src/clubModel.js');
const app = require('../dist/src/index.js').makeApp();
const http = supertest(app);
const authorize = (r, t) => (t ? r.set('Authorization', 'Bearer ' + t) : r);
const club = (op, params = {}, token, code = 200) =>
  authorize(http.post('/api/club'), token)
    .send({ op, ...params })
    .expect(code)
    .then((r) => r.body);
const creds = (prefix) => ({ email: prefix + '@example.test', password: 'test-' + randomUUID() });
const register = (c, status = 201) =>
  http
    .post('/api/auth/register')
    .send(c)
    .expect(status)
    .then((r) => r.body);
test('Club release rehearsal', async (t) => {
  t.after(() => db.close());
  const migrations = fs
    .readdirSync('migrations')
    .filter((x) => x.endsWith('.sql'))
    .sort();
  for (const file of [...migrations, ...migrations])
    await db.exec(fs.readFileSync(path.join('migrations', file), 'utf8'));
  await http
    .get('/club')
    .expect(200)
    .expect(/app.js/);
  await http.get('/club/app.js').expect(200);
  await http.get('/club/share.css').expect(200);
  await http.get('/club/polo.webp').expect(200);
  const owner = await register(creds('owner'));
  const form = {
    title: 'Test Invitational',
    club: 'Test club',
    product: products[1],
    deadline: '2099-01-01',
    roster: Array.from({ length: 500 }, (_, i) => ({
      player: 'Test ' + i,
      role: i % 2 ? 'Guest' : 'Member',
    })),
  };
  await club('create', form, null, 401);
  const first = await club('create', form, owner.token);
  const second = await club('create', form, owner.token);
  const { players } = await club('roster', { id: first.id }, owner.token);
  assert.equal(players.length, 500);
  assert.equal(new Set(players.map((p) => p.token)).size, 500);
  const { code, token } = players[0];
  await club('invite', { code, id: second.id }, null, 404);
  assert.equal((await club('invite', { id: first.id, code })).player.token, token);
  assert.equal((await club('invite', { token })).event.id, first.id);
  await club('save', { token, size: 'Try-on', rev: 0 });
  await club('save', { token, size: 'M', rev: 0 }, null, 409);
  await club('save', { token, size: 'M', rev: 1 });
  const identity = creds('golfer');
  const golfer = await register({ ...identity, invitation: token });
  await register(identity, 409);
  await http.post('/api/auth/login').send(identity).expect(200);
  await club('roster', { id: first.id }, golfer.token, 403);
  await club('lock', { id: first.id, locked: true }, golfer.token, 403);
  await club('roster', { id: first.id }, null, 401);
  const locked = await club('lock', { id: first.id, locked: true }, owner.token);
  assert.equal(locked.saves, 1);
  assert.equal(locked.players[0].size, 'M');
  assert.equal((await club('roster', { id: second.id }, owner.token)).saves, 0);
  await club('save', { token, size: 'L', rev: 2 }, null, 409);
  await club('feedback', { token, outcome: 'Just right', rev: 2 });
  await club('reissue', { id: first.id, token }, owner.token);
  await club('invite', { token }, null, 404);
  const profile = golfer.user.profileId;
  await db.query(
    "INSERT INTO profile_items(profile_id,brand,product_name,size_label,fit_rating) VALUES ($1,'Other','Hoodie','XL','perfect')",
    [profile],
  );
  const items = [
    { product: products[0], size: 'M' },
    { product: products[1], size: 'L' },
  ];
  await club('passport', { rev: 0, items, consent: true }, golfer.token);
  const card = { name: 'Alex', fit: 'Classic', style: 'Thin stripes', items: [items[0]] };
  await club('shareCreate', { card }, null, 401);
  await club('shareGet', {}, null, 401);
  await club('shareCreate', { card: { items: [] } }, golfer.token, 400);
  await club('shareCreate', { card: { items: [{ ...items[0], size: 'XL' }] } }, golfer.token, 409);
  const { share } = await club(
    'shareCreate',
    { card: { ...card, email: identity.email, items: [{ ...items[0], profile }] } },
    golfer.token,
  );
  const gift = { token: share.token };
  assert.deepEqual((await club('shareGet', {}, golfer.token)).share, share);
  assert.equal((await club('shareGet', {}, owner.token)).share, null);
  await club('shareRevoke', gift, owner.token, 404);
  await club('shareRevoke', gift, null, 401);
  await club('invite', gift, null, 404);
  await club('readGift', { token: players[1].token }, null, 404);
  assert.deepEqual(await club('readGift', gift), { card, expires_at: share.expires_at });
  await club('shareCreate', { card }, golfer.token, 409);
  const replacement = (await club('shareCreate', { card, previous: share.token }, golfer.token))
    .share;
  assert.notEqual(replacement.token, share.token);
  await club('readGift', gift, null, 404);
  await club('shareRevoke', { token: replacement.token }, golfer.token);
  await club('readGift', { token: replacement.token }, null, 404);
  await club('shareCreate', { card, previous: replacement.token }, golfer.token, 409);
  const expiring = (await club('shareCreate', { card }, golfer.token)).share;
  await db.query("UPDATE club_passport_shares SET expires_at=now()-interval '1 day'");
  await club('readGift', { token: expiring.token }, null, 404);
  assert.equal((await club('shareGet', {}, golfer.token)).share, null);
  await club('passport', { rev: 0, items: [], consent: true }, golfer.token, 409);
  const who = await authorize(http.get('/api/auth/me'), golfer.token).expect(200);
  assert.equal(who.body.items.length, 3);
  assert.deepEqual(
    (await club('init', {}, golfer.token)).wardrobe.sort((a, b) =>
      a.product.localeCompare(b.product),
    ),
    [items[1], items[0]],
  );
  await http.get('/api/profiles').expect(401);
  await authorize(http.get('/api/profiles/export'), golfer.token).expect(403);
  await authorize(http.post('/api/profiles'), golfer.token)
    .send({ email: owner.user.email })
    .expect(403);
  await authorize(http.get('/api/profiles/' + owner.user.email), golfer.token).expect(403);
  await authorize(http.get('/api/profiles/' + identity.email), golfer.token).expect(200);
  await db.query("INSERT INTO shopper_profiles(email) VALUES ('reserved@example.test')");
  await register(creds('reserved'), 409);
  const query = { items: items.slice(0, 1), target: products[1] };
  assert.equal((await club('match', query)).pick, null);
  for (let i = 0; i < 9; i++) {
    const p = (
      await db.query('INSERT INTO shopper_profiles(email) VALUES($1) RETURNING id', [
        'fixture' + i + '@example.test',
      ])
    ).rows[0];
    const a = (
      await db.query(
        "INSERT INTO auth_users(profile_id,email,password_hash) VALUES($1,$2,'fixture') RETURNING id",
        [p.id, 'fixture' + i + '@example.test'],
      )
    ).rows[0];
    await db.query('INSERT INTO club_passports(uid,consent) VALUES($1,true)', [a.id]);
    for (const ref of items)
      await db.query(
        "INSERT INTO profile_items(profile_id,brand,product_name,size_label,fit_rating,club_favorite) VALUES ($1,$2,$3,$4,'perfect',true)",
        [p.id, ...ref.product.split(' · '), ref.size],
      );
  }
  assert.equal((await club('match', query)).pick, 'L');
  assert.equal((await club('match', query, golfer.token)).pick, null);
  await club('passport', { rev: 1, items: [], consent: false }, golfer.token);
  assert.equal((await club('match', query)).pick, null);
  assert.equal((await authorize(http.get('/api/auth/me'), golfer.token)).body.items.length, 1);
});
