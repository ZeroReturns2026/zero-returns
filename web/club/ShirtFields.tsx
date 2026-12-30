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
  labelFor,
  labelKey,
  near,
  polos,
  products,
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
  omit?: string[];
  history?: Label[];
  references?: Reference[];
  event?: boolean;
};
export function ShirtFields({
  value,
  change,
  omit = [],
  history = [],
  references = [],
  event = false,
}: Props) {
  const [active, focus] = useState<keyof Label | null>(null);
  const { brand, style, cut, size } = value;
  const name = exactBrand(brand);
  const result = identify(value);
  const excluded = !!result && omit.includes(result.product);
  const refs = references.filter((r) => r.brand.toLowerCase() === name.toLowerCase());
  const prior = history.filter((r) => exactBrand(r.brand) === name);
  const brands = suggestBrands(
    brand,
    [...history, ...references].map((r) => r.brand),
  );
  const lines = polos.filter((p, i) => p.brand === name && !omit.includes(products[i]));
  const complete = !!(brand.trim() && size.trim());
  const missingCut = !cut.trim() && lines.some((p) => p.cut && key(p.style) === key(style));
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
            brands,
            (b) => {
              change({ ...value, brand: b });
              focus('style');
            },
            brand,
          )}
      </div>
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
      <div
        role="status"
        className={'zr-feedback' + (complete && !excluded && (result || refMatch) ? ' zr-ok' : '')}
      >
        {excluded
          ? 'Already selected for this fitting. Choose a different polo.'
          : result
            ? 'Match found · ' + result.product + ' · ' + result.size
            : refMatch
              ? 'Match found · ' + refMatch.brand + ' · ' + refMatch.line + ' · ' + tagSize(size)
              : !complete
                ? event
                  ? 'Choose an exact style and tag size to compare.'
                  : 'Only brand and size are required. Leave any unknown details blank.'
                : missingCut && !event
                  ? 'Check the cut on your tag to match this style, or save it for later. It won’t affect recommendations yet.'
                  : event
                    ? 'No exact match. Check the style, cut and size or choose your event size directly.'
                    : 'No exact match yet. This shirt stays in your Passport and won’t affect size recommendations.'}
      </div>
    </div>
  );
}

// In-progress text stays in the form. Comparison requests contain only canonical pairs.
type Draft = Item & { draft?: Label };
export function Favorite({
  item,
  change,
  omit = [],
}: {
  item: Draft;
  change: (v: Draft) => void;
  omit?: string[];
}) {
  return (
    <ShirtFields
      value={item.draft ?? labelFor(item)}
      omit={omit}
      event
      change={(draft) => {
        const matched = identify(draft);
        change({
          ...(matched && !omit.includes(matched.product) ? matched : { product: '', size: '' }),
          draft,
        });
      }}
    />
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
          <h3>Saved for later</h3>
          <p>Only you can see these shirts. Confirm the label to use one for comparisons.</p>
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
                  rate(l.review ?? {});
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
      <fieldset disabled={busy}>
        <ShirtFields value={entry} change={edit} history={labels} />
        {entry.brand.trim() && entry.size.trim() && !duplicate && (
          <>
            <ReviewFields value={review} change={rate} matched={!!match} />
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
                  ? 'Save for later'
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
