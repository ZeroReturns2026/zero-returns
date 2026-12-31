// From web with Node 22.13+ and jsdom 31 available, run npm run build then node tests/outing.cjs.
// No Railway credentials or external network required.
const { JSDOM } = require('jsdom');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
process.env.ZR_STAGING = '1';
process.env.JWT_SECRET = randomUUID();
const db = new (require('@electric-sql/pglite').PGlite)();
const sql = require('../dist/src/db.js');
sql.db.query = (q, args) => db.query(q, args);
sql.db.connect = async () => ({ query: sql.db.query, release() {} });
const app = require('../dist/src/index.js').makeApp();
let server;
const wait = async (pred, msg) => {
  for (let i = 0; i < 140; i++) {
    if (pred()) return;
    await new Promise((r) => setTimeout(r, 80));
  }
  throw Error('Missing ' + msg);
};
let base, csv, popup;
const windows = [];
async function open(url) {
  const w = new JSDOM(await (await fetch(url)).text(), {
    url,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  }).window;
  windows.push(w);
  w.scrollTo = () => {};
  w.open = (u) => (popup = u);
  w.fetch = (u, o) => fetch(base + u, o);
  w.URL.createObjectURL = (b) => {
    csv = b;
    return 'blob:test';
  };
  w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = () => {};
  const doc = w.document,
    txt = () => doc.body.textContent,
    btn = (s, i) =>
      [...doc.querySelectorAll('button')].filter((b) => b.textContent.trim() === s && !b.disabled)[
        i
      ];
  w.eval(fs.readFileSync('dist/club/app.js', 'utf8'));
  const click = async (s, i = 0) => {
    await wait(() => btn(s, i), s + ' on ' + txt().slice(-500));
    btn(s, i).click();
    await new Promise((r) => setTimeout(r, 160));
  };
  return { click, doc, w, txt };
}
(async () => {
  for (let m of fs.readdirSync('migrations').sort())
    await db.exec(fs.readFileSync('migrations/' + m, 'utf8'));
  server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  base = 'http://127.0.0.1:' + server.address().port;
  const org = await open(base + '/club');
  await org.click('Start five-golfer test');
  await org.click('Invite players');
  const shared = org.doc.querySelector('[aria-label="Shared event link"]').value;
  assert(shared.includes('#event='));
  for (const guest of [false, true]) {
    const visitor = await open(shared);
    await wait(() => visitor.doc.querySelector('[name=golfer]'), 'name field');
    assert(!visitor.txt().includes('Player code'));
    const field = visitor.doc.querySelector('[name=golfer]');
    Object.getOwnPropertyDescriptor(visitor.w.HTMLInputElement.prototype, 'value').set.call(
      field,
      guest ? 'Drew Allen' : 'Jamie Parker',
    );
    field.dispatchEvent(new visitor.w.Event('input', { bubbles: true }));
    if (guest) await visitor.click('Continue as a guest');
    else {
      await visitor.click('Sign up & find my fit');
      visitor.doc.querySelector('[name=email]').value = randomUUID() + '@example.test';
      visitor.doc.querySelector('[name=password]').value = randomUUID();
      await visitor.click('Create account');
    }
    if (guest) {
      const setShirt = (i, value) => {
        const input = visitor.doc.querySelectorAll('.zr-shirt input')[i];
        Object.getOwnPropertyDescriptor(visitor.w.HTMLInputElement.prototype, 'value').set.call(
          input,
          value,
        );
        input.dispatchEvent(new visitor.w.Event('input', { bubbles: true }));
      };
      setShirt(0, 'Holderness & Bourne');
      setShirt(1, 'L');
      await visitor.click('Add another polo');
      // Even an unfinished second shirt should leave the first one usable.
      await visitor.click('Find my size');
      await wait(() => visitor.txt().includes('Your usual size · L'), 'brand-only fallback');
      await visitor.click('Edit favorite polos');
      visitor.doc.querySelector('.zr-shirt details summary').click();
      setShirt(3, 'Tailored');
      setShirt(4, 'Peter Millar');
      setShirt(5, 'M');
      visitor.doc.querySelectorAll('.zr-shirt details summary')[1].click();
      setShirt(6, 'Summer Comfort');
      setShirt(7, 'Tailored');
      assert(!visitor.txt().includes('No exact match'));
      await visitor.click('Find my size');
      await wait(
        () => visitor.txt().includes('Starting size · M'),
        'event brand wins for Peter Millar gift',
      );
      assert(visitor.txt().includes('Confirm size M'));
    } else await visitor.click('I know my size');
    const size = guest ? 'M' : 'S';
    if (!guest) await visitor.click(size);
    await visitor.click('Confirm size ' + size);
    await wait(() => visitor.txt().includes('Size ' + size + ' sent'), 'shared response');
  }
  await org.click('All invitations');
  let invitations = (await csv.text()).split('\r\n');
  assert.equal(invitations.length, 6);
  org.doc.querySelector('.close').click();
  let golfer;
  for (const [i, size] of ['S', 'M', 'M', 'L', 'XL'].entries()) {
    await org.click('Open fitting', i);
    assert(invitations[i + 1].includes(popup.split('&preview')[0]));
    const t = await open(popup);
    if (i < 2) await t.click('Change my selection');
    else await t.click('I know my size');
    if (i === 2) {
      await t.click('Request a try-on instead');
      await t.click('Change my selection');
    }
    await t.click(size);
    await t.click('Confirm size ' + size);
    await wait(() => t.txt().includes('Size ' + size + ' confirmed'), 'confirmation');
    if (i === 0) golfer = t;
    console.log('Confirmed', i, size);
  }
  await golfer.click('Create free account');
  golfer.doc.querySelector('[name=email]').value = randomUUID() + '@example.test';
  golfer.doc.querySelector('[name=password]').value = randomUUID();
  await golfer.click('Create account');
  await golfer.click('Save to My events');
  await golfer.click('Build my Fit Passport');
  assert(golfer.txt().includes('Blue Bell Charity Invitational'));
  await wait(
    () => org.doc.querySelectorAll('.stats strong')[4]?.textContent === '2',
    'registration',
  );
  await org.click('Order settings');
  await org.click('Lock order now');
  await wait(() => org.txt().includes('Order closed'), 'Order closed: ' + org.txt().slice(-260));
  await org.click('Order totals');
  let rows = (await csv.text()).split('\r\n');
  console.log(rows);
  assert.deepEqual(
    rows.slice(1).map((s) => s.split('","')[4]),
    ['1', '2', '1', '1', '0'],
  );
  assert(rows[1].includes('Closed'));
  await org.click('Roster CSV');
  assert.equal((await csv.text()).split('\r\n').length, 6);
  const end = await open(golfer.w.location.href);
  await end.click('Just right');
  await wait(() => org.txt().includes('Just right'), 'feedback');
  console.log(
    'PASS five golfers, links, try-on, account, saved outing, automatic updates, CSV, locking and feedback',
  );
  // Two independent sessions. A request by itself must never grant access.
  async function signup(url) {
    const t = await open(url);
    t.w.confirm = () => true;
    await t.click('Create free account');
    t.doc.querySelector('[name=email]').value = randomUUID() + '@example.test';
    t.doc.querySelector('[name=password]').value = randomUUID();
    await t.click('Create account');
    return t;
  }
  async function displayName(t, name) {
    const field = () => t.doc.querySelector('[autocomplete=nickname]');
    await wait(field, 'display name on ' + t.txt().slice(-420));
    Object.getOwnPropertyDescriptor(t.w.HTMLInputElement.prototype, 'value').set.call(
      field(),
      name,
    );
    field().dispatchEvent(new t.w.Event('input', { bubbles: true }));
  }
  const passport = await signup(base + '/wardrobe');
  await wait(() => passport.txt().includes('Add a polo'), 'modern Passport');
  assert(!passport.txt().includes('Coming soon'));
  assert(!passport.doc.querySelector('a[href="/wardrobe"]'));
  assert.equal(passport.doc.querySelectorAll('.zr-shirt input').length, 4);
  assert(!passport.doc.querySelector('.zr-shirt details').open);
  function fillPolo(i, text) {
    const input = passport.doc.querySelectorAll('.zr-shirt input')[i];
    Object.getOwnPropertyDescriptor(passport.w.HTMLInputElement.prototype, 'value').set.call(
      input,
      text,
    );
    input.dispatchEvent(new passport.w.Event('input', { bubbles: true }));
  }
  fillPolo(0, 'Holderness & Bourne');
  fillPolo(1, 'L');
  await passport.click('I’d wear this size again');
  await passport.click('Save privately');
  await wait(() => passport.txt().includes('Private polos'), 'private polo saved');
  const pick = passport.doc.querySelector('.zr-compare select');
  pick.value = 'Holderness & Bourne · Signature';
  pick.dispatchEvent(new passport.w.Event('change', { bubbles: true }));
  await passport.click('Compare fit');
  await wait(
    () => passport.txt().includes('Starting size · L'),
    'same sizing across Passport and outings',
  );
  assert(!passport.txt().includes('No clear match yet'));
  passport.doc.querySelector('.zr-personal summary').click();
  await wait(() => passport.doc.querySelector('input[name=height]'), 'optional details');
  passport.doc.querySelector('input[name=height]').value = "5'11";
  await passport.click('Save details');
  await wait(() => passport.txt().includes('Personal details saved.'), 'details saved inline');
  assert(passport.txt().includes('Holderness & Bourne · L'));
  console.log('PASS old bookmark, private favorites, optional details and Passport fit');
  const viewer = await signup(base + '/profile#people');
  await viewer.click('Request a Passport');
  await displayName(viewer, 'Alex');
  await viewer.click('Create request link');
  const invitation = () => viewer.doc.querySelector('[aria-label="Private invitation link"]');
  await wait(invitation, 'private link');
  const owner = await signup(invitation().value);
  await displayName(owner, 'Casey');
  assert(owner.txt().includes('Alex would like'));
  assert(!viewer.doc.querySelector('.zt-person'));
  await owner.click('Allow live access');
  const refresh = () => viewer.doc.querySelector('[aria-label="Refresh Passports"]').click();
  refresh();
  await viewer.click('Casey');
  await wait(() => viewer.txt().includes('No current favorites.'), 'opened Passport');
  await owner.click('Stop sharing');
  refresh();
  await wait(() => !viewer.doc.querySelector('.zt-person'), 'revoked Passport');
  console.log('PASS request, signup, consent, saved Passport and revocation');
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    windows.forEach((w) => w.close());
    server?.close();
    await db.close();
  });
