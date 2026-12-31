import { useState, useEffect, type ReactNode } from 'react';
import { Copy, Share2, Printer, Gift, Flag, Plane, Shirt, ArrowRight } from 'lucide-react';
import { products, type Item } from '../src/clubModel';

type Card = { name: string; fit: string; style: string; items: Item[] };
type Snapshot = { card: Card; expires_at: string };
type Share = Snapshot & { token: string };
type Api = (op: string, args?: Record<string, unknown>) => Promise<any>;
const date = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const key = (i: Item) => i.product + ' · ' + i.size;

function Sizes({ card }: { card: Card }) {
  return (
    <div className="sizesheet">
      <div className="eyebrow">Worn &amp; loved</div>
      <h2>{card.name ? card.name + '’s Fit Passport' : 'Fit Passport'}</h2>
      {card.items.map((i) => {
        const [brand, line] = i.product.split(' · ');
        return (
          <div className="sizeentry" key={i.product}>
            <div>
              <b>{brand}</b>
              <br />
              {line}
            </div>
            <strong>{i.size}</strong>
          </div>
        );
      })}
      {(card.fit || card.style) && (
        <div className="divide">
          {card.fit && (
            <div>
              Preferred fit · <b>{card.fit}</b>
            </div>
          )}
          {card.style && <div>Style · {card.style}</div>}
        </div>
      )}
    </div>
  );
}

