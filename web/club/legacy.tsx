import { ReviewFields } from './FitUI';
import { describe, type Review } from '../src/fit';
import { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { ShirtFields } from './ShirtFields';
import { blankLabel, cleanLabel, identify, exactBrand, tagSize } from '../src/shirt';
type Reference = { brand: string; line: string; sizes: string[] };
function Stamp() {
  const [entry, edit] = useState(blankLabel);
  const [refs, setRefs] = useState<Reference[]>([]);
  const [review, rate] = useState<Review>({});
  useEffect(() => {
    const reset = () => {
      edit(blankLabel());
      rate({});
    };
    document.addEventListener('zr-reset', reset);
    const abort = new AbortController();
    fetch('/api/reference-items', { signal: abort.signal })
      .then((r) => r.json())
      .then((data) => {
        const options: Reference[] = [];
        for (const brand of Object.keys(data.brands))
          for (const line of Object.keys(data.brands[brand])) {
            options.push({ brand, line, sizes: data.brands[brand][line].sizes });
          }
        setRefs(options);
      })
      .catch(() => {}); // Manual label entry stays available offline.
    return () => {
      abort.abort();
      document.removeEventListener('zr-reset', reset);
    };
  }, []);
  const add = () => {
    const label = cleanLabel(entry);
    const matched = identify(label);
    const reference = refs.find(
      (r) =>
        !label.cut &&
        r.brand === exactBrand(label.brand) &&
        r.line === label.style &&
        r.sizes.some((s) => tagSize(s) === tagSize(label.size)),
    );
    const [brand, productName] = matched
      ? matched.product.split(' · ')
      : [
          reference?.brand || label.brand,
          [label.style, label.cut].filter(Boolean).join(' · ') || 'Style unknown',
        ];
    document.dispatchEvent(
      new CustomEvent('zr-stamp', {
        detail: {
          brand,
          productName,
          sizeLabel: matched?.size || (reference && tagSize(label.size)) || label.size,
          fitRating: review.overall ?? '',
          review,
          summary: describe(review),
          label,
          pending: !matched && !reference,
        },
      }),
    );
    edit(blankLabel());
    rate({});
  };
  return (
    <>
      <ShirtFields value={entry} change={edit} references={refs} />
      {entry.brand.trim() && entry.size.trim() && (
        <ReviewFields
          value={review}
          change={rate}
          matched={
            !!identify(entry) ||
            refs.some(
              (r) =>
                !entry.cut &&
                r.brand === exactBrand(entry.brand) &&
                r.line === entry.style &&
                r.sizes.some((s) => tagSize(s) === tagSize(entry.size)),
            )
          }
        />
      )}
      <button
        type="button"
        className="stamp-btn"
        disabled={!entry.brand.trim() || !entry.size.trim()}
        onClick={add}
      >
        Stamp My Passport
      </button>
    </>
  );
}
createRoot(document.getElementById('shirtFields')!).render(<Stamp />);
