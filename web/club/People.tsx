import { useEffect, useState, useRef } from 'react';
import { ArrowRight, Copy, Users, Mail, Share2, RefreshCw } from 'lucide-react';
import type { Item } from '../src/clubModel';
type Api = (op: string, args?: Record<string, unknown>) => Promise<any>;
type Kind = 'request' | 'offer';
type Link = {
  id: string;
  name: string | null;
  alias: string;
  invite: string | null;
  reference: string;
  kind: Kind;
  side: 'owner' | 'viewer';
  approved: string | null;
  expires: string;
};
type Incoming = { kind: Kind; name: string; mine: boolean };
const day = (d: string) =>
  new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
export function QuickSizes({ items }: { items: Item[] }) {
  return (
    <div className="zt-sizes">
      {[...items]
        .sort((x, y) => x.product.localeCompare(y.product))
        .map((i) => {
          const [brand, line] = i.product.split(' · ');
          return (
            <div key={i.product}>
              <div>
                <b>{brand}</b>
                <small>{line}</small>
              </div>
              <strong>{i.size}</strong>
            </div>
          );
        })}
    </div>
  );
}
function Invitation({ row }: { row: Link }) {
  const [note, say] = useState('');
  const link = location.origin + '/profile#connect=' + row.invite;
  const ask = row.kind === 'request';
  const message = ask
    ? 'I’d love to get your size right when I shop for you. Will you share your favorite polos and sizes with me?'
    : 'Here’s an invitation to save my Fit Passport. You’ll be able to check my current sizes whenever you shop for me.';
  const text = message + '\n\n' + link;
  async function send(native: boolean) {
    try {
      if (native) await navigator.share({ title: 'Zero Returns', text: message, url: link });
      else {
        await navigator.clipboard.writeText(text);
        say('Invitation copied. Paste it into a private message.');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') say('Select the link above to copy it.');
    }
  }
  return (
    <div className="zt-send">
      <small>
        Send privately to one person by {day(row.expires)}. Your name appears as {row.alias}.
      </small>
      <input
        readOnly
        aria-label="Private invitation link"
        value={link}
        onFocus={(e) => e.target.select()}
      />
      <div className="actions">
        <button className="btn" onClick={() => send(false)}>
          <Copy />
          Copy invitation
        </button>
        <a
          className="link"
          href={
            'mailto:?subject=' +
            encodeURIComponent(ask ? 'Share your Fit Passport?' : 'Save my Fit Passport') +
            '&body=' +
            encodeURIComponent(text)
          }
        >
          <Mail />
          Email
        </a>
        {typeof navigator.share === 'function' && (
          <button className="link" onClick={() => send(true)}>
            <Share2 />
            Share
          </button>
        )}
      </div>
      <div role="status">{note}</div>
    </div>
  );
}
const explanation =
  'They’ll see all your current and future favorite polos, including brand, style and size, until you stop sharing. Fit notes, email and events stay private.';
export function People({
  api,
  items,
  token,
  clear,
}: {
  api: Api;
  items: Item[];
  token: string;
  clear: () => void;
}) {
  const [rows, setRows] = useState<Link[]>([]),
    [loading, load] = useState(true),
    [busy, setBusy] = useState(false),
    [incoming, setIn] = useState<Incoming | null>(null),
    [mode, modeTo] = useState<Kind | null>(null),
    [name, setName] = useState(''),
    [opened, show] = useState(''),
    [current, setCurrent] = useState<{ name: string; items: Item[] } | null>(null),
    [error, fail] = useState(''),
    [note, say] = useState(''),
    [newest, highlight] = useState('');
  const generation = useRef(0);
  async function refresh(id = opened) {
    const seq = ++generation.current;
    try {
      const { rows: next } = await api('peopleList');
      if (seq !== generation.current) return;
      setRows(next);
      if (id) {
        if (!next.some((r: Link) => r.id === id && r.approved && r.side === 'viewer')) {
          setCurrent(null);
          show('');
          say('This Passport is no longer available.');
          return;
        }
        const card = await api('peopleRead', { id });
        if (seq === generation.current) setCurrent(card);
      }
    } catch {
      if (seq === generation.current) {
        setCurrent(null);
        setRows([]);
        fail('Couldn’t refresh your saved Passports. Please reload.');
      }
    } finally {
      if (seq === generation.current) load(false);
    }
  }
  useEffect(() => {
    let active = true;
    if (token)
      api('peopleCheck', { token })
        .then((i) => {
          if (active) setIn(i);
        })
        .catch((e) => {
          if (active) fail(e.message);
        });
    return () => {
      active = false;
    };
  }, [token]);
  useEffect(() => {
    refresh();
    function update() {
      if (!document.hidden && !busy) refresh();
    }
    const timer = setInterval(update, 15000);
    document.addEventListener('visibilitychange', update);
    return () => {
      generation.current++;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [opened, busy]);
  async function act(op: string, data: Record<string, unknown>, success: string) {
    if (busy) return;
    setBusy(true);
    fail('');
    say('');
    try {
      const result = await api(op, data);
      if (op === 'peopleNew') highlight(result.id);
      if (op === 'peopleAccept') {
        clear();
        setIn(null);
        if (incoming?.kind === 'offer') highlight(result.id);
      }
      if (op === 'peopleRemove' && opened === data.id) {
        setCurrent(null);
        show('');
      }
      modeTo(null);
      setName('');
      say(success);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const saved = rows.filter((r) => r.approved && r.side === 'viewer');
  const granted = rows.filter((r) => r.approved && r.side === 'owner');
  const pending = rows.filter((r) => !r.approved);
  function remove(r: Link, label: string) {
    return (
      <button
        className="link"
        disabled={busy}
        onClick={() => {
          if (confirm(label + ' for ' + (r.name || 'this invitation') + '?'))
            act(
              'peopleRemove',
              { id: r.id },
              r.approved ? 'Ongoing access ended.' : 'Invitation canceled.',
            );
        }}
      >
        {label}
      </button>
    );
  }
  function form(kind: Kind, received: boolean) {
    const grant = received ? kind === 'request' : kind === 'offer';
    const label = received
      ? grant
        ? 'Allow live access'
        : 'Ask to save Passport'
      : grant
        ? 'Create sharing invitation'
        : 'Create request link';
    return (
      <form
        className="zt-compose"
        onSubmit={(e) => {
          e.preventDefault();
          if (received)
            act(
              'peopleAccept',
              { token, kind, name },
              grant
                ? 'Sharing enabled. You can stop sharing below.'
                : 'Waiting for the owner to approve. Your reference is shown below.',
            );
          else act('peopleNew', { kind, name }, 'Invitation ready. Send it privately below.');
        }}
      >
        <h3>
          {received
            ? grant
              ? incoming?.name + ' would like to see your Passport'
              : incoming?.name + ' invited you to save their Passport'
            : grant
              ? 'Share my Passport'
              : 'Request a Passport'}
        </h3>
        {received && (
          <p>Continue only if you recognize the sender. Display names are chosen by each person.</p>
        )}
        {grant ? (
          <>
            <p>{explanation}</p>
            {!!items.length ? (
              <QuickSizes items={items} />
            ) : (
              <small>You have no favorites yet. Future favorites will appear automatically.</small>
            )}
            {!received && <p>You’ll approve the person after they open your invitation.</p>}
          </>
        ) : (
          <p>
            Once they approve, their sizes will stay in Saved Passports. Your own sizes stay
            private.
          </p>
        )}
        <label>
          Your display name
          <input
            required
            maxLength={40}
            placeholder="First name or nickname"
            autoComplete="nickname"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <div className="actions">
          <button className="btn" disabled={busy || !name.trim() || name.includes('@')}>
            {label}
          </button>
          <button
            type="button"
            className="link"
            disabled={busy}
            onClick={() => {
              modeTo(null);
              setName('');
              if (received) {
                setIn(null);
                clear();
              }
            }}
          >
            Cancel
          </button>
        </div>
      </form>
    );
  }
  return (
    <div className="zt-people">
      <div className="row">
        <h2>People &amp; sharing</h2>
        <button
          className="link"
          aria-label="Refresh Passports"
          onClick={() => {
            fail('');
            refresh();
          }}
        >
          <RefreshCw />
        </button>
      </div>
      {token ? (
        incoming && !incoming.mine ? (
          form(incoming.kind, true)
        ) : (
          <div className="notice">
            {incoming?.mine
              ? 'This is your own invitation. Send the link to someone else.'
              : error
                ? 'Invitation unavailable.'
                : 'Checking invitation…'}{' '}
            <button className="link" onClick={clear}>
              Back to sharing
            </button>
          </div>
        )
      ) : mode ? (
        form(mode, false)
      ) : (
        <>
          <p>
            Keep the sizes of people you shop for in one place. When they change a favorite, you’ll
            see the new size here.
          </p>
          <div className="actions">
            <button
              className="btn"
              onClick={() => {
                modeTo('request');
                say('');
                fail('');
              }}
            >
              <Users />
              Request a Passport
            </button>
            <button
              className="outline"
              onClick={() => {
                modeTo('offer');
                say('');
                fail('');
              }}
            >
              <Share2 />
              Share my Passport
            </button>
          </div>
        </>
      )}
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {note && (
        <p className="saved" role="status">
          {note}
        </p>
      )}
      {loading && <p>Loading Passports…</p>}
      {!!pending.length && (
        <>
          <h3>Invitations</h3>
          {pending.map((r) => (
            <div key={r.id} className="zt-entry">
              {r.invite ? (
                <details open={newest === r.id}>
                  <summary>
                    {r.kind === 'offer' ? 'Share invitation' : 'Passport request'} · Expires{' '}
                    {day(r.expires)}
                  </summary>
                  <Invitation row={r} />
                </details>
              ) : r.side === 'owner' ? (
                <>
                  <b>{r.name} wants to save your Passport</b>
                  <p>
                    Confirm reference <strong>{r.reference}</strong> with them directly. Names are
                    self-reported.
                  </p>
                  <small>{explanation}</small>
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={() =>
                      act('peopleApprove', { id: r.id, reference: r.reference }, 'Sharing enabled.')
                    }
                  >
                    Approve access
                  </button>
                </>
              ) : (
                <>
                  <b>Waiting for {r.name} to approve</b>
                  <small>
                    Confirm reference {r.reference} with them by {day(r.expires)}.
                  </small>
                </>
              )}
              {remove(
                r,
                r.invite ? 'Cancel invitation' : r.side === 'owner' ? 'Decline' : 'Withdraw',
              )}
            </div>
          ))}
        </>
      )}
      <h3>Saved Passports</h3>
      {!saved.length && !loading && (
        <p>When someone shares with you, their Passport will appear here.</p>
      )}
      {saved.map((r) => (
        <div key={r.id} className="zt-entry">
          <button
            className="row zt-person"
            aria-expanded={opened === r.id}
            onClick={() => {
              setCurrent(null);
              show(opened === r.id ? '' : r.id);
              say('');
            }}
          >
            <b>{r.name}</b>
            <ArrowRight />
          </button>
          {opened === r.id && (
            <>
              {current ? (
                <>
                  {current.items.length ? (
                    <QuickSizes items={current.items} />
                  ) : (
                    <p>No current favorites.</p>
                  )}
                  <small>Read-only · Updates automatically while open</small>
                </>
              ) : (
                <p>Checking current sizes…</p>
              )}
              {remove(r, 'Remove Passport')}
            </>
          )}
        </div>
      ))}
      <h3>Who can see my favorites</h3>
      {!granted.length && !loading && (
        <p>No ongoing access. You choose who can see your favorites.</p>
      )}
      {granted.map((r) => (
        <div key={r.id} className="row zt-entry">
          <div>
            <b>{r.name}</b>
            <small>Since {day(r.approved!)} · Ongoing</small>
          </div>
          {remove(r, 'Stop sharing')}
        </div>
      ))}
      {!!granted.length && (
        <small>
          Stopping access prevents future views. It can’t recall saved copies or separate gift
          links.
        </small>
      )}
    </div>
  );
}
