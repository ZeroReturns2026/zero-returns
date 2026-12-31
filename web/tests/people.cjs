const { test } = require('node:test'),
  assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const db = new (require('@electric-sql/pglite').PGlite)();
const sql = require('../dist/src/db.js');
sql.db.query = (q, args) => db.query(q, args);
sql.db.connect = async () => ({ query: sql.db.query, release() {} });
process.env.JWT_SECRET = randomUUID();
const web = require('supertest')(require('../dist/src/index.js').makeApp());
const { products } = require('../dist/src/clubModel.js');
const api = (user, op, args = {}, code = 200) => {
  const r = web.post('/api/club');
  if (user) r.set('Authorization', 'Bearer ' + user);
  return r
    .send({ op, ...args })
    .expect(code)
    .then((x) => x.body);
};
const reg = async () =>
  (
    await web
      .post('/api/auth/register')
      .send({ email: randomUUID() + '@example.test', password: randomUUID() })
      .expect(201)
  ).body.token;
test('Private one-way Passports follow current favorites across sign-ins', async (t) => {
  t.after(() => db.close());
  for (const f of fs.readdirSync('migrations').sort())
    await db.exec(fs.readFileSync('migrations/' + f, 'utf8'));
  const a = await reg(),
    b = await reg(),
    c = await reg();
  const list = async (u) => (await api(u, 'peopleList')).rows;
  const create = async (u, kind, name) => {
    const { id } = await api(u, 'peopleNew', { kind, name });
    const row = (await list(u)).find((x) => x.id === id);
    return { id, token: row.invite, kind };
  };
  const invite = await create(b, 'request', 'Jamie');
  const read = (u, status) => api(u, 'peopleRead', { id: invite.id }, status);
  await api(null, 'peopleCheck', invite, 401);
  assert.equal((await api(a, 'peopleCheck', invite)).name, 'Jamie');
  await api(b, 'peopleAccept', { ...invite, name: 'self' }, 404);
  await read(b, 404);
  await api(a, 'peopleAccept', { ...invite, name: 'Mike' });
  await api(c, 'peopleAccept', { ...invite, name: 'Someone' }, 404);
  await api(a, 'peopleCheck', invite, 404);
  await read(c, 404);
  await read(a, 404);
  await read(null, 401);
  assert.deepEqual(await read(b), { name: 'Mike', items: [] });
  const m = { product: products[0], size: 'M' },
    l = { product: products[1], size: 'L' };
  const save = (rev, items) =>
    api(a, 'passport', { rev, items, consent: false, preferences: { shape: 'Trim' }, labels: [] });
  await save(0, [
    { ...m, review: { overall: 'perfect', again: 'Yes' } },
    { ...l, review: { overall: 'slightly_loose' } },
  ]);
  assert.deepEqual(await read(b), { name: 'Mike', items: [m] });
  await save(1, [{ ...m, size: 'XL' }, l]);
  assert.deepEqual((await read(b)).items, [l, { ...m, size: 'XL' }]);
  await save(2, [l]);
  assert.deepEqual((await read(b)).items, [l]);
  await api(c, 'peopleRemove', { id: invite.id }, 404);
  await api(a, 'peopleRemove', { id: invite.id });
  await read(b, 404);
  const give = await create(a, 'offer', 'Mike');
  await api(b, 'peopleAccept', { ...give, name: 'Sam' });
  const pending = (await list(a))[0];
  assert(!pending.approved);
  assert(!pending.invite);
  await api(b, 'peopleRead', give, 404);
  await api(b, 'peopleApprove', pending, 404);
  await api(a, 'peopleApprove', { ...pending, reference: '0000xxxx' }, 404);
  await api(a, 'peopleApprove', pending);
  assert.deepEqual((await api(b, 'peopleRead', give)).items, [l]);
  await db.query("UPDATE passport_people SET expires=now()-interval '8 days'");
  assert.equal((await list(b)).length, 1);
  await api(b, 'peopleRemove', give);
  assert.equal((await list(a)).length, 0);
  await api(b, 'peopleRead', give, 404);
  const stale = await create(a, 'offer', 'Mike');
  await db.query("UPDATE passport_people SET expires=now()-interval '8 days'");
  await api(b, 'peopleAccept', { ...stale, name: 'Sam' }, 404);
  assert.equal((await list(a)).length, 0);
});
