import { useState } from 'react';
import {
  areaName,
  areas,
  answers,
  shapes,
  ratings,
  ratingText,
  describe,
  fitTip,
  favorite,
  orderFavorites,
  matchText,
  remember,
  hasReview,
  type Match,
  type Review,
  type Preferences,
} from '../src/fit';
import { products, type Item } from '../src/shirt';

type Opt = { value: string; label: string };
function Choices({
  title,
  options,
  value,
  pick,
  stack = false,
}: {
  title: string;
  options: (string | Opt)[];
  value?: string;
  pick: (s: string | undefined) => void;
  stack?: boolean;
}) {
  return (
    <div className="zr-question">
      <span>{title}</span>
      <div role="group" aria-label={title} className={'zr-answers' + (stack ? ' stacked' : '')}>
        {options.map((o) => {
          const id = typeof o === 'string' ? o : o.value;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={id === value}
              onClick={() => pick(id === value ? undefined : id)}
            >
              {typeof o === 'string' ? o : o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
export function ReviewFields({
  value,
  change,
  matched = true,
}: {
  value: Review;
  change: (v: Review) => void;
  matched?: boolean;
}) {
  const choose = (name: keyof Review) => (option?: string) => {
    const next = { ...value };
    if (option) Object.assign(next, { [name]: option });
    else delete next[name];
    change(next);
  };
  const count = areas.filter((a) => value[a]).length;
  return (
    <div className="zr-fit">
      <Choices
        title="How does this size fit?"
        options={ratings.map((v) => ({ value: v, label: ratingText[v] }))}
        value={value.overall}
        pick={choose('overall')}
        stack
      />
      <Choices
        title="Would you choose this exact size again?"
        options={['Yes', 'No', 'Unsure']}
        value={value.again}
        pick={choose('again')}
      />
      <details className="zr-detail">
        <summary>Rate specific areas {count ? '(' + count + ' of 5)' : '· optional'}</summary>
        {areas.map((a) => (
          <Choices
            key={a}
            title={areaName[a]}
            value={value[a]}
            options={answers(a).map((label, i) => ({ label, value: ['less', 'right', 'more'][i] }))}
            pick={choose(a)}
          />
        ))}
      </details>
      <div role="status" className="zr-explain">
        {matched
          ? fitTip(value)
          : 'We’ll keep these notes with the label until you confirm a match.'}
      </div>
    </div>
  );
}
export function PreferenceFields({
  prefs,
  change,
}: {
  prefs: Preferences;
  change: (v: Preferences) => void;
}) {
  return (
    <div className="zr-fit">
      <Choices
        title="How do you like your polos to fit?"
        options={[...shapes]}
        value={prefs.shape}
        pick={(shape) => change({ ...prefs, shape: shape as Preferences['shape'] })}
      />
      <label className="zr-priority">
        Where does fit matter most?
        <select
          value={prefs.area || ''}
          onChange={(e) =>
            change({ ...prefs, area: (e.target.value || undefined) as Preferences['area'] })
          }
        >
          <option value="">No particular area</option>
          {areas.map((a) => (
            <option value={a} key={a}>
              {areaName[a]}
            </option>
          ))}
        </select>
      </label>
      <div className="zr-explain">
        Optional.{' '}
        {prefs.shape || prefs.area
          ? 'We’ll narrow comparisons to golfers with your fit preferences. Tap a selection again to clear it.'
          : 'Leave these blank to compare with all golfers who like the same polos.'}
      </div>
    </div>
  );
}
export function PreferenceCard({
  prefs,
  busy,
  save,
}: {
  prefs: Preferences;
  busy: boolean;
  save: (v: Preferences) => void;
}) {
  const [draft, edit] = useState(prefs);
  const dirty = prefs.area !== draft.area || prefs.shape !== draft.shape;
  return (
    <fieldset className="zr-pref" disabled={busy}>
      <h3>My preferred fit</h3>
      <PreferenceFields prefs={draft} change={edit} />
      {dirty && (
        <div className="zr-controls">
          <button type="button" className="btn" onClick={() => save(draft)}>
            Save preferences
          </button>
          <button type="button" className="link" onClick={() => edit(prefs)}>
            Cancel
          </button>
        </div>
      )}
    </fieldset>
  );
}
type Update = (items: Item[]) => Promise<boolean>;
export function SavedPolo({
  item,
  items,
  busy,
  save,
}: {
  item: Item;
  items: Item[];
  busy: boolean;
  save: Update;
}) {
  const [editing, toggle] = useState(false),
    [review, rate] = useState<Review>(item.review ?? {});
  return (
    <div className="zr-saved">
      <div className="zr-mini">
        {favorite(item) ? 'Favorite' : hasReview(item.review) ? 'Fit notes' : 'Awaiting rating'}
      </div>
      <b>
        {item.product} · {item.size}
      </b>
      <div className="zr-explain">{describe(item.review)}</div>
      {!editing && item.review && !favorite(item) && hasReview(item.review) && (
        <div className="zr-explain">{fitTip(item.review)}</div>
      )}
      {editing ? (
        <fieldset disabled={busy} className="zr-reset">
          <ReviewFields value={review} change={rate} />
          <div className="zr-controls">
            <button
              type="button"
              className="btn"
              onClick={async () => {
                if (await save(remember(items, [{ ...item, review }]))) toggle(false);
              }}
            >
              Save rating
            </button>
            <button type="button" className="link" onClick={() => toggle(false)}>
              Cancel
            </button>
          </div>
        </fieldset>
      ) : (
        <div className="zr-controls">
          <button
            type="button"
            disabled={busy}
            className="link"
            onClick={() => {
              rate(item.review ?? {});
              toggle(true);
            }}
          >
            {hasReview(item.review) ? 'Edit rating' : 'Rate fit'}
          </button>
          <button
            type="button"
            disabled={busy}
            className="link"
            aria-label={'Remove ' + item.product}
            onClick={() => save(items.filter((i) => i.product !== item.product))}
          >
            Remove
          </button>
        </div>
      )}
    </div>
  );
}
export function AfterWear({
  item,
  items,
  outcome,
  busy,
  save,
}: {
  item: Item;
  items: Item[];
  outcome: string | null;
  busy: boolean;
  save: Update;
}) {
  const prev = items.find((i) => i.product === item.product);
  const current = prev?.size === item.size ? prev.review : undefined;
  const [review, rate] = useState<Review>(
    current ?? (outcome === 'Just right' ? { overall: 'perfect' } : {}),
  );
  const [done, finish] = useState(false);
  return (
    <fieldset className="zr-reset zr-saved" disabled={busy}>
      <h3>Remember how it felt</h3>
      <p>
        {item.product} · {item.size}
      </p>
      <p>These notes go to your Passport. The organizer only sees the event feedback above.</p>
      <ReviewFields
        value={review}
        change={(v) => {
          rate(v);
          finish(false);
        }}
      />
      {prev && prev.size !== item.size && (
        <p>This will replace your saved {prev.size} for this polo.</p>
      )}
      <button
        className="btn full"
        type="button"
        disabled={!hasReview(review) || done}
        onClick={async () => {
          if (await save(remember(items, [{ ...item, review }]))) finish(true);
        }}
      >
        {done ? 'Saved to Passport' : 'Save fit to Passport'}
      </button>
    </fieldset>
  );
}
export function ComparePanel({
  items,
  prefs,
  compare,
  demo = false,
}: {
  items: Item[];
  prefs: Preferences;
  compare: (target: string, refs: Item[]) => Promise<Match>;
  demo?: boolean;
}) {
  const [target, setTarget] = useState(''),
    [result, show] = useState<Match | null>(null),
    [busy, set] = useState(false),
    [message, alert] = useState('');
  const refs = orderFavorites(items, prefs)
    .filter((i) => i.product !== target)
    .slice(0, 3);
  const own = items.find((i) => i.product === target);
  return (
    <div className="zr-compare">
      <h2>Find my size</h2>
      <p>
        {refs.length
          ? 'Compare up to three of your favorite polos.'
          : 'Rate a polo you love to compare it with other styles.'}
      </p>
      <label className="zr-priority">
        Shopping for
        <select
          value={target}
          disabled={busy}
          onChange={(e) => {
            show(null);
            alert('');
            setTarget(e.target.value);
          }}
        >
          <option value="">Choose a polo</option>
          {products.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      {own ? (
        <div className="zr-advice">
          <b>Your size {own.size}</b>
          <div>{describe(own.review)}</div>
          {!favorite(own) && own.review && <div>{fitTip(own.review)}</div>}
        </div>
      ) : (
        <button
          type="button"
          className="btn full"
          disabled={!target || busy || !refs.length}
          onClick={async () => {
            set(true);
            alert('');
            show(null);
            try {
              show(
                await compare(
                  target,
                  refs.map(({ product, size }) => ({ product, size })),
                ),
              );
            } catch {
              alert('Couldn’t check this polo. Please try again.');
            } finally {
              set(false);
            }
          }}
        >
          {busy ? 'Comparing…' : 'Compare fit'}
        </button>
      )}
      <div role="status">
        {result && (
          <div className="zr-advice">
            <b>{result.pick ? 'Suggested size · ' + result.pick : 'No clear match yet'}</b>
            <div>{matchText(result, prefs, demo)}</div>
            {demo && <small>Illustrative comparison using simulated data.</small>}
          </div>
        )}
        {message}
      </div>
    </div>
  );
}
