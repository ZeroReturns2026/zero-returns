import { SharePanel, GuestView, Guide } from './Sharing';
import { useState, useEffect, type ReactNode } from 'react';
import {
  CalendarDays,
  Shirt,
  BookOpen,
  Store,
  Plus,
  Copy,
  Download,
  ChevronDown,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  UserRound,
  TicketCheck,
  Trash2,
  Link2,
  Mail,
  X,
  CircleCheck,
  ScanLine,
} from 'lucide-react';
import { createRoot } from 'react-dom/client';
import {
  closed,
  fmt,
  eastern,
  products,
  sizes,
  type Tour,
  type Player,
  type Item,
} from '../src/clubModel';
type Match = { total: number; best: number; pick: string | null };
const blank: Tour = {
  id: '',
  title: 'Club apparel',
  club: 'Zero Returns',
  deadline: '2099-01-01',
  product: '',
  locked: false,
};
const empty: Player = {
  token: '',
  code: '',
  player: '',
  num: 0,
  role: '',
  size: null,
  outcome: null,
  rev: 0,
};
const newItem = () => ({ product: '', size: '' });
async function api(op: string, args: Record<string, unknown> = {}) {
  const token = localStorage.getItem('zrToken');
  const login = ['login', 'register'].includes(op);
  const r = await fetch(login ? '/api/auth/' + op : '/api/club', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token && !login ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify({ op, ...args }),
  });
  const data = await r.json().catch(() => ({ error: 'Please wait and try again.' }));
  if (!r.ok) throw Error(data.error || 'Please try again later.');
  return data;
}
function select(
  label: string,
  options: string[],
  val: string,
  change: (s: string) => void,
  placeholder = 'Choose a style',
) {
  return (
    <label>
      {label}
      <span className="select">
        <select value={val} onChange={(e) => change(e.target.value)}>
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
        <ChevronDown size={17} />
      </span>
    </label>
  );
}
function Size({ value, set }: { value: string; set: (s: string) => void }) {
  return (
    <div className="sizes">
      {sizes.map((s) => (
        <button key={s} aria-pressed={s === value} onClick={() => set(s)}>
          {s}
        </button>
      ))}
    </div>
  );
}
function Favorite({
  item,
  change,
  omit = [],
}: {
  item: Item;
  change: (i: Item) => void;
  omit?: string[];
}) {
  const available = products.filter((p) => !omit.includes(p)),
    brand = item.product.split(' · ')[0];
  const lines = available.filter((p) => p.startsWith(brand + ' · ')).map((p) => p.split(' · ')[1]);
  return (
    <div className="entry">
      <div className="fields">
        {select(
          'Brand',
          [...new Set(available.map((p) => p.split(' · ')[0]))],
          brand,
          (b) => {
            const found = available.filter((p) => p.startsWith(b + ' · '));
            change({ product: found.length === 1 ? found[0] : b + ' · ', size: '' });
          },
          'Select brand',
        )}
        {select(
          'Polo style',
          lines,
          item.product.split(' · ')[1] || '',
          (s) => change({ ...item, product: brand + ' · ' + s }),
          'Select style',
        )}
      </div>
      <div className="label">Size on the tag</div>
      <Size value={item.size} set={(size) => change({ ...item, size })} />
    </div>
  );
}
function download(name: string, rows: (number | string)[][]) {
  const csv = rows
    .map((row) =>
      row
        .map(
          (x) =>
            '"' +
            String(x)
              .replace(/^([\s]*[=+@-])/, "'$1")
              .replaceAll('"', '""') +
            '"',
        )
        .join(','),
    )
    .join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = name + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
const ready = (item: Item) => products.includes(item.product) && sizes.includes(item.size);
const merge = (list: Item[], add: Item[]) => [
  ...list.filter((x) => !add.some((y) => y.product === x.product)),
  ...add,
];
function Mark() {
  return (
    <svg width="39" height="42" viewBox="0 0 42 46" fill="none" aria-hidden="true">
      <path
        d="M3 4 Q21 -1 39 4 V20 Q38 34 21 43 Q4 34 3 20Z"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path d="M18 30V9L32 14 18 19" fill="currentColor" stroke="currentColor" strokeWidth="1.7" />
      <ellipse cx="20" cy="29" rx="9" ry="3" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
export default function Page() {
  const [page, go] = useState('fit'),
    [event, E] = useState<Tour>(blank),
    [player, P] = useState<Player>(empty),
    [roster, R] = useState<Player[]>([]),
    [auth, A] = useState(false),
    [events, Es] = useState<Tour[]>([]),
    [saves, S] = useState(0),
    [err, fail] = useState(''),
    [toast, T] = useState(''),
    [busy, B] = useState(false),
    [loaded, L] = useState(false);
  const [mode, M] = useState('find'),
    [refs, F] = useState<Item[]>([newItem()]),
    [chosen, C] = useState(''),
    [tally, H] = useState<Match | null>(null),
    [closet, W] = useState<Item[]>([]),
    [consent, G] = useState(false),
    [addition, D] = useState(newItem()),
    [origin, O] = useState(''),
    [invited, I] = useState(false),
    [filter, U] = useState('All players'),
    [search, Q] = useState(''),
    [creating, N] = useState(false),
    [code, K] = useState(''),
    [ext, V] = useState(''),
    [note, J] = useState(''),
    [list, Z] = useState(''),
    [modal, Y] = useState('');

  const [email, Email] = useState(''),
    [revision, Rev] = useState(0),
    [administrator, Admin] = useState(false);
  const [target, Target] = useState(''),
    [comparison, Compare] = useState<Match | null>(null);
  const locked = closed(event),
    match = tally || { total: 0, best: 0, pick: null },
    done = roster.filter((p) => sizes.includes(p.size || '')),
    pending = roster.filter((p) => !p.size),
    fittings = roster.filter((p) => p.size === 'Try-on');
  const stamp = refs.filter(ready);
  const current = closet.find((i) => i.product === event.product);
  const url = (p?: Player) => origin + (p ? '#player=' + p.token : '#event=' + event.id);
  const flash = (m: string) => {
    T(m);
    setTimeout(() => T(''), 3400);
  };
  const act = async (fn: () => Promise<void>) => {
    fail('');
    B(true);
    try {
      await fn();
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Please try again.');
    } finally {
      B(false);
    }
  };
  const navigate = (to: string) => {
    go(to);
    fail('');
    N(false);
    Y('');
    window.scrollTo(0, 0);
  };
  function start(t: Tour, p: Player) {
    E(t);
    P(p);
    M(p.size || closed(t) ? 'done' : 'find');
    C(sizes.includes(p.size || '') ? p.size! : '');
    H(null);
    F([newItem()]);
    navigate('fit');
  }

  async function invite(data: Record<string, string>) {
    const result = await api('invite', data);
    start(result.event, result.player);
    history.replaceState(null, '', '/club#player=' + result.player.token);
  }
  async function account() {
    const info = await api('init');
    A(info.auth);
    Es(info.events);
    Email(info.email || '');
    Admin(!!info.admin);
    W(info.wardrobe);
    G(!!info.consent);
    Rev(info.rev || 0);
    return info;
  }
  useEffect(() => {
    async function boot() {
      O(location.origin + '/club');
      const hash = new URLSearchParams(location.hash.slice(1)),
        token = hash.get('player'),
        id = hash.get('event');
      const ctx = await account();
      I(!!(token || id));
      if (token) await invite({ token });
      else if (id) {
        const t = await api('event', { id });
        if (!t) throw Error('Ask for a current event link.');
        E(t);
        go('code');
      } else if (hash.has('shop')) {
        go('shop');
        if (ctx.events.length) await dashboard(ctx.events[0]);
      } else go('pass');
    }
    boot()
      .catch((e) => {
        go('invalid');
        fail(e.message);
      })
      .finally(() => L(true));
    const back = () => location.reload();
    window.addEventListener('hashchange', back);
    return () => window.removeEventListener('hashchange', back);
  }, []);
  async function dashboard(t: Tour, op = 'roster', extra: Record<string, unknown> = {}) {
    const d = await api(op, { id: t.id, ...extra });
    E(d.event);
    P(d.players[0]);
    R(d.players);
    S(d.saves);

    Es((old) => [d.event, ...old.filter((t) => t.id !== d.event.id)]);
    U('All players');
    Q('');
    V('');
    N(false);
    Y('');
    go('shop');
  }
  async function save(size: string) {
    if (locked || busy) return;
    let updated: Player;
    updated = (await api('save', { token: player.token, size, rev: player.rev })).player;
    P(updated);
    M('done');
    C(size);
    window.scrollTo(0, 0);
  }
  async function feedback(outcome: string) {
    P((await api('feedback', { token: player.token, rev: player.rev, outcome })).player);
    flash('Fit feedback saved.');
  }
  async function passport(items: Item[], opt = consent) {
    const result = await api('passport', { items, consent: opt, rev: revision });
    Rev(result.rev);
    W(items);
    G(opt && !!items.length);
    D(newItem());
    Compare(null);
    flash('Fit Passport updated.');
  }
  async function find() {
    const result = await api('match', { target: event.product, items: refs });
    H(result);
    C(result.pick || '');
    M('choose');
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      flash('Copied to clipboard.');
    } catch {
      J(value);
      Y('copy');
    }
  }
  const personal = (p: Player) =>
    'Hi ' +
    p.player +
    ', please choose your polo size for ' +
    event.title +
    ' at ' +
    event.club +
    ' by ' +
    fmt(event.deadline) +
    '. Use your personal link to submit or change your size. Please keep it private. ' +
    url(p);
  const links = (rows: Player[]) =>
    download(event.title + ' invitations', [
      ['Event', 'Player', 'Role', 'Personal link', 'Player code', 'Invitation'],
      ...rows.map((p) => [event.title, p.player, p.role, url(p), p.code, personal(p)]),
    ]);
  const exportTotals = () =>
    download(event.title + ' order totals', [
      ['Club', 'Event', 'Product', 'Size', 'Quantity', 'Order status'],
      ...sizes.map((s) => [
        event.club,
        event.title,
        event.product,
        s,
        done.filter((p) => p.size === s).length,
        locked ? 'Closed' : 'Draft',
      ]),
    ]);
  const saveOrder = () =>
    download(event.title + ' sizes', [
      ['Club', 'Event', 'Polo', 'Player', 'Role', 'Confirmed size', 'Status'],
      ...roster.map((p) => [
        event.club,
        event.title,
        event.product,
        p.player,
        p.role,
        sizes.includes(p.size || '') ? p.size! : '',
        !p.size ? 'Awaiting reply' : p.size === 'Try-on' ? 'Try-on requested' : 'Confirmed',
      ]),
    ]);
  const validated = refs.every(ready) && new Set(refs.map((r) => r.product)).size === refs.length;

  async function sign(form: HTMLFormElement) {
    const data = Object.fromEntries(new FormData(form));
    const result = await api(modal, { ...data, invitation: invited ? player.token : undefined });
    localStorage.setItem('zrToken', result.token);
    const context = await account();
    Y('');
    if (page === 'shop' && context.events.length) await dashboard(context.events[0]);
    flash(modal === 'register' ? 'Your account is ready.' : 'Welcome back.');
  }
  const login = (
    <div className="actions">
      <button className="btn" onClick={() => Y('register')}>
        Create free account
      </button>
      <button className="outline" onClick={() => Y('login')}>
        Sign in
      </button>
    </div>
  );
  const authForm = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        act(() => sign(form));
      }}
    >
      <h2>{modal === 'register' ? 'Create your account' : 'Welcome back'}</h2>
      <p>One Zero Returns login for events and shopping.</p>
      <label>
        Email
        <input autoFocus name="email" type="email" maxLength={254} required autoComplete="email" />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          minLength={modal === 'register' ? 12 : 1}
          required
          autoComplete={modal === 'register' ? 'new-password' : 'current-password'}
        />
      </label>
      {modal === 'register' && <small>Use at least 12 characters.</small>}
      <button className="btn full" disabled={busy}>
        {modal === 'register' ? 'Create account' : 'Sign in'}
      </button>
      <button
        type="button"
        className="link center"
        onClick={() => {
          fail('');
          Y(modal === 'register' ? 'login' : 'register');
        }}
      >
        {modal === 'register' ? 'Already registered? Sign in' : 'Create free account'}
      </button>
    </form>
  );
  const title = page === 'shop' ? 'Pro shop' : page === 'pass' ? 'Fit Passport' : event.title;
  const nav = (key: string, label: string, icon: ReactNode) => (
    <button
      className={page === key ? 'active' : ''}
      disabled={busy}
      onClick={() => {
        if (page === key) return;
        if (!invited) history.replaceState(null, '', key === 'shop' ? '/club#shop' : '/club');
        if (key === 'shop' && events.length) act(() => dashboard(events[0]));
        else navigate(key);
      }}
    >
      {icon}
      {label}
    </button>
  );
  const favoritePrompt = (
    <>
      {refs.map((item, i) => (
        <div key={i}>
          {i > 0 && (
            <div className="row divide">
              <b>Another favorite</b>
              <button className="link" onClick={() => F(refs.filter((_, idx) => idx !== i))}>
                Remove
              </button>
            </div>
          )}
          <Favorite
            item={item}
            omit={[event.product, ...refs.filter((_, idx) => idx !== i).map((x) => x.product)]}
            change={(v) => F(refs.map((r, j) => (i === j ? v : r)))}
          />
        </div>
      ))}
      {refs.length < 3 && (
        <button className="link add" onClick={() => F([...refs, newItem()])}>
          <Plus /> Add another polo
        </button>
      )}
    </>
  );
  const fitting = (
    <section className="card main">
      {mode !== 'done' && (
        <div className="tabs">
          <button
            aria-pressed={mode === 'find' || !!tally}
            onClick={() => {
              M('find');
              H(null);
              C('');
            }}
          >
            <ScanLine />
            Find my fit
          </button>
          <button
            aria-pressed={mode === 'choose' && !tally}
            onClick={() => {
              M('choose');
              H(null);
              C('');
            }}
          >
            <TicketCheck />I know my size
          </button>
        </div>
      )}
      {mode === 'find' && (
        <>
          <h2>Which polo fits you best?</h2>
          <p>Start with a polo you already own and love.</p>
          {!!closet.length && (
            <div className="saved">
              {closet.map((x) => (
                <button
                  key={x.product}
                  className="link"
                  onClick={() => {
                    if (x.product === event.product) {
                      M('choose');
                      C(x.size);
                    } else F([x]);
                  }}
                >
                  <BookOpen />
                  {x.product} · {x.size}
                </button>
              ))}
            </div>
          )}
          {favoritePrompt}
          <button className="btn full" disabled={!validated || busy} onClick={() => act(find)}>
            Find my size
          </button>
          <button
            className="link center"
            onClick={() => {
              M('choose');
              H(null);
            }}
          >
            My polo isn’t listed
          </button>
        </>
      )}

      {mode === 'choose' && (
        <>
          {tally ? (
            <>
              <div className="eyebrow">Fit comparison</div>
              <h2>{match.pick ? 'Suggested size · ' + match.pick : 'No clear match yet'}</h2>
              <p>
                {match.pick
                  ? match.best +
                    ' of ' +
                    match.total +
                    ' golfers with the same favorites preferred ' +
                    match.pick +
                    '.'
                  : 'We don’t have enough agreement yet. Choose a size or request a try-on.'}
              </p>
              <button className="link add" onClick={() => M('find')}>
                Edit favorite polos
              </button>
            </>
          ) : (
            <>
              <h2>Choose your polo size</h2>
              <p>{event.product}</p>
              {current && <p>Your Passport lists {current.size} for this style.</p>}
            </>
          )}
          <div className="label">Your selection</div>
          <Size value={chosen} set={C} />
          <button
            className="btn full"
            disabled={!sizes.includes(chosen) || busy}
            onClick={() => act(() => save(chosen))}
          >
            Confirm {sizes.includes(chosen) ? 'size ' + chosen : 'my size'}
          </button>
          <button className="link center" disabled={busy} onClick={() => act(() => save('Try-on'))}>
            Request a try-on instead
          </button>
        </>
      )}
      {mode === 'done' && (
        <>
          <CircleCheck className="big" />
          <h2>
            {!player.size
              ? 'Ordering is closed'
              : player.size === 'Try-on'
                ? 'Try-on requested'
                : 'Size ' + player.size + ' confirmed'}
          </h2>
          <p>
            {player.player} · {event.title}
          </p>
          <p>
            {player.size === 'Try-on'
              ? 'The organizer can see your request. No size has been ordered.'
              : player.size
                ? 'Your selection is on the event roster.'
                : 'Contact your organizer for help.'}
          </p>
          {!locked && (
            <button
              className="link add"
              onClick={() => {
                M('choose');
                H(null);
              }}
            >
              Change my selection
            </button>
          )}
          {locked && sizes.includes(player.size || '') && (
            <>
              <h3>How did your polo fit?</h3>
              <p>Answer after trying it on.</p>
              <div className="actions">
                {['Too small', 'Just right', 'Too large'].map((v) => (
                  <button
                    className="outline"
                    key={v}
                    aria-pressed={v === player.outcome}
                    onClick={() => act(() => feedback(v))}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="divide">
            <h3>Keep your favorites for next time</h3>
            <p>
              Save the styles you love for future events and shopping. Your wardrobe stays separate
              from the club’s order.
            </p>
            {!auth ? (
              login
            ) : (
              <>
                {(stamp.length > 0 || player.outcome === 'Just right') && (
                  <button
                    className="btn full"
                    onClick={() =>
                      act(async () => {
                        await passport(
                          merge(closet, [
                            ...stamp,
                            ...(player.outcome === 'Just right'
                              ? [{ product: event.product, size: player.size! }]
                              : []),
                          ]),
                        );
                        navigate('pass');
                      })
                    }
                  >
                    Save favorites to Fit Passport
                  </button>
                )}
                <button className="link add" onClick={() => navigate('pass')}>
                  <BookOpen />
                  {closet.length ? 'View' : 'Build'} my Fit Passport
                </button>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
  const gift = (
    <aside className="card gift">
      <div className="giftphoto">
        <span>Event gift</span>
      </div>
      <div className="gifttext">
        <div className="eyebrow">Men’s golf polo</div>
        <h2>{event.product.split(' · ')[0]}</h2>
        <p>{event.product.split(' · ')[1]} polo</p>
        <div className="divide mini">
          <UserRound />
          <div>
            <b>{player.player}</b>
            <small>{player.role}</small>
          </div>
        </div>
        <div className="mini">
          <ShieldCheck />
          <div>
            {locked
              ? 'Size changes are closed.'
              : 'Confirm before embroidery. You can edit your size until the order closes.'}
          </div>
        </div>
        <small>Photo for illustration only.</small>
      </div>
    </aside>
  );
  const parsed = list
    .trim()
    .split(/\n/)
    .filter((l) => l.trim())
    .map((line) => {
      const [player, role] = line.split(/[|\t]/);
      return { player: player.trim(), role: role?.trim() || 'Player' };
    });
  const builder = (
    <form
      className="card main builder"
      onSubmit={(e) => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(e.currentTarget));
        act(async () => {
          const t = await api('create', { ...v, roster: parsed });
          Z('');
          N(false);
          Es([t, ...events]);
          await dashboard(t);
          flash('Event created. Invitations are ready.');
          Y('invite');
        });
      }}
    >
      <div className="row">
        <h2>New event</h2>
        <button className="link" type="button" onClick={() => N(false)}>
          Cancel
        </button>
      </div>
      <div className="fields">
        <label>
          Club or organization
          <input name="club" placeholder="Club name" maxLength={90} required />
        </label>
        <label>
          Event name
          <input name="title" placeholder="Spring Invitational" maxLength={90} required />
        </label>
      </div>
      <div className="fields">
        <label>
          Event polo
          <span className="select">
            <select name="product" defaultValue={products[1]}>
              {products.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
            <ChevronDown />
          </span>
        </label>
        <label>
          Sizes due by 11:59 pm ET
          <input name="deadline" required type="date" min={eastern()} />
        </label>
      </div>
      <label>
        Player roster · {parsed.length} of 500
        <textarea
          required
          rows={6}
          placeholder={'Alex Reed | Member\nSam Quinn | Guest'}
          value={list}
          onChange={(e) => Z(e.target.value)}
        />
      </label>
      <p>
        Paste one name per line, optionally followed by a tab or | and a role. Each line creates a
        separate invitation. Check duplicates before creating.
      </p>
      {new Set(parsed.map((p) => p.player.toLowerCase())).size !== parsed.length && (
        <div className="notice">
          Repeated names found. Add an initial or player number to distinguish them.
        </div>
      )}
      <button
        className="btn"
        disabled={
          busy ||
          !auth ||
          !parsed.length ||
          parsed.length > 500 ||
          new Set(parsed.map((p) => p.player.toLowerCase())).size !== parsed.length
        }
      >
        Create event &amp; links
      </button>
    </form>
  );
  const filtered = roster.filter(
    (p) =>
      (filter === 'All players' ||
        (filter === 'Missing' && !p.size) ||
        (filter === 'Try-on' && p.size === 'Try-on') ||
        (filter === 'Confirmed' && sizes.includes(p.size || ''))) &&
      (p.player + ' ' + p.role).toLowerCase().includes(search.toLowerCase()),
  );

  const shop = !auth ? (
    <section className="card main builder">
      <h2>Manage event apparel</h2>
      <p>
        Create an account to set up an event, issue private player links and collect sizes before
        embroidery.
      </p>
      {login}
    </section>
  ) : creating ? (
    builder
  ) : !events.length ? (
    <section className="card main builder">
      <h2>Plan your first event</h2>
      <p>Choose a polo and paste your roster to create personal fitting links.</p>
      <button className="btn" onClick={() => N(true)}>
        <Plus />
        New event
      </button>
    </section>
  ) : (
    <>
      <div className="row space">
        <div className="switch">
          <select
            disabled={busy}
            aria-label="Select event"
            value={event.id}
            onChange={(e) => act(() => dashboard(events.find((t) => t.id === e.target.value)!))}
          >
            {events.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} · {t.club + ' · ' + t.deadline}
              </option>
            ))}
          </select>
          <ChevronDown />
        </div>
        <button className="btn" onClick={() => N(true)}>
          <Plus />
          New event
        </button>
      </div>
      <section className="card main">
        <div className="row">
          <div>
            <div className="eyebrow">{locked ? 'Order closed' : 'Collecting sizes'}</div>
            <h2>{event.title}</h2>
            <p>
              {event.product} · Due {fmt(event.deadline)} ET
            </p>
          </div>
          <div className="actions">
            <button className="outline" onClick={() => Y('lock')}>
              <LockKeyhole />
              Order settings
            </button>
            <button className="btn" onClick={() => Y('invite')}>
              <Mail />
              Invite players
            </button>
          </div>
        </div>
        <div className="stats">
          {[
            ['Players', roster.length],
            ['Confirmed', done.length],
            ['Missing', pending.length],
            ['Try-on', fittings.length],
            ['New accounts', saves],
          ].map(([label, n]) => (
            <div key={label}>
              <strong>{n}</strong>
              {label}
            </div>
          ))}
        </div>
        <div className="track">
          <div style={{ width: (done.length / Math.max(1, roster.length)) * 100 + '%' }} />
        </div>
        <div className="row">
          <h3>Confirmed pieces</h3>
          <div className="actions">
            <button className="link" onClick={exportTotals}>
              <Download />
              Order totals
            </button>
            <button className="link" onClick={saveOrder}>
              <Download />
              Roster CSV
            </button>
          </div>
        </div>
        <div className="counts">
          {sizes.map((s) => (
            <div key={s}>
              {s} <b>{done.filter((p) => p.size === s).length}</b>
            </div>
          ))}
        </div>
        <small>
          Only confirmed sizes count toward the order. New accounts count registrations through a
          player link.
        </small>
      </section>
      <section className="card main roster">
        <div className="row">
          <h2>Player roster</h2>
          <button className="link" onClick={() => act(() => dashboard(event))}>
            <RefreshCw /> Refresh
          </button>
        </div>
        <div className="fields">
          <input
            value={search}
            placeholder="Search players or roles"
            aria-label="Search players"
            onChange={(e) => Q(e.target.value)}
          />
          {select('', ['All players', 'Confirmed', 'Missing', 'Try-on'], filter, U, '')}
        </div>
        {filtered.map((p) => (
          <div className="person" key={p.token}>
            <div>
              <b>{p.player}</b>
              <small>
                {p.role}
                {p.outcome ? ' · ' + p.outcome : ''}
              </small>
            </div>
            <span className={'pill ' + (p.size === 'Try-on' ? 'hold' : p.size ? 'yes' : '')}>
              {p.size || 'Missing'}
            </span>
            <button
              className="link"
              onClick={() => {
                window.open(url(p), '_blank', 'noopener,noreferrer');
              }}
            >
              Open fitting
            </button>
            <button className="link" onClick={() => copy(personal(p))}>
              <Copy />
              Invite
            </button>
            {
              <button
                className="link"
                aria-label={'Reissue link for ' + p.player}
                title="Replace player link"
                onClick={() => {
                  if (confirm('Invalidate the old link and issue a new one for ' + p.player + '?'))
                    act(() => dashboard(event, 'reissue', { token: p.token }));
                }}
              >
                <RefreshCw />
              </button>
            }
          </div>
        ))}
        {!filtered.length && <p>No players match this filter.</p>}
      </section>
    </>
  );

  const myItems = closet.filter((i) => i.product !== target).slice(0, 3);
  const pass = (
    <div className="grid">
      <section className="card main">
        {!auth ? (
          <>
            <h2>Remember what fits.</h2>
            <p>
              Save the polos you love. Bring your sizes to the next event and compare styles when
              shopping. Share your favorites with someone picking out a gift.
            </p>
            {login}
            <a className="link add" href="/club#guide">
              See how it works
            </a>
          </>
        ) : (
          <>
            <h2>My favorite polos</h2>
            <p>Save only sizes you’ve worn and would choose again.</p>
            {closet.map((x) => (
              <div className="row divide" key={x.product}>
                <b>
                  {x.product} · {x.size}
                </b>
                <button
                  aria-label={'Remove ' + x.product}
                  className="link"
                  onClick={() => act(() => passport(closet.filter((y) => y.product !== x.product)))}
                >
                  <Trash2 />
                </button>
              </div>
            ))}

            <div className="divide">
              <h3>Add a favorite</h3>
              <Favorite item={addition} change={D} />
              <button
                className="btn full"
                disabled={busy || !ready(addition)}
                onClick={() => act(() => passport(merge(closet, [addition])))}
              >
                {closet.some((i) => i.product === addition.product) ? 'Update size' : 'Save polo'}
              </button>
            </div>
            {!!closet.length && (
              <label className="check divide">
                <input
                  type="checkbox"
                  checked={consent}
                  disabled={busy}
                  onChange={(e) => {
                    const opt = e.target.checked;
                    act(() => passport(closet, opt));
                  }}
                />
                Include my favorites in group comparisons. I can turn this off anytime.
              </label>
            )}
            <SharePanel items={closet} api={api} />
            <p className="divide">Signed in as {email}</p>
            <div className="actions">
              <a className="link" href="/profile">
                Full wardrobe
              </a>
              {administrator && <a href="/dashboard">Admin reports</a>}
            </div>
          </>
        )}
      </section>
      <aside className="card main">
        <BookOpen className="big" />
        <h2>Find my size</h2>
        <p>
          {closet.length
            ? 'Compare another polo using up to three saved favorites.'
            : 'Save a favorite first to compare sizes across brands.'}
        </p>
        {!!closet.length && (
          <>
            {select('Shopping for', products, target, (v) => {
              Target(v);
              Compare(null);
            })}
            {closet.some((i) => i.product === target) ? (
              <p>You saved size {closet.find((i) => i.product === target)?.size}.</p>
            ) : (
              <>
                <button
                  className="btn full"
                  disabled={!target || busy}
                  onClick={() =>
                    act(async () => Compare(await api('match', { target, items: myItems })))
                  }
                >
                  Compare fit
                </button>
                {comparison && (
                  <div className="notice">
                    {comparison.pick
                      ? 'Size ' +
                        comparison.pick +
                        ' was preferred by ' +
                        comparison.best +
                        ' of ' +
                        comparison.total +
                        ' matching shoppers.'
                      : 'We need more matching favorites to suggest a size.'}
                  </div>
                )}
              </>
            )}
          </>
        )}
        {invited && (
          <button className="link add" onClick={() => navigate('fit')}>
            Return to fitting
          </button>
        )}
      </aside>
    </div>
  );
  if (!loaded)
    return (
      <main className="loading">
        <Mark />
        Zero Returns
      </main>
    );

  return (
    <>
      <header>
        <div className="wrap row">
          <div className="brand">
            <Mark />
            Zero Returns
          </div>
          {!['code', 'invalid'].includes(page) && (
            <nav>
              {invited && nav('fit', 'Fitting', <Shirt />)}
              {nav('pass', 'Fit Passport', <BookOpen />)}
              {!invited && nav('shop', 'Pro shop', <Store />)}
            </nav>
          )}
          {auth ? (
            <button
              className="link"
              onClick={() => {
                localStorage.removeItem('zrToken');
                location.reload();
              }}
            >
              Sign out
            </button>
          ) : (
            <button className="link" onClick={() => Y('login')}>
              Sign in
            </button>
          )}
        </div>
      </header>
      <div className={'hero ' + (page === 'shop' || page === 'pass' ? 'short' : '')}>
        <div className="wrap">
          <div className="eyebrow">
            <span />
            {page === 'pass' ? 'Zero Returns' : page === 'shop' ? 'Event management' : event.club}
          </div>
          <h1>{page === 'invalid' ? 'Invitation unavailable' : title}</h1>
          {(page === 'fit' || page === 'code') && (
            <div className="due">
              <CalendarDays />
              {locked ? 'Order closed' : 'Sizes due ' + fmt(event.deadline)}
            </div>
          )}
        </div>
      </div>
      <main className="wrap body">
        {page === 'shop' ? (
          shop
        ) : page === 'pass' ? (
          pass
        ) : page === 'fit' ? (
          <div className="grid">
            {fitting}
            {gift}
          </div>
        ) : page === 'code' ? (
          <form
            className="card main builder"
            onSubmit={(e) => {
              e.preventDefault();
              act(async () => {
                await invite({ id: event.id, code });
              });
            }}
          >
            <h2>Find your fitting</h2>
            <p>Enter the private code from your invitation.</p>
            <label>
              Player code
              <input required value={code} onChange={(e) => K(e.target.value)} />
            </label>
            <button className="btn" disabled={busy}>
              Open fitting
            </button>
          </form>
        ) : (
          <p>Please ask your organizer for a current link.</p>
        )}

        <footer>
          <a className="link" href="/club#guide" target="_blank" rel="noreferrer">
            How it works
          </a>
          <span>
            {invited
              ? 'Keep your invitation private'
              : 'Your wardrobe stays separate from the event roster.'}
          </span>
        </footer>
      </main>
      {modal && (
        <div className="overlay" onClick={() => Y('')}>
          <section
            role="dialog"
            aria-modal="true"
            className="card main dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <button className="close link" aria-label="Close" onClick={() => Y('')}>
              <X />
            </button>

            {['register', 'login'].includes(modal) ? (
              authForm
            ) : modal === 'invite' ? (
              <>
                <h2>Invite players</h2>
                <p>
                  {event.title} · {roster.length} invitations
                </p>
                <div className="notice">
                  Each personal link can edit one player’s selection. Send it only to that player.
                </div>
                <h3>Personal links</h3>
                <p>
                  Use one row per golfer in your mail merge. Never send the whole file to players.
                </p>
                <div className="actions">
                  <button className="btn" onClick={() => links(roster)}>
                    <Download />
                    All invitations
                  </button>
                  <button
                    className="outline"
                    disabled={!pending.length}
                    onClick={() => links(pending)}
                  >
                    Missing only ({pending.length})
                  </button>
                </div>
                <div className="divide">
                  <h3>One event link</h3>
                  <p>
                    Send this link to the group. Give each player their own code from the invitation
                    file separately.
                  </p>
                  <input readOnly value={url()} onFocus={(e) => e.target.select()} />
                  <button className="link add" onClick={() => copy(url())}>
                    <Link2 />
                    Copy event link
                  </button>
                </div>
              </>
            ) : modal === 'copy' ? (
              <>
                <h2>Copy invitation</h2>
                <textarea readOnly rows={7} value={note} onFocus={(e) => e.target.select()} />
              </>
            ) : (
              <>
                <h2>Order settings</h2>
                <p>
                  Changes close at 11:59 pm Eastern on {fmt(event.deadline)}. Locking stops edits
                  and enables fit feedback.
                </p>
                <div className="notice">
                  {pending.length + fittings.length} unresolved players. Check these before
                  ordering.
                </div>
                <button
                  className="btn"
                  onClick={() =>
                    act(() => dashboard(event, 'lock', { locked: event.locked ? 0 : 1 }))
                  }
                >
                  {event.locked ? 'Remove manual lock' : 'Lock order now'}
                </button>
                <div className="divide">
                  <label>
                    Change deadline
                    <input
                      type="date"
                      min={eastern()}
                      value={ext}
                      onChange={(e) => V(e.target.value)}
                    />
                  </label>
                  <button
                    disabled={!ext || ext < eastern()}
                    className="outline"
                    onClick={() => act(() => dashboard(event, 'extend', { deadline: ext }))}
                  >
                    Save date
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}
      {(err || toast) && (
        <button
          className={'toast ' + (err ? 'error' : '')}
          role="status"
          onClick={() => {
            fail('');
            T('');
          }}
        >
          {err || toast}
          <X />
        </button>
      )}
    </>
  );
}

const route = new URLSearchParams(location.hash.slice(1));
if (route.has('gift') || route.has('guide'))
  window.addEventListener('hashchange', () => location.reload());
createRoot(document.getElementById('app')!).render(
  route.has('gift') ? (
    <GuestView token={route.get('gift') || ''} mark={<Mark />} />
  ) : route.has('guide') ? (
    <Guide focus={route.get('guide') || ''} mark={<Mark />} />
  ) : (
    <Page />
  ),
);
