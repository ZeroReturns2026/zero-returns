import { ReviewFields } from './FitUI';
import { describe, type Review } from '../src/fit';
import { useState } from 'react';
import {
  blankLabel,
  cleanLabel,
  cuts,
  exactBrand,
  identify,
  key,
  labelKey,
  near,
  polos,
  sizeChoices,
  suggestBrands,
  tagSize,
  type Label,
  type Item,
} from '../src/shirt';

type Reference = { brand: string; line: string; sizes: string[] };
type Props = {
  value: Label;
  change: (v: Label) => void;
  history?: Label[];
  references?: Reference[];
  compact?: boolean;
};
export function ShirtFields({
  value,
  change,
  history = [],
  references = [],
  compact = false,
}: Props) {
  const [active, focus] = useState<keyof Label | null>(null);
  const { brand, style, cut, size } = value;
  const name = exactBrand(brand);
  const result = identify(value);
  const refs = references.filter((r) => r.brand.toLowerCase() === name.toLowerCase());
  const prior = history.filter((r) => exactBrand(r.brand) === name);
  const brands = suggestBrands(
    brand,
    [...history, ...references].map((r) => r.brand),
  );
  const lines = polos.filter((p) => p.brand === name);
  const complete = !!(brand.trim() && size.trim());
  const uncertainSize = !sizeChoices.includes(tagSize(size)) && size.trim().length > 0;
  const sizeHint =
    uncertainSize && near(key(size), 'large')
      ? 'Large'
      : uncertainSize && near(key(size), 'medium')
        ? 'Medium'
        : uncertainSize && near(key(size), 'small')
          ? 'Small'
          : '';
  const refMatch =
    !cut.trim() &&
    refs.find(
      (r) =>
        r.line.toLowerCase() === style.trim().toLowerCase() &&
        r.sizes.some((s) => tagSize(s) === tagSize(size)),
    );
  const options = [
    ...lines.map((p) => ({ style: p.style, cut: p.cut })),
    ...refs.map((r) => ({ style: r.line, cut: '' })),
    ...prior.filter((r) => r.style).map(({ style, cut }) => ({ style, cut })),
  ];
  const styleOptions = options.filter(
    (o, i) => options.findIndex((p) => o.style === p.style && o.cut === p.cut) === i,
  );
  const q = key(style);
  const ranked = styleOptions.sort(
    (a, b) =>
      Number(key(b.style).includes(q) || near(q, key(b.style))) -
      Number(key(a.style).includes(q) || near(q, key(a.style))),
  );
  const fields = (
    field: Exclude<keyof Label, 'review'>,
    title: string,
    placeholder: string,
    max: number,
  ) => (
    <label>
      {title}
      <input
        value={value[field]}
        placeholder={placeholder}
        maxLength={max}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        onChange={(e) => change({ ...value, [field]: e.target.value })}
        onFocus={() => focus(field)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') focus(null);
          if (e.key === 'Enter') e.preventDefault();
        }}
      />
    </label>
  );
  const choices = (title: string, options: string[], pick: (s: string) => void, selected = '') =>
    options.length > 0 && (
      <div className="zr-options" role="group" aria-label={title}>
        {options.map((s) => (
          <button type="button" key={s} aria-pressed={s === selected} onClick={() => pick(s)}>
            {s}
          </button>
        ))}
      </div>
    );
  const lineTitles = ranked.map((p) => [p.style, p.cut].filter(Boolean).join(' · '));
  const cutOptions = [
    ...new Set([...lines.map((p) => p.cut), ...prior.map((p) => p.cut), ...cuts].filter(Boolean)),
  ];
  const details = (
    <>
      <div className="zr-field">
        {fields('style', 'Style or collection', 'As printed on the shirt, if known', 90)}
        {(!style || active === 'style' || !result) &&
          choices('Styles and cuts', [...new Set(lineTitles)], (s) => {
            const p = ranked[lineTitles.indexOf(s)];
            change({ ...value, brand: name, style: p.style, cut: p.cut });
            focus('size');
          })}
      </div>
      <div className="zr-field">
        {fields('cut', 'Cut on the tag', 'Leave blank if unknown', 48)}
        {(active === 'cut' || (!cut && style && !result)) &&
          choices(
            'Cut suggestions',
            cutOptions,
            (s) => {
              change({ ...value, cut: s });
              focus('size');
            },
            cut,
          )}
      </div>
    </>
  );
  return (
    <div className="zr-shirt">
      <div className="zr-field">
        {fields('brand', 'Brand', 'Type a name or abbreviation', 90)}
        {brand.trim() && brands.length > 0 && brands[0] !== brand.trim() && (
          <div className="zr-hint">Did you mean {brands[0]}?</div>
        )}
        {(active === 'brand' ||
          (!!brand && name !== brand.trim()) ||
          (!!brand && brands.length > 0 && brands[0] !== name)) &&
          choices(
            'Brand suggestions',
            compact ? brands.slice(0, 6) : brands,
            (b) => {
              change({ ...value, brand: b });
              focus(compact ? 'size' : 'style');
            },
            brand,
          )}
      </div>
      {!compact && details}
      <div className="zr-field">
        {fields('size', 'Size on the tag', 'Type any size or choose below', 24)}
        {sizeHint && (
          <div className="zr-hint">
            Did you mean {sizeHint}? Choose {tagSize(sizeHint)} below to confirm.
          </div>
        )}
        {choices(
          'Tag sizes',
          [
            ...new Set([
              ...sizeChoices,
              ...refs.filter((r) => r.line === style).flatMap((r) => r.sizes.map(tagSize)),
              ...prior.map((p) => p.size),
            ]),
          ],
          (s) => {
            change({ ...value, size: s });
            focus(null);
          },
          tagSize(size),
        )}
      </div>
      {compact && (
        <details className="zr-extra">
          <summary>
            Style and cut (optional)
            {(style || cut) && <span> · {[style, cut].filter(Boolean).join(' · ')}</span>}
          </summary>
          {details}
        </details>
      )}
      {complete && (
        <div role="status" className="zr-feedback zr-ok">
          {result
            ? result.product + ' · ' + result.size
            : refMatch
              ? refMatch.brand + ' · ' + refMatch.line + ' · ' + tagSize(size)
              : compact
                ? [name, style, cut, tagSize(size)].filter(Boolean).join(' · ')
                : 'You can save this polo privately with just the details you know.'}
        </div>
      )}
    </div>
  );
}

