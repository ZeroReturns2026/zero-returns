import { PersonalDetails } from './PersonalDetails';
import { People, QuickSizes } from './People';
import { PreferenceCard, PreferenceFields, SavedPolo, AfterWear, ComparePanel } from './FitUI';
import { favorite, orderFavorites, remember, describe, fitTip, type Preferences } from '../src/fit';
import { ShirtFields, PassportEditor } from './ShirtFields';
import { blankLabel, labelFor, labelKey, cleanLabel, identify, type Label } from '../src/shirt';
import type { FitResult } from '../src/services/eventFit';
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
// An organizer can try a fitting in another tab without using their account there.
const preview = new URLSearchParams(location.hash.slice(1)).has('preview');
const session = preview ? sessionStorage : localStorage;
const sessionKey = preview ? 'zrPreview' : 'zrToken';
type Outing = Tour & { token: string; size: string | null };
async function api(op: string, args: Record<string, unknown> = {}) {
  const token = session.getItem(sessionKey);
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
  const [staging, stage] = useState(false);
  const [outings, setOutings] = useState<Outing[]>([]);
  const [syncError, setSyncError] = useState(false);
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
    [refs, F] = useState<Label[]>([blankLabel()]),
    [chosen, C] = useState(''),
    [tally, H] = useState<FitResult | null>(null),
    [closet, W] = useState<Item[]>([]),
    [consent, G] = useState(false),
    [labels, setLabels] = useState<Label[]>([]),
    [origin, O] = useState(''),
    [invited, I] = useState(false),
    [filter, U] = useState('All players'),
    [search, Q] = useState(''),
    [creating, N] = useState(false),
    [fullName, setFullName] = useState(''),
    [reviews, setReviews] = useState<{ id: string; entered: string; choice: string }[]>([]),
    [ext, V] = useState(''),
    [note, J] = useState(''),
    [list, Z] = useState(''),
    [modal, Y] = useState('');

  const [email, Email] = useState(''),
    [revision, Rev] = useState(0),
    [administrator, Admin] = useState(false);

  const [prefs, setPrefs] = useState<Preferences>({}),
    [goal, setGoal] = useState<Preferences>({}),
    [detailOptIn, setDetail] = useState(false);
  const favorites = orderFavorites(closet, prefs);
  const personalLabels = labels.filter(favorite);
  const loadFit = (v: { preferences?: Preferences; detailOptIn?: boolean } | undefined) => {
    setPrefs(v?.preferences ?? {});
    setGoal(v?.preferences ?? {});
    setDetail(!!v?.detailOptIn);
  };
  async function changeWardrobe(next: Item[]) {
    let saved = false;
    await act(async () => {
      await passport(next);
      saved = true;
    });
    return saved;
  }
  const shared = invited && !player.token;
  const beginShared = () =>
    start(event, { ...empty, player: fullName.trim(), role: 'Event guest' });
  const locked = closed(event),
    done = roster.filter((p) => sizes.includes(p.size || '')),
    pending = roster.filter((p) => !p.size),
    fittings = roster.filter((p) => p.size === 'Try-on');
  const entered = refs.filter((r) => r.brand.trim() && r.size.trim()).map(cleanLabel);
  const known = entered.map(identify).filter((r): r is Item => !!r);
  const stamp = known.filter(
    (r, i) =>
      known.findIndex((x) => x.product === r.product) === i &&
      !known.some((x) => x.product === r.product && x.size !== r.size),
  );
  const privateExtras = entered.filter(
    (r, i) =>
      !identify(r) &&
      !labels.some((x) => labelKey(x) === labelKey(r)) &&
      entered.findIndex((x) => labelKey(x) === labelKey(r)) === i,
  );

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
    F([blankLabel()]);
    navigate('fit');
  }

  async function invite(data: Record<string, string>) {
    const result = await api('invite', data);
    start(result.event, result.player);
    history.replaceState(
      null,
      '',
      '/club#player=' + result.player.token + (preview ? '&preview' : ''),
    );
  }
  async function account() {
    const info = await api('init');
    A(info.auth);
    stage(!!info.staging);
    setOutings(info.outings || []);
    Es(info.events);
    Email(info.email || '');
    Admin(!!info.admin);
    loadFit(info);
    W(info.wardrobe);
    setLabels(info.labels ?? []);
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
        go('welcome');
      } else if (
        hash.has('shop') ||
        (!location.hash && location.pathname.replace(/\/$/, '') === '/club')
      ) {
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
  useEffect(() => {
    if (!auth || page !== 'shop' || !event.id || creating || busy || modal) return;
    let stopped = false,
      running = false;
    async function sync() {
      if (running || document.hidden) return;
      running = true;
      try {
        const d = await api('roster', { id: event.id });
        if (!stopped) {
          R(d.players);
          setReviews(d.review || []);
          E(d.event);
          S(d.saves);
          setSyncError(false);
        }
      } catch {
        if (!stopped) setSyncError(true);
      } finally {
        running = false;
      }
    }
    const timer = setInterval(sync, 5000);
    document.addEventListener('visibilitychange', sync);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [page, event.id, creating, auth, busy, modal]);
  async function trial() {
    if (!auth) {
      const login = await api('register', {
        email: 'outing-' + crypto.randomUUID() + '@example.test',
        password: crypto.randomUUID(),
      });
      session.setItem(sessionKey, login.token);
      await account();
    }
    const t = await api('create', {
      title: 'Blue Bell Charity Invitational',
      club: 'Fairway Scholars Fund',
      product: products[0],
      deadline: new Date(Date.now() + 35 * 86400000).toISOString().slice(0, 10),
      roster: ['Jamie Parker', 'Drew Allen', 'Morgan Lee', 'Sam Brooks', 'Casey Ellis'].map(
        (player) => ({ player, role: 'Guest' }),
      ),
    });
    await dashboard(t);
    window.scrollTo(0, 0);
  }
  const tryOuting = staging && (
    <div className="zr-trial">
      <span className="eyebrow">Practice outing</span>
      <h3>Blue Bell Charity Invitational</h3>
      <p>
        Start with five fictional golfers and a Peter Millar polo. Open a fitting to try each
        invitation. No emails will go out.
      </p>
      <button className="btn" disabled={busy} onClick={() => act(trial)}>
        Start five-golfer test
      </button>
      {!auth && (
        <small>
          This creates a temporary organizer login in this browser. Signing out ends access.
        </small>
      )}
    </div>
  );
  async function dashboard(t: Tour, op = 'roster', extra: Record<string, unknown> = {}) {
    const d = await api(op, { id: t.id, ...extra });
    E(d.event);
    P(d.players[0]);
    R(d.players);
    setReviews(d.review || []);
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
    if (shared) {
      await api('submitName', { id: event.id, name: player.player, size });
      P({ ...player, size });
      M('done');
      C(size);
      window.scrollTo(0, 0);
      return;
    }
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
  async function passport(
    items: Item[],
    opt = consent,
    notes = labels,
    preferences = prefs,
    details = detailOptIn,
  ) {
    const result = await api('passport', {
      items,
      labels: notes,
      preferences,
      detailOptIn: details,
      consent: opt,
      rev: revision,
    });
    Rev(result.rev);
    W(items);
    G(opt && items.some(favorite));
    setLabels(notes);
    loadFit({ preferences, detailOptIn: opt && details && items.some(favorite) });
    H(null);
    flash('Fit Passport updated.');
  }
  async function find() {
    if (current) {
      H(null);
      C(favorite(current) ? current.size : '');
      M('choose');
      return;
    }
    const result: FitResult = await api('eventFit', {
      target: event.product,
      labels: entered,
      preferences: goal,
    });
    H(result);
    C(result.selection || '');
    M('choose');
    window.scrollTo(0, 0);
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
      ['Event', 'Player', 'Role', 'Personal link', 'Invitation'],
      ...rows.map((p) => [event.title, p.player, p.role, url(p), personal(p)]),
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
  const conflict = stamp.some((x) =>
    closet.some((y) => x.product === y.product && x.size === y.size && !favorite(y)),
  );
  const validated = entered.length > 0;

  async function sign(form: HTMLFormElement) {
    const data = Object.fromEntries(new FormData(form));
    const result = await api(modal, {
      ...data,
      invitation: (invited && player.token) || undefined,
      sharedEvent: shared ? event.id : undefined,
    });
    session.setItem(sessionKey, result.token);
    const context = await account();
    Y('');
    if (page === 'welcome' && fullName.trim() && !locked) beginShared();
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
  const title =
    page === 'shop' ? 'Event dashboard' : page === 'pass' ? 'Fit Passport' : event.title;
  const nav = (key: string, label: string, icon: ReactNode) => (
    <button
      className={page === key ? 'active' : ''}
      disabled={busy}
      onClick={() => {
        if (page === key) return;
        if (!invited) history.replaceState(null, '', key === 'shop' ? '/club#shop' : '/profile');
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
          <ShirtFields
            compact
            value={item}
            change={(v) => F(refs.map((r, j) => (i === j ? v : r)))}
          />
        </div>
      ))}
      {refs.length < 3 && (
        <button className="link add" onClick={() => F([...refs, blankLabel()])}>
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
          <p>Just enter the brand and size of a polo you love.</p>
          {(favorites.length > 0 || personalLabels.length > 0) && (
            <div className="saved">
              {favorites.map((x) => (
                <button
                  key={x.product}
                  className="link"
                  onClick={() => {
                    if (x.product === event.product) {
                      M('choose');
                      C(x.size);
                    } else F([labelFor(x)]);
                  }}
                >
                  <BookOpen />
                  {x.product} · {x.size}
                </button>
              ))}
              {personalLabels.map((l, i) => (
                <button key={'personal' + i} className="link" onClick={() => F([cleanLabel(l)])}>
                  <BookOpen />
                  {[l.brand, l.style, l.cut, l.size].filter(Boolean).join(' · ')}
                </button>
              ))}
            </div>
          )}
          <fieldset className="zr-entry" disabled={busy}>
            {favoritePrompt}
            <details className="zr-extra zr-prefs">
              <summary>Fit preferences (optional){goal.shape ? ' · ' + goal.shape : ''}</summary>
              <PreferenceFields prefs={goal} change={setGoal} />
            </details>
          </fieldset>
          {conflict && (
            <p role="status">
              Your Passport has a different fit rating for this polo. This comparison won’t change
              your saved rating.
            </p>
          )}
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
            Choose my size directly
          </button>
        </>
      )}

      {mode === 'choose' && (
        <>
          {tally ? (
            <>
              <div className="eyebrow">Fit comparison</div>
              <h2>{tally.title}</h2>
              <p>{tally.reason}</p>
              <button className="link add" onClick={() => M('find')}>
                Edit favorite polos
              </button>
            </>
          ) : (
            <>
              <h2>Choose your polo size</h2>
              <p>{event.product}</p>
              {current && (
                <div className="zr-advice">
                  Your Passport · {current.size} · {describe(current.review)}
                  {current.review && !favorite(current) && <div>{fitTip(current.review)}</div>}
                </div>
              )}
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
            {shared
              ? player.size === 'Try-on'
                ? 'Try-on request sent'
                : 'Size ' + player.size + ' sent'
              : !player.size
                ? 'Ordering is closed'
                : player.size === 'Try-on'
                  ? 'Try-on requested'
                  : 'Size ' + player.size + ' confirmed'}
          </h2>
          <p>
            {player.player} · {event.title}
          </p>
          <p>
            {shared
              ? 'Your response went to the organizer. If a name or size needs checking, they’ll review it before ordering. Contact them for changes.'
              : player.size === 'Try-on'
                ? 'The organizer can see your request. No size has been ordered.'
                : player.size
                  ? 'Your selection is on the event roster.'
                  : 'Contact your organizer for help.'}
          </p>
          {!locked && !shared && (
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
              <details className="zr-detail" open={!auth}>
                <summary>Send a fit check to the organizer</summary>
                <p>How did the event polo fit after you wore it?</p>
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
              </details>
              {auth && (
                <AfterWear
                  key={player.token + '-' + player.size}
                  item={{ product: event.product, size: player.size! }}
                  items={closet}
                  outcome={player.outcome}
                  busy={busy}
                  save={changeWardrobe}
                />
              )}
            </>
          )}
          <div className="divide">
            <h3>Keep your favorites for next time</h3>
            {auth && !shared && (
              <button
                className="outline add"
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    const keep = !outings.some((o) => o.token === player.token);
                    await api('bookmark', { token: player.token, keep });
                    setOutings((await api('init')).outings);
                    flash(keep ? 'Saved to My events.' : 'Removed from My events.');
                  })
                }
              >
                {outings.some((o) => o.token === player.token)
                  ? 'Remove from My events'
                  : 'Save to My events'}
              </button>
            )}
            <p>
              Save the styles you love for future events and shopping. Your wardrobe stays separate
              from the club’s order.
            </p>
            {!auth ? (
              login
            ) : (
              <>
                {(stamp.length > 0 || privateExtras.length > 0) &&
                  !conflict &&
                  labels.length + privateExtras.length <= 100 && (
                    <button
                      className="btn full"
                      onClick={() =>
                        act(async () => {
                          await passport(
                            remember(closet, stamp),
                            consent,
                            [...labels, ...privateExtras],
                            goal,
                          );
                          navigate('pass');
                        })
                      }
                    >
                      {privateExtras.length
                        ? 'Save polos to Fit Passport'
                        : 'Save favorites to Fit Passport'}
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
        Paste one name per line, optionally followed by a tab or | and a role. Leave out emails and
        phone numbers. Check the roster before creating the event.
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
      {tryOuting}
      <h2>Manage event apparel</h2>
      <p>
        Create an event, send one link through your club and download size totals before embroidery.
      </p>
      {login}
    </section>
  ) : creating ? (
    builder
  ) : !events.length ? (
    <section className="card main builder">
      {tryOuting}
      <h2>Plan your first event</h2>
      <p>
        Choose a polo, paste the registered names and share one link. No golfer email list needed.
      </p>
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
            <button className="link" disabled={busy} onClick={exportTotals}>
              <Download />
              Order totals
            </button>
            <button className="link" disabled={busy} onClick={saveOrder}>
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
          Name matches use the registration name without identity verification. New accounts include
          registrations through either invitation link.
        </small>
      </section>
      {reviews.length > 0 && (
        <section className="card main roster">
          <h2>Check shared responses ({reviews.length})</h2>
          <p>
            These names didn’t match one player or the size differs from a saved choice. Check with
            the golfer before applying a change. Pending responses are excluded from totals.
          </p>
          {reviews.map((r) => (
            <form
              key={r.id}
              className="divide"
              onSubmit={(e) => {
                e.preventDefault();
                const selected = new FormData(e.currentTarget).get('who');
                const p = roster.find((x) => String(x.num) === selected);
                if (
                  p &&
                  confirm(
                    'Apply ' +
                      r.choice +
                      ' to ' +
                      p.player +
                      '? Current selection: ' +
                      (p.size || 'none') +
                      '.',
                  )
                )
                  act(() =>
                    dashboard(event, 'resolveName', { ticket: r.id, num: p.num, rev: p.rev }),
                  );
              }}
            >
              <strong>
                {r.entered} · {r.choice}
              </strong>
              <label>
                Assign to
                <select name="who" required defaultValue="">
                  <option value="">Choose a registered golfer</option>
                  {roster.map((p) => (
                    <option key={p.num} value={p.num}>
                      {p.player} · {p.role} · {p.size || 'Missing'}
                    </option>
                  ))}
                </select>
              </label>
              <div className="actions">
                <button className="btn" disabled={locked || busy}>
                  Apply size
                </button>
                <button
                  className="link"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (confirm('Dismiss this response without changing the roster?'))
                      act(() => dashboard(event, 'resolveName', { ticket: r.id, dismiss: true }));
                  }}
                >
                  Dismiss
                </button>
              </div>
            </form>
          ))}
        </section>
      )}
      <section className="card main roster">
        <div className="row">
          <div>
            <h2>Player roster</h2>
            <small role="status">
              {syncError
                ? 'Refresh failed. Check your connection.'
                : 'Updates every 5 seconds while open'}
            </small>
          </div>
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
                {p.by_name ? ' · Name match' : ''}
                {p.outcome ? ' · ' + p.outcome : ''}
              </small>
            </div>
            <span className={'pill ' + (p.size === 'Try-on' ? 'hold' : p.size ? 'yes' : '')}>
              {p.size || 'Missing'}
            </span>
            <button
              className="link"
              onClick={() => {
                window.open(url(p) + (staging ? '&preview' : ''), '_blank', 'noopener,noreferrer');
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

  const [connection, connect] = useState(route.get('connect') || '');
  const [people, showPeople] = useState(route.has('people') || route.has('connect'));
  function sharingTab(enabled: boolean) {
    if (!invited && !preview)
      history.replaceState(null, '', enabled ? '/profile#people' : '/profile');
    showPeople(enabled);
    connect('');
  }
  const pass = (
    <>
      <div className="zt-tabs tabs">
        <button aria-pressed={!people} onClick={() => sharingTab(false)}>
          My sizes
        </button>
        <button aria-pressed={people} onClick={() => sharingTab(true)}>
          People &amp; sharing
        </button>
      </div>
      {people ? (
        <div className="grid">
          <section className="card main">
            {auth ? (
              <People
                api={api}
                token={connection}
                clear={() => sharingTab(true)}
                items={favorites}
              />
            ) : (
              <>
                <div className="eyebrow">
                  {connection ? 'Private invitation' : 'People & sharing'}
                </div>
                <h2>{connection ? 'Open your invitation' : 'Save a Fit Passport'}</h2>
                <p>
                  {connection
                    ? 'Sign in or create a free account to see who invited you and decide whether to connect. Signing in shares nothing.'
                    : 'Request a Passport or share your favorites with someone you trust. Once approved, you can check their current sizes here whenever you shop.'}
                </p>
                {login}
              </>
            )}
          </section>
          <aside className="card main zt-snapshot">
            {auth ? (
              <SharePanel
                items={favorites.map(({ product, size }) => ({ product, size }))}
                api={api}
              />
            ) : (
              <>
                <h3>What stays private?</h3>
                <p>
                  Only approved people can see your live favorites. Your email, private fit notes
                  and events stay with you.
                </p>
              </>
            )}
          </aside>
        </div>
      ) : (
        <div className="grid zr-pass">
          <section className="card main">
            {!auth ? (
              <>
                <h2>Start with a polo you own.</h2>
                <p>
                  Enter a brand and size. Add the style or cut if you know it. Save a favorite,
                  compare another polo or share your sizes for gifts.
                </p>
                {login}
                <a className="link add" href="/club#guide">
                  See how it works
                </a>
              </>
            ) : (
              <>
                <div className="row zr-polo-title">
                  <h2>My polos</h2>
                  <span>{closet.length + labels.length} saved</span>
                </div>
                {!!favorites.length && (
                  <div className="zr-faves">
                    <h3>My favorites</h3>
                    <QuickSizes items={favorites} />
                  </div>
                )}
                {!closet.length && !labels.length && (
                  <p>
                    Start with the brand and size of a polo you love. Style and cut are optional.
                  </p>
                )}
                {closet.length > 0 && (
                  <details className="zr-extra zr-details">
                    <summary>Manage polos and fit ratings ({closet.length})</summary>
                    {closet.map((x) => (
                      <SavedPolo
                        key={x.product + '|' + x.size}
                        item={x}
                        items={closet}
                        busy={busy}
                        save={changeWardrobe}
                      />
                    ))}
                  </details>
                )}
                <PassportEditor
                  items={closet}
                  labels={labels}
                  busy={busy}
                  save={async (next, notes) => {
                    let saved = false;
                    await act(async () => {
                      await passport(next, consent, notes);
                      saved = true;
                    });
                    return saved;
                  }}
                />
                <details className="zr-extra divide">
                  <summary>
                    Fit preferences (optional){prefs.shape ? ' · ' + prefs.shape : ''}
                  </summary>
                  <PreferenceCard
                    key={JSON.stringify(prefs)}
                    prefs={prefs}
                    busy={busy}
                    save={(next) => act(() => passport(closet, consent, labels, next))}
                  />
                </details>
                <PersonalDetails
                  api={api}
                  remove={async (id) => {
                    const response = await fetch('/api/profiles/items/' + id, {
                      method: 'DELETE',
                      headers: { Authorization: 'Bearer ' + session.getItem(sessionKey) },
                    });
                    if (!response.ok) throw Error('Couldn’t remove this item. Please try again.');
                    await account();
                  }}
                />
                {!!favorites.length && (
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
                {consent && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={detailOptIn}
                      disabled={busy}
                      onChange={(e) => {
                        const enabled = e.target.checked;
                        act(() => passport(closet, true, labels, prefs, enabled));
                      }}
                    />
                    Use my fit preferences and ratings in anonymous comparisons too. My individual
                    notes stay private.
                  </label>
                )}
                <button
                  className="outline full"
                  onClick={() => {
                    sharingTab(true);
                    window.scrollTo(0, 0);
                  }}
                >
                  Request or share a Passport
                </button>
                <p className="divide">Signed in as {email}</p>
                <div className="actions">
                  {administrator && <a href="/dashboard">Admin reports</a>}
                </div>
              </>
            )}
          </section>
          <aside className="card main">
            {invited && (
              <button className="link zr-return" onClick={() => navigate('fit')}>
                ← Return to fitting
              </button>
            )}
            <BookOpen className="big" />
            {auth ? (
              <ComparePanel
                key={JSON.stringify([prefs, closet, labels])}
                items={closet}
                prefs={prefs}
                labels={personalLabels}
                compare={(target, labels) =>
                  api('eventFit', { target, labels, preferences: prefs, context: 'passport' })
                }
              />
            ) : (
              <>
                <h2>What stays private?</h2>
                <p>
                  Your club sees the event size you submit. Your saved shirts, measurements and
                  personal notes stay in your Passport.
                </p>
                <p>You choose who can see your favorites.</p>
              </>
            )}
            {auth && (
              <div className="divide zr-outings">
                {favorites.length > 0 && (
                  <>
                    <h2>Shop my fit</h2>
                    <p>
                      Search Google Shopping for the exact polos you rated as favorites. Only the
                      style and size go into the search.
                    </p>
                    {favorites.map((x) => (
                      <a
                        key={x.product}
                        className="link add"
                        target="_blank"
                        rel="noopener noreferrer"
                        href={
                          'https://www.google.com/search?tbm=shop&q=' +
                          encodeURIComponent(x.product.replace(' · ', ' ') + ' polo size ' + x.size)
                        }
                      >
                        {x.product} · {x.size} ↗
                      </a>
                    ))}
                    <div className="divide" />
                  </>
                )}
                <h2>My events</h2>
                {!outings.length && (
                  <p>After you choose a size, save the outing from your confirmation screen.</p>
                )}
                {outings.map((o) => (
                  <div key={o.token}>
                    <b>{o.title}</b>
                    <small>{o.product}</small>
                    <span>
                      {o.size || 'No size yet'} · {closed(o) ? 'Closed' : 'Due ' + fmt(o.deadline)}
                    </span>
                    <a
                      className="link add"
                      href={'/club#player=' + o.token + (preview ? '&preview' : '')}
                    >
                      Open fitting →
                    </a>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}
    </>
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
        {staging && (
          <div className="zr-strip">
            {preview ? 'Golfer preview' : 'Test site'} · Use fictional details only
          </div>
        )}
        <div className="wrap row">
          <div className="brand">
            <Mark />
            Zero Returns
          </div>
          {!['welcome', 'invalid'].includes(page) && (
            <nav>
              {invited && nav('fit', 'Fitting', <Shirt />)}
              {nav('pass', 'Fit Passport', <BookOpen />)}
              {!invited && nav('shop', 'Events', <Store />)}
            </nav>
          )}
          {auth ? (
            <button
              className="link"
              onClick={() => {
                session.removeItem(sessionKey);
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
            {page === 'welcome' && !locked
              ? 'You’re invited to'
              : page === 'pass'
                ? 'Zero Returns'
                : page === 'shop'
                  ? 'Event management'
                  : event.club}
          </div>
          <h1>{page === 'invalid' ? 'Invitation unavailable' : title}</h1>
          {(page === 'fit' || page === 'welcome') && (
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
        ) : page === 'welcome' ? (
          <section className="card main builder">
            <div className="eyebrow">{event.club}</div>
            {locked ? (
              <>
                <h2>Ordering has closed</h2>
                <p>
                  Contact the organizer about your polo or use your personal link to leave fit
                  feedback.
                </p>
              </>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!fullName.trim()) return;
                  if (auth) beginShared();
                  else Y('register');
                }}
              >
                <h2>Choose your event polo size</h2>
                <p>Your gift is a {event.product.replace(' · ', ' ')} polo.</p>
                <label>
                  Full name
                  <input
                    name="golfer"
                    autoComplete="name"
                    required
                    maxLength={90}
                    placeholder="As it appears on your registration"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </label>
                <p>
                  {auth
                    ? 'Use the polos in your Fit Passport to help choose a size.'
                    : 'Continue as a guest or save your favorite polos in a free Fit Passport for next time.'}
                </p>
                <button className="btn full" disabled={busy || !fullName.trim()}>
                  {auth ? 'Find my fit' : 'Sign up & find my fit'}
                </button>
                {!auth && (
                  <>
                    <button type="button" className="link center" onClick={() => Y('login')}>
                      Already have a Passport? Sign in
                    </button>
                    <button
                      type="button"
                      className="outline full"
                      disabled={busy || !fullName.trim()}
                      onClick={beginShared}
                    >
                      Continue as a guest
                    </button>
                  </>
                )}
                <small>
                  We’ll match your name to the event roster when you submit your size. Your fit
                  notes stay private.
                </small>
              </form>
            )}
          </section>
        ) : (
          <p>Please ask your organizer for a current link.</p>
        )}

        <footer>
          <a className="link" href="/club#guide" target="_blank" rel="noreferrer">
            How it works
          </a>
          <span>
            {shared
              ? 'One link for the whole outing'
              : invited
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
                {locked ? (
                  <p className="notice">
                    Ordering is closed. Reopen the order in Order settings before inviting golfers
                    to choose a size.
                  </p>
                ) : (
                  <>
                    <h3>One link for every golfer</h3>
                    <p>
                      Send this link to everyone. Golfers enter their name and choose a size. No
                      player code is needed.
                    </p>
                    <input
                      aria-label="Shared event link"
                      readOnly
                      value={url()}
                      onFocus={(e) => e.target.select()}
                    />
                    <div className="actions" style={{ marginTop: 14 }}>
                      <button className="btn" onClick={() => copy(url())}>
                        <Link2 />
                        Copy event link
                      </button>
                      <button
                        className="outline"
                        onClick={() =>
                          copy(
                            'You’re invited to ' +
                              event.title +
                              '! Enter your registered name and choose your ' +
                              event.product.replace(' · ', ' ') +
                              ' polo size. Continue as a guest or use a free Fit Passport for sizing help. Please respond by ' +
                              fmt(event.deadline) +
                              ' ET. ' +
                              url(),
                          )
                        }
                      >
                        <Copy />
                        Copy invitation
                      </button>
                    </div>
                    {staging && (
                      <a
                        href={url() + '&preview'}
                        className="link add"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Preview as a golfer ↗
                      </a>
                    )}
                    <small>
                      These buttons copy text. Paste it into your email or registration page to
                      share it.
                    </small>
                  </>
                )}
                <h3 className="divide">Personal links</h3>
                <p>
                  Use Missing only to see who still needs a reminder. Your club sends the reminder.
                  For a private edit, send only that golfer’s row. Never distribute the full file.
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
                  {pending.length + fittings.length} unresolved players and {reviews.length}{' '}
                  responses to review. Check these before ordering.
                </div>
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() => act(() => dashboard(event, 'lock', { locked: !event.locked }))}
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