export function SharePanel({ items, api }: { items: Item[]; api: Api }) {
  const [live, setLive] = useState<Share | null>(null),
    [editing, edit] = useState(false),
    [busy, setBusy] = useState(true),
    [status, say] = useState(''),
    [loaded, ready] = useState(false),
    [chosen, choose] = useState<string[]>([]),
    [name, setName] = useState(''),
    [fit, setFit] = useState(''),
    [style, setStyle] = useState('');
  useEffect(() => {
    let mounted = true;
    api('shareGet')
      .then((r) => {
        if (mounted) {
          setLive(r.share);
          ready(true);
        }
      })
      .catch(() => {
        if (mounted) say('Reload to check your sharing settings.');
      })
      .finally(() => {
        if (mounted) setBusy(false);
      });
    return () => {
      mounted = false;
    };
  }, [api]);
  const url = live ? location.origin + '/club#gift=' + live.token : '';
  const card = {
    items: items.filter((i) => chosen.includes(key(i))),
    name: name.trim(),
    fit,
    style: style.trim(),
  };
  function start() {
    choose(live?.card.items.map(key) || []);
    setName(live?.card.name || '');
    setFit(live?.card.fit || '');
    setStyle(live?.card.style || '');
    say('');
    edit(true);
  }
  async function save(revoke = false) {
    setBusy(true);
    say('');
    try {
      const r = revoke
        ? await api('shareRevoke', { token: live?.token })
        : await api('shareCreate', { card, previous: live?.token });
      setLive(r.share);
      edit(false);
      say(revoke ? 'Link revoked.' : 'Your link is ready.');
    } catch (e) {
      say((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function send(native: boolean) {
    try {
      if (native)
        await navigator.share({
          title: 'My Fit Passport',
          text: 'Here are the polos I wear. You pick the design!',
          url,
        });
      else {
        await navigator.clipboard.writeText(url);
        say('Link copied.');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') say('Select and copy the link above.');
    }
  }
  return (
    <div className="divide sharebox">
      <h3>30-day gift link</h3>
      <p>
        Send a fixed selection to someone without an account. Future changes stay private.{' '}
        {items.length === 0 && 'Save a favorite to create a link.'}
      </p>
      {live && !editing && (
        <>
          <div className="saved">
            Read-only link · Expires {date(live.expires_at)}. Your saved changes won’t update this
            copy.
          </div>
          <input
            aria-label="Your gift link"
            readOnly
            value={url}
            onFocus={(e) => e.target.select()}
          />
          <div className="actions">
            <button className="btn" onClick={() => send(false)}>
              <Copy />
              Copy link
            </button>
            {typeof navigator.share === 'function' && (
              <button className="outline" onClick={() => send(true)}>
                <Share2 />
                Share
              </button>
            )}
            <a className="link" href={url} target="_blank" rel="noreferrer">
              View or print
            </a>
          </div>
        </>
      )}
      {!editing && loaded && (
        <div className="actions">
          {!!items.length && (
            <button className="outline" disabled={busy} onClick={start}>
              <Share2 />
              {live ? 'Replace link' : 'Choose favorites'}
            </button>
          )}
          {live && (
            <button
              className="link"
              disabled={busy}
              onClick={() => {
                if (window.confirm('Stop everyone with this link from reopening your Passport?'))
                  save(true);
              }}
            >
              Revoke link
            </button>
          )}
        </div>
      )}
      {editing && (
        <fieldset disabled={busy}>
          <legend>Choose which polos to share</legend>
          {items.map((i) => (
            <label className="check" key={key(i)}>
              <input
                type="checkbox"
                checked={chosen.includes(key(i))}
                onChange={(e) =>
                  choose(
                    e.target.checked ? [...chosen, key(i)] : chosen.filter((k) => k !== key(i)),
                  )
                }
              />
              {key(i)}
            </label>
          ))}
          <label>
            First name or nickname (optional)
            <input maxLength={32} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            Preferred fit (optional)
            <select value={fit} onChange={(e) => setFit(e.target.value)}>
              <option value="">Leave off</option>
              <option>Trim</option>
              <option>Classic</option>
              <option>Relaxed</option>
            </select>
          </label>
          <label>
            Colors and patterns (optional)
            <input
              placeholder="Navy, thin stripes or a small club crest"
              maxLength={100}
              value={style}
              onChange={(e) => setStyle(e.target.value)}
            />
          </label>
          <p>Leave out contact details and measurements.</p>
          {!!card.items.length && (
            <>
              <b>Recipient preview</b>
              <Sizes card={card} />
            </>
          )}
          <p>
            Anyone with the link can view, forward or print these details for 30 days and compare
            other styles. Your email, measurements and events stay private. You can revoke access,
            but printed or saved copies will remain.
          </p>
          {live && <p>Creating a replacement turns off the previous link immediately.</p>}
          <div className="actions">
            <button
              className="btn"
              disabled={!card.items.length || card.name.includes('@') || card.style.includes('@')}
              onClick={() => save()}
            >
              {live ? 'Replace and disable old link' : 'Create read-only link'}
            </button>
            <button
              className="link"
              onClick={() => {
                edit(false);
                say('');
              }}
            >
              Cancel
            </button>
          </div>
        </fieldset>
      )}
      <div role="status">{status}</div>
    </div>
  );
}

function Frame({
  mark,
  headline,
  children,
}: {
  mark: ReactNode;
  headline: string;
  children: ReactNode;
}) {
  return (
    <>
      <header>
        <div className="wrap row publicbar">
          <a className="brand" href="/club#guide">
            {mark} Zero Returns
          </a>
          <a className="link" href="/profile">
            My Passport
          </a>
        </div>
      </header>
      <div className="hero short">
        <div className="wrap">
          <div className="eyebrow">
            <span />
            Golf apparel
          </div>
          <h1>{headline}</h1>
        </div>
      </div>
      <main className="wrap body publicbody">{children}</main>
    </>
  );
}

async function guest(op: string, args: object) {
  const r = await fetch('/api/club', {
    method: 'POST',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ op, ...args }),
  });
  if (!r.ok)
    throw Error(
      r.status === 404 || r.status === 400
        ? 'This link is unavailable. Ask for a new Fit Passport.'
        : 'Please try again later.',
    );
  return r.json();
}

function Compare({ items, fit }: { items: Item[]; fit: string }) {
  const [target, pick] = useState(''),
    [message, show] = useState(''),
    [busy, set] = useState(false);
  const options = products.filter((p) => !items.some((i) => i.product === p));
  if (!options.length) return null;
  async function compare() {
    set(true);
    show('');
    try {
      const r = await guest('match', {
        target,
        items: items.slice(0, 3),
        preferences: fit ? { shape: fit } : {},
      });
      show(
        r.pick
          ? 'Suggested size ' +
              r.pick +
              ' · ' +
              r.best +
              ' of ' +
              r.total +
              ' shoppers with matching favorites chose this size. This is an estimate.'
          : 'No reliable suggestion yet. Choose a listed favorite or check with the shop.',
      );
    } catch {
      show('Comparison unavailable. Please try again later.');
    } finally {
      set(false);
    }
  }
  return (
    <div className="divide">
      <h3>Different polo on the rack?</h3>
      <p>Compare up to three shared favorites with other shoppers’ fits.</p>
      <label>
        Brand and style
        <select
          value={target}
          disabled={busy}
          onChange={(e) => {
            pick(e.target.value);
            show('');
          }}
        >
          <option value="">Choose a polo</option>
          {options.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <button className="btn full" disabled={!target || busy} onClick={compare}>
        Compare fit
      </button>
      <p role="status">{message}</p>
    </div>
  );
}

export function GuestView({ token, mark }: { token: string; mark: ReactNode }) {
  const [view, display] = useState<Snapshot | null>(null),
    [message, show] = useState('Opening Fit Passport…');
  useEffect(() => {
    guest('readGift', { token })
      .then(display)
      .catch((e) => show(e instanceof TypeError ? 'Check your connection and reload.' : e.message));
  }, [token]);
  return (
    <Frame mark={mark} headline="You pick the design.">
      {view ? (
        <div className="grid">
          <section className="card main giftprint">
            <Sizes card={view.card} />
            <p>
              Match the exact label and cut before adding a logo. Sizes can change between
              collections.
            </p>
            <small>Zero Returns · Shared copy · Link expires {date(view.expires_at)}</small>
            <button className="btn full" onClick={() => window.print()}>
              <Printer />
              Print for the pro shop
            </button>
          </section>
          <aside className="card main">
            <Gift className="big" />
            <h2>Shopping for a gift?</h2>
            <p>Start with a listed style and size. Keep the color or club logo a surprise.</p>
            <Compare items={view.card.items} fit={view.card.fit} />
            <a className="link" href="/profile">
              Create my own Fit Passport →
            </a>
          </aside>
        </div>
      ) : (
        <section className="card main" role="status">
          {message}
        </section>
      )}
    </Frame>
  );
}

const scenarios = [
  {
    id: 'events',
    icon: Flag,
    label: 'Club events',
    headline: 'Before the logo goes on.',
    text: 'Ordering 120 embroidered polos? Choose the exact style, share one link with the field and see who still needs a try-on. Lock the order and export totals by size.',
    action: 'Plan a club order',
    href: '/club#shop',
  },
  {
    id: 'gifts',
    icon: Gift,
    label: 'Surprise gifts',
    headline: 'Surprise him with the color.',
    text: 'Ask for a Fit Passport before a birthday or Father’s Day. Open the link without an account, find a favorite brand and cut, then choose the design yourself.',
    action: 'Make my gift list',
    href: '/profile',
  },
  {
    id: 'trips',
    icon: Plane,
    label: 'Golf trips',
    headline: 'Bring home the right size.',
    text: 'Heading to a bucket-list course? Ask your friend to share a Passport. Print it before the trip and show the pro shop the exact polo line and size to look for.',
    action: 'Share my sizes',
    href: '/profile',
  },
  {
    id: 'shopping',
    icon: Shirt,
    label: 'Online shopping',
    headline: 'Medium here. Large there.',
    text: 'Save the brand, line and size of a polo you love. When you shop online, check the label against your favorites. Compare a new style when enough similar shoppers agree.',
    action: 'Save my first polo',
    href: '/profile',
  },
];
export function Guide({ focus, mark }: { focus: string; mark: ReactNode }) {
  const lead = scenarios.find((s) => s.id === focus) || scenarios[0];
  const Icon = lead.icon;
  return (
    <Frame mark={mark} headline={lead.headline}>
      <div className="grid">
        <section className="card main">
          <div className="eyebrow">
            <Icon />
            {lead.label}
          </div>
          <h2>How it works</h2>
          <p>{lead.text}</p>
          <div className="actions">
            <a className="btn" href={lead.href}>
              {lead.action}
              <ArrowRight />
            </a>
          </div>
          <div className="divide">
            <h3>More ways to use Zero Returns</h3>
            {scenarios
              .filter((s) => s !== lead)
              .map((s) => (
                <a key={s.id} className="story" href={'/club#guide=' + s.id}>
                  <s.icon />
                  <span>
                    <b>{s.label}</b>
                    <br />
                    {s.headline}
                  </span>
                  <ArrowRight />
                </a>
              ))}
          </div>
        </section>
        <aside className="card main">
          {lead.id === 'events' ? (
            <>
              <div className="eyebrow">Example order · 120 players</div>
              <h2>Ready for embroidery?</h2>
              {['112 sizes confirmed', '5 try-ons requested', '3 replies pending'].map((x) => (
                <div key={x} className="divide">
                  {x}
                </div>
              ))}
              <p>
                Resolve the last eight before placing the order. The club sees event selections.
                Each golfer decides whether to share a Passport.
              </p>
            </>
          ) : (
            <>
              <div className="eyebrow">Example gift link</div>
              <Sizes
                card={{
                  name: 'Alex',
                  fit: 'Classic',
                  style: 'Blues and subtle stripes',
                  items: [
                    { product: products[0], size: 'M' },
                    { product: products[1], size: 'L' },
                  ],
                }}
              />
              <p>
                These are one fictional golfer’s favorites. A different style gets a suggestion only
                when enough shoppers match.
              </p>
            </>
          )}
          <a href="/profile" className="link">
            Build my Fit Passport →
          </a>
        </aside>
      </div>
    </Frame>
  );
}