export function PassportEditor({
  items,
  labels,
  busy,
  save,
}: {
  items: Item[];
  labels: Label[];
  busy: boolean;
  save: (items: Item[], labels: Label[]) => Promise<boolean>;
}) {
  const [entry, edit] = useState(blankLabel);
  const [review, rate] = useState<Review>({});
  const [index, select] = useState(-1);
  const match = identify(entry);
  const rest = labels.filter((_, i) => i !== index);
  const already = match ? items.find((x) => x.product === match.product) : null;
  const duplicate = match
    ? already?.size === match.size
    : rest.some((l) => labelKey(l) === labelKey(entry));
  const reset = () => {
    edit(blankLabel());
    rate({});
    select(-1);
  };
  const submit = async () => {
    const next =
      match && !duplicate
        ? [...items.filter((x) => x.product !== match.product), { ...match, review }]
        : items;
    if (await save(next, match || duplicate ? rest : [...rest, { ...cleanLabel(entry), review }]))
      reset();
  };
  return (
    <div className="divide zr-editor">
      {labels.length > 0 && (
        <>
          <h3>Private polos</h3>
          <p>
            Only you can see these polos. Favorites help you choose a size. Add the full label to
            include them in shared comparisons.
          </p>
          {labels.map((l, i) => (
            <div className="zr-pending" key={i}>
              <span>
                {[l.brand, l.style, l.cut, l.size].filter(Boolean).join(' · ')}
                {l.review && (
                  <small className="zr-explain" style={{ display: 'block' }}>
                    {describe(l.review)}
                  </small>
                )}
              </span>
              <button
                type="button"
                className="link"
                disabled={busy || index >= 0}
                onClick={() => {
                  edit(l);
                  rate(l.review ?? { again: 'Yes' });
                  select(i);
                }}
              >
                Edit
              </button>
              <button
                type="button"
                className="link"
                disabled={busy || index >= 0}
                aria-label={'Remove ' + l.brand + ' ' + l.size}
                onClick={() =>
                  save(
                    items,
                    labels.filter((_, j) => i !== j),
                  )
                }
              >
                Remove
              </button>
            </div>
          ))}
        </>
      )}
      <h3>{index >= 0 ? 'Check the label' : 'Add a polo'}</h3>
      <fieldset className="zr-entry" disabled={busy}>
        <ShirtFields compact value={entry} change={edit} history={labels} />
        {entry.brand.trim() && entry.size.trim() && !duplicate && (
          <>
            <div className="zr-fast-rating">
              <button
                className="outline"
                type="button"
                aria-pressed={review.again === 'Yes'}
                onClick={() => {
                  const next = { ...review };
                  if (next.again === 'Yes') delete next.again;
                  else next.again = 'Yes';
                  rate(next);
                }}
              >
                I’d wear this size again
              </button>
              <details className="zr-extra">
                <summary>Fit notes (optional)</summary>
                <ReviewFields value={review} change={rate} matched={!!match} />
              </details>
            </div>
            {already && <p>Replacing this size also replaces its fit notes.</p>}
          </>
        )}
        {duplicate && (
          <p>
            {index >= 0
              ? 'This entry is already saved. Merging keeps its existing rating.'
              : 'This shirt is already saved. You can edit its rating above.'}
          </p>
        )}
        <button
          type="button"
          className="btn full"
          disabled={
            !entry.brand.trim() ||
            !entry.size.trim() ||
            (!!duplicate && index < 0) ||
            (!match && index < 0 && labels.length >= 100)
          }
          onClick={submit}
        >
          {duplicate
            ? index >= 0
              ? 'Merge with saved shirt'
              : 'Already saved'
            : match
              ? already
                ? 'Update size from ' + already.size + ' to ' + match.size
                : 'Save polo'
              : index >= 0
                ? 'Save changes'
                : entry.brand.trim() && entry.size.trim()
                  ? 'Save privately'
                  : 'Save polo'}
        </button>
        {!match && labels.length >= 100 && index < 0 && (
          <p>Review or remove a saved label before adding another.</p>
        )}
        {index >= 0 && (
          <button type="button" className="link add" onClick={reset}>
            Cancel
          </button>
        )}
      </fieldset>
    </div>
  );
}
