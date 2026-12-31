import { useState } from 'react';
import { describe, type Review } from '../src/fit';

const fields = [
  ['first_name', 'First name', ''],
  ['last_name', 'Last name', ''],
  ['height', 'Height', 'e.g. 5′ 10″'],
  ['weight', 'Weight (lb)', ''],
  ['build_type', 'Build', ''],
  ['chest_measurement', 'Chest (in)', ''],
] as const;
type Profile = Record<(typeof fields)[number][0], string>;
type Earlier = {
  id: number;
  brand: string;
  product_name: string;
  size_label: string;
  fit_rating: string;
  wear_review?: Review;
};
type Props = {
  api: (name: string, data?: Record<string, unknown>) => Promise<any>;
  remove: (id: number) => Promise<void>;
};
export function PersonalDetails({ api, remove }: Props) {
  const [profile, set] = useState<Profile | null>(null),
    [items, list] = useState<Earlier[]>([]),
    [pending, wait] = useState(false),
    [saved, say] = useState(''),
    [error, warn] = useState('');
  async function run(task: () => Promise<void>) {
    if (pending) return;
    wait(true);
    say('');
    warn('');
    try {
      await task();
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Please try again.');
    } finally {
      wait(false);
    }
  }
  function load() {
    if (!profile)
      run(async () => {
        const result = await api('personalDetails');
        if (!result.profile) throw Error('Couldn’t load your profile.');
        list(result.earlier);
        set(result.profile);
      });
  }
  return (
    <details
      className="zr-extra divide zr-personal"
      onToggle={(e) => {
        if (e.currentTarget.open) load();
      }}
    >
      <summary>Earlier wardrobe &amp; personal details</summary>
      {profile && (
        <>
          {!!items.length && (
            <>
              <h3>Earlier wardrobe items</h3>
              <p>
                These are your original entries. Removing one here leaves any separate Fit Passport
                copy in place.
              </p>
              {items.map((r) => (
                <div key={r.id} className="zr-pending">
                  <div>
                    <b>
                      {r.brand} · {r.size_label}
                    </b>
                    <small>
                      {[
                        r.product_name,
                        r.wear_review
                          ? describe(r.wear_review)
                          : r.fit_rating?.replaceAll('_', ' '),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="link"
                    disabled={pending}
                    onClick={() => {
                      if (
                        confirm(
                          'Remove the earlier entry for ' + r.brand + ' ' + r.size_label + '?',
                        )
                      )
                        run(async () => {
                          await remove(r.id);
                          list(items.filter((i) => i.id !== r.id));
                          say('Earlier item removed.');
                        });
                    }}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </>
          )}
          <h3>Personal details</h3>
          <p>
            All fields are optional. Measurements stay out of event rosters and shared Passports.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const details = Object.fromEntries(new FormData(e.currentTarget));
              run(async () => {
                await api('editDetails', { details });
                say('Personal details saved.');
              });
            }}
          >
            <fieldset className="zr-entry" disabled={pending}>
              <div className="zr-personal-grid">
                {fields.map(([name, label, hint]) => (
                  <label key={name}>
                    {label}
                    <input
                      name={name}
                      defaultValue={profile[name] || ''}
                      placeholder={hint}
                      maxLength={name.endsWith('_name') ? 90 : 32}
                    />
                  </label>
                ))}
              </div>
              <button className="outline full">Save details</button>
            </fieldset>
          </form>
        </>
      )}
      {error && (
        <p role="alert">
          {error}{' '}
          {!profile && (
            <button className="link" onClick={load}>
              Retry
            </button>
          )}
        </p>
      )}
      <div role="status">{pending ? 'Working…' : saved}</div>
    </details>
  );
}
