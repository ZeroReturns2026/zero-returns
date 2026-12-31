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
test('Spelling, tag sizes, missing and conflicting cuts and all 45 club combinations', () => {
  const {
    identify,
    suggestBrands,
    exactBrand,
    labelFor,
    tagSize,
    sizes,
    labelKey,
  } = require('../dist/src/shirt.js');
  const canonical = { brand: 'Peter Millar', style: 'Summer Comfort', cut: 'Classic', size: '2XL' };
  for (const b of ['Peter Miller', 'PETER MILAR', '  peter  millar  ', 'P.M.']) {
    assert.deepEqual(identify({ ...canonical, brand: b, cut: 'classic fit', size: 'XXL' }), {
      product: products[0],
      size: '2XL',
    });
  }
  for (const b of ['miller', 'Milar', 'Millar', 'Pete Millir']) {
    assert.equal(suggestBrands(b)[0], 'Peter Millar');
    assert.equal(identify({ ...canonical, brand: b }), null);
  }
  for (const [b, expected] of [
    ['H & B', 'Holderness & Bourne'],
    ['under armor', 'Under Armour'],
    ['Travis Matthew', 'TravisMathew'],
    ['F.J.', 'FootJoy'],
    ['Nike Golf', 'Nike'],
  ])
    assert.equal(exactBrand(b), expected);
  for (const p of products)
    for (const s of sizes)
      assert.deepEqual(identify(labelFor({ product: p, size: s })), { product: p, size: s });
  for (const v of [
    { cut: '' },
    { cut: 'Tailored' },
    { style: 'Crown' },
    { style: 'Summer Comfort Classic', cut: 'Slim' },
    { brand: 'Unlisted' },
    { size: '2X' },
    { size: 'M Tall' },
    { size: '40' },
    { size: 'Lagre' },
  ])
    assert.equal(identify({ ...canonical, ...v }), null);
  assert.equal(
    identify({ brand: 'Nike', style: 'Dri FIT Micro Pique 20', cut: '', size: 'S' }),
    null,
  );
  assert.equal(tagSize('  MEDIUM '), 'M');
  assert.equal(tagSize('XL Tall'), 'XL Tall');
  assert.equal(tagSize('2X'), '2X');
  assert.equal(
    identify({ ...canonical, style: 'Crown Sport', size: 'large' }).product,
    products[6],
  );
  assert.equal(labelKey({ ...canonical, brand: 'Peter Miller', size: 'XXL' }), labelKey(canonical));
  assert.notEqual(labelKey({ ...canonical, cut: 'Tour' }), labelKey(canonical));
});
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
  const common = await club(
    'create',
    {
      ...form,
      roster: ['Riley Jones', 'Sam Patel', 'Sam  Patel'].map((player) => ({
        player,
        role: 'Guest',
      })),
    },
    owner.token,
  );
  const entry = { id: common.id };
  const post = (name, size, status = 200) =>
    club('submitName', { ...entry, name, size }, null, status);
  const load = () => club('roster', entry, owner.token);
  for (const name of ['  RILEY    jones ', 'Riley Jones', 'Unknown Golfer', 'Sam Patel']) {
    assert.deepEqual(await post(name, 'M'), { received: true });
  }
  await post('Riley Jones', 'XL');
  const check = await load();
  assert.equal(check.players[0].size, 'M');
  assert.equal(check.players[0].by_name, true);
  assert.equal(check.players[1].size, null);
  assert.equal(check.review.length, 3);
  const request = { ...entry, ticket: check.review[2].id, num: 0, rev: check.players[0].rev };
  await club('resolveName', request, null, 401);
  await club('resolveName', { ...request, rev: 0 }, owner.token, 409);
  const handled = await club('resolveName', request, owner.token);
  assert.equal(handled.players[0].size, 'XL');
  assert.equal(handled.review.length, 2);
  await club('lock', { ...entry, locked: true }, owner.token);
  await post('Riley Jones', 'S', 409);
  await club('resolveName', { ...request, ticket: check.review[0].id, rev: 2 }, owner.token, 409);
  await club('resolveName', { ...entry, dismiss: true, ticket: check.review[0].id }, owner.token);
  assert.equal((await load()).review.length, 1);
  const registered = await register({ ...creds('shared'), sharedEvent: common.id });
  assert.equal((await load()).saves, 1);
  assert.equal((await club('init', {}, registered.token)).outings.length, 0);
  await club('resolveName', request, registered.token, 403);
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
  await club('bookmark', { token, keep: true }, null, 401);
  await club('bookmark', { token, keep: true }, golfer.token);
  assert.equal((await club('init', {}, golfer.token)).outings[0].size, 'M');
  assert.equal((await club('init', {}, owner.token)).outings.length, 0);
  await club('reissue', { id: first.id, token }, owner.token);
  await club('invite', { token }, null, 404);
  assert.equal((await club('init', {}, golfer.token)).outings.length, 0);
  await http
    .get('/profile')
    .expect(200)
    .expect(/club\/app.js/);
  await http.get('/ready').expect(200);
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
  const fitEvent = (labels, token, preferences) =>
    club('eventFit', { target: products[1], labels, preferences }, token);
  const millar = { brand: 'Peter Miller', style: 'Summer Comfort', cut: 'Classic', size: 'medium' };
  const tailored = { brand: 'H&B', cut: 'Tailored', size: 'Large' };
  const mixed = await fitEvent([millar, tailored]);
  assert.equal(mixed.selection, 'L');
  assert.match(mixed.title, /Starting size/);
  assert.match(mixed.reason, /Holderness & Bourne/);
  assert(!mixed.reason.includes('golfers'));
  assert.equal((await fitEvent([tailored])).selection, 'L');
  assert.equal(
    (await fitEvent([{ brand: 'H&B', style: 'Signature', size: 'medium' }, tailored])).selection,
    'M',
  );
  assert.equal((await fitEvent([tailored, { ...tailored, size: 'M' }])).selection, null);
  assert.equal((await fitEvent([{ brand: 'Unknown Label', size: 'Tall M' }])).selection, null);
  assert.equal((await fitEvent([{ brand: 'Unknown Label', size: 'XXL' }])).selection, '2XL');
  assert.equal((await fitEvent([millar, { brand: 'Unknown Label', size: 'XL' }])).selection, null);
  await club('eventFit', { target: products[1], labels: [{ brand: '', size: 'M' }] }, null, 400);
  await club(
    'eventFit',
    { target: products[1], labels: [tailored, tailored, tailored, tailored] },
    null,
    400,
  );
  const broadRef = [{ brand: 'Peter Millar', size: 'M' }];
  assert.match((await fitEvent(broadRef)).title, /usual size/);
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
  assert.match((await fitEvent([millar, tailored])).title, /Suggested size/);
  assert.match((await fitEvent(broadRef)).reason, /across styles/);
  const otherMillar = { ...millar, style: 'Crown Sport' };
  assert.equal((await fitEvent([otherMillar])).selection, 'L');
  assert.match((await fitEvent([otherMillar])).reason, /across styles/);
  assert.equal((await fitEvent(broadRef)).selection, 'L');
  assert.match((await fitEvent(broadRef, golfer.token)).title, /usual size/);
  assert.match(
    (await fitEvent(broadRef, null, { shape: 'Relaxed' })).reason,
    /leaves out fit preferences/,
  );
  const another = { brand: 'FootJoy', style: 'Performance', cut: 'Traditional', size: 'L' };
  const partial = await fitEvent([millar, another], null, { shape: 'Classic', area: 'chest' });
  assert.equal(partial.selection, 'L');
  assert.match(partial.reason, /at least one/);
  assert.match(partial.reason, /10 of 10/);
  assert(!partial.reason.includes('rated the chest'));
  assert.doesNotMatch((await fitEvent([millar, another], golfer.token)).reason, /golfers/);
  // Split the same 10 people across two different references without changing their votes.
  await db.query(
    "UPDATE profile_items SET brand='FootJoy',product_name='Performance Traditional',size_label='L' WHERE brand='Peter Millar' AND club_favorite AND profile_id IN (SELECT id FROM shopper_profiles WHERE email LIKE 'fixture%@example.test' ORDER BY id LIMIT 5)",
  );
  const split = await fitEvent([millar, another]);
  assert.equal(split.selection, 'L');
  assert.match(split.reason, /10 of 10/);
  assert.equal((await fitEvent([millar, another], golfer.token)).selection, null);
  await db.query(
    "UPDATE profile_items SET brand='Peter Millar',product_name='Summer Comfort Classic',size_label='M' WHERE brand='FootJoy' AND club_favorite AND profile_id IN (SELECT id FROM shopper_profiles WHERE email LIKE 'fixture%@example.test')",
  );

  assert.equal((await fitEvent([millar, { ...tailored, size: 'M' }])).selection, null);
  assert.equal((await club('match', query)).pick, 'L');
  assert.equal((await club('match', query, golfer.token)).pick, null);
  await club('passport', { rev: 1, items: [], consent: false }, golfer.token);
  assert.equal((await club('match', query)).pick, null);
  assert.equal((await authorize(http.get('/api/auth/me'), golfer.token)).body.items.length, 1);
  // Old and new clients can coexist. Unverified labels are isolated even with consent.
  const unmatched = { brand: 'Milar', style: 'Summer comfort', cut: '', size: 'XXL' };
  const known = { product: 'Peter Miller · Summer Comfort Classic Fit', size: 'XXL' };
  await club(
    'passport',
    { rev: 2, items: [known], labels: [unmatched], consent: true },
    golfer.token,
  );
  const restored = await club('init', {}, golfer.token);
  assert.deepEqual(restored.labels, [unmatched]);
  assert.deepEqual(restored.wardrobe, [{ product: products[0], size: '2XL' }]);
  assert.deepEqual((await club('init', {}, owner.token)).labels, []);
  await club(
    'passport',
    { rev: 3, items: [known, restored.wardrobe[0]], labels: [], consent: false },
    golfer.token,
    400,
  );
  await club(
    'passport',
    { rev: 3, items: [], labels: [{ ...unmatched, product: products[0] }], consent: false },
    golfer.token,
    400,
  );
  await club('passport', { rev: 3, items: [], consent: true }, golfer.token);
  assert.deepEqual((await club('init', {}, golfer.token)).labels, [unmatched]);
  assert.equal((await club('init', {}, golfer.token)).consent, false);
  await club('passport', { rev: 4, items: [], labels: [], consent: false }, golfer.token);
  assert.deepEqual((await club('init', {}, golfer.token)).labels, []);

  await http.get('/club/wardrobe.js').expect(200);
  await http.get('/club/shirt.css').expect(200);
  for (const url of ['/wardrobe', '/wardrobe/'])
    await http.get(url).expect(302).expect('Location', '/profile');
  await club('personalDetails', {}, null, 401);
  const stored = await club('personalDetails', {}, golfer.token);
  assert(stored.earlier.some((i) => i.product_name === 'Hoodie'));
  const details = { ...stored.profile, first_name: 'Test', height: "6'1", chest_measurement: '42' };
  await club('editDetails', { details }, null, 401);
  await club('editDetails', { details: { ...details, profile_id: profile } }, owner.token, 400);
  await club('editDetails', { details }, golfer.token);
  assert.equal((await club('personalDetails', {}, golfer.token)).profile.height, "6'1");
  assert.equal((await club('personalDetails', {}, owner.token)).profile.height, '');
  assert.deepEqual((await club('personalDetails', {}, golfer.token)).earlier, stored.earlier);
  assert(!('profile' in (await club('init', {}, golfer.token))));

  const saveProfile = (items) =>
    authorize(http.post('/api/profiles'), owner.token)
      .send({ email: owner.user.email, items })
      .expect(200)
      .then((r) => r.body.items);
  const findProfile = (status) =>
    authorize(http.post('/api/passport/find-size'), owner.token)
      .send({ email: owner.user.email, targetBrand: 'Peter Millar' })
      .expect(status);
  const unresolved = {
    brand: 'Peter Miller',
    productName: 'Classic',
    sizeLabel: 'Medium',
    fitRating: 'perfect',
  };
  const custom = await saveProfile([unresolved]);
  assert.equal(custom[0].pending, true);
  assert.equal(custom[0].productName, 'Classic');
  assert.equal((await db.query('SELECT * FROM survey_items')).rows.length, 0);
  for (const line of ['Crown Sport Classic', 'Summer Comfort Classic']) {
    await db.query(
      "INSERT INTO external_reference_items(brand,product_name,item_type,size_label,chest_inches,shoulder_inches,length_inches) VALUES ('Peter Millar',$1,'polo','M',42,18,29)",
      [line],
    );
  }
  await findProfile(400);
  const confirmed = {
    brand: 'Peter Milar',
    productName: 'Summer Comfort Classic Fit',
    sizeLabel: 'Medium',
    fitRating: 'perfect',
  };
  const saved = await saveProfile([
    confirmed,
    { ...confirmed, brand: 'Peter Millar', sizeLabel: 'M' },
  ]);
  assert.equal(saved.length, 2);
  assert.equal(saved.filter((i) => !i.pending)[0].brand, 'Peter Millar');
  assert.equal((await db.query('SELECT * FROM survey_items')).rows.length, 1);
  const result = (await findProfile(200)).body;
  assert.equal(
    result.options.find((o) => o.product === 'Summer Comfort Classic').source,
    'wardrobe',
  );
  assert.notEqual(
    result.options.find((o) => o.product === 'Crown Sport Classic').source,
    'wardrobe',
  );
  const excellent = { overall: 'perfect', again: 'Yes', waist: 'right', shoulders: 'right' };
  const wearable = { overall: 'slightly_loose', again: 'No', waist: 'more' };
  const refWithRating = { ...items[0], review: excellent };
  const targetWithRating = { ...items[1], review: wearable };
  const preferences = { shape: 'Trim', area: 'waist' };
  const updated = await club(
    'passport',
    {
      rev: 5,
      items: [refWithRating, targetWithRating],
      preferences,
      consent: true,
      detailOptIn: true,
    },
    golfer.token,
  );
  const account = await club('init', {}, golfer.token);
  assert.deepEqual(account.preferences, preferences);
  assert.deepEqual(
    account.wardrobe.find((i) => i.product === items[1].product),
    targetWithRating,
  );
  assert.equal(account.detailOptIn, true);
  assert.equal((await club('match', query)).pick, null);
  await club('shareCreate', { card: { items: [items[1]] } }, golfer.token, 409);
  const safe = await club('shareCreate', { card: { items: [refWithRating] } }, golfer.token);
  assert.deepEqual(safe.share.card.items, [items[0]]);
  await club('shareRevoke', { token: safe.share.token }, golfer.token);
  await club(
    'passport',
    {
      rev: updated.rev,
      items: [{ ...items[0], review: { again: 'maybe' } }],
      preferences,
      consent: true,
    },
    golfer.token,
    400,
  );
  await db.query(
    "UPDATE shopper_profiles SET polo_preferences=$1::jsonb WHERE email LIKE 'fixture%'",
    [JSON.stringify(preferences)],
  );
  await db.query(
    "UPDATE club_passports SET detail_opt_in=true WHERE uid IN (SELECT id FROM auth_users WHERE email LIKE 'fixture%')",
  );
  await db.query(
    "UPDATE profile_items SET wear_review=$1::jsonb WHERE profile_id IN (SELECT id FROM shopper_profiles WHERE email LIKE 'fixture%')",
    [JSON.stringify(excellent)],
  );
  assert.equal((await club('match', { ...query, preferences })).total, 0);
  await club(
    'passport',
    {
      rev: updated.rev,
      items: [refWithRating, { ...items[1], review: excellent }],
      preferences,
      consent: true,
      detailOptIn: true,
    },
    golfer.token,
  );
  const similar = await club('match', { ...query, preferences });
  assert.equal(similar.total, 10);
  assert.equal(similar.repeat, true);
  assert.equal(similar.pick, 'L');
  assert.equal((await club('match', { ...query, preferences: { shape: 'Relaxed' } })).pick, null);
  assert.equal((await club('match', { ...query, preferences: { area: 'length' } })).pick, null);
  assert.equal((await club('match', { ...query, preferences }, golfer.token)).pick, null);
  const after = await authorize(http.post('/api/profiles'), owner.token)
    .send({
      email: owner.user.email,
      fitPreference: 'relaxed',
      fitArea: 'waist',
      items: [{ ...confirmed, review: wearable }],
    })
    .expect(200);
  assert.deepEqual(after.body.items.find((i) => !i.pending).review, wearable);
  assert.equal(after.body.profile.fitArea, 'waist');
  assert.equal((await db.query('SELECT * FROM survey_items')).rows.length, 0);
  await findProfile(400);
  assert.equal((await club('init', {}, owner.token)).preferences.shape, 'Relaxed');
});
