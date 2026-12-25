import { useEffect, useId, useRef, useState } from 'react';
import type { PlanError } from '../../../server/protocol.ts';
import { AiTrouble } from '../help/AiTrouble.tsx';
import { useAi } from '../keys/ready.ts';
import { letGo, MOST_PHOTOS, partsIn, preparedFrom, whyNot } from '../help/ask.ts';
import { PhotoButtons } from '../help/PhotoButtons.tsx';
import { ImageError } from '../read/image.ts';
import type { PreparedImage } from '../read/image.ts';
import { added, asSeen, COMMON, has, typed, withCount, without } from './parts.ts';
import type { Seen } from './parts.ts';
import './have.css';

interface Props {
  value: string[];
  onChange: (next: string[]) => void;
}

// The names of the parts the site knows, found by a few letters. They come with the catalog, so only once
// someone types.
async function named(text: string): Promise<string[]> {
  const [{ library }, { find, libraryFindable }] = await Promise.all([import('../parts/list.ts'), import('../parts/find.ts')]);
  return [...new Set(find(library, text, libraryFindable).slice(0, 5).map((i) => i.name))];
}

// What someone has: tap the usual parts, type any other, or take photos and confirm what the AI saw in
// them. Only the photos need AI.
export function HavePicker({ value, onChange }: Props) {
  const [text, setText] = useState('');
  const [found, setFound] = useState<string[]>([]);
  const [photos, setPhotos] = useState<PreparedImage[]>([]);
  const [looking, setLooking] = useState(false);
  const [seen, setSeen] = useState<Seen[]>([]);
  const [unclear, setUnclear] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [trouble, setTrouble] = useState<PlanError>();
  const ai = useAi();
  const abort = useRef<AbortController | null>(null);
  const shown = useRef(photos);
  shown.current = photos;
  const id = useId();

  useEffect(
    () => () => {
      abort.current?.abort();
      letGo(shown.current);
    },
    [],
  );
  useEffect(() => {
    let gone = false;
    if (text.trim().length < 2) setFound([]);
    else named(text).then((names) => !gone && setFound(names), () => {});
    return () => {
      gone = true;
    };
  }, [text]);

  const add = (more: string[]) => {
    onChange(added(value, more));
    setText('');
  };
  const forget = () => {
    abort.current?.abort();
    letGo(photos);
    setPhotos([]);
    setSeen([]);
    setUnclear([]);
    setLooking(false);
  };
  const look = async (all: PreparedImage[]) => {
    const ctrl = new AbortController();
    abort.current = ctrl;
    setError('');
    setTrouble(undefined);
    setLooking(true);
    try {
      const said = await partsIn(all, ctrl.signal);
      if (ctrl.signal.aborted) return;
      setSeen(asSeen(said.parts));
      setUnclear(said.unclear);
      if (!said.parts.length) setError('No parts could be made out. Try again closer, in good light, with the parts spread out on plain paper.');
    } catch (e) {
      if (ctrl.signal.aborted) return;
      setTrouble(whyNot(e));
    }
    setLooking(false);
  };
  const open = async (files: File[]) => {
    setError('');
    // New photos are a new look. What was seen before is in the list, or was not wanted.
    forget();
    try {
      const next = await preparedFrom(files, MOST_PHOTOS);
      setPhotos(next);
      await look(next);
      if (files.length > MOST_PHOTOS) setError(`Only the first ${MOST_PHOTOS} photos were used. Add the others after these.`);
    } catch (e) {
      setError(e instanceof ImageError ? e.message : "That image couldn't be opened. Try a JPG or PNG.");
    }
  };
  const change = (i: number, more: Partial<Seen>) => setSeen(seen.map((s, k) => (k === i ? { ...s, ...more } : s)));
  const taken = seen.filter((s) => s.take);
  const confirm = () => {
    onChange(added(value, taken.map((s) => withCount(s.name, s.count))));
    forget();
  };

  return (
    <div className="have-picker">
      <PhotoButtons take="Take a photo" choose="Upload photos" disabled={looking} onFiles={open} instead={ai.ready === 'none' ? () => setTrouble('off') : undefined} />
      <p className="have-hint">Several parts in one photo is fine. Spread them out on plain paper.{ai.to && ` Photos go to ${ai.to}, and we don't keep them.`}</p>
      {trouble && <AiTrouble why={trouble} onChange={() => setTrouble(undefined)} />}

      {photos.length > 0 && (
        <div className="have-look" data-looking={looking || undefined}>
          <div className="have-photos">
            {photos.map((p, i) => (
              <img key={p.url} src={p.url} alt={`Your parts, photo ${i + 1}`} />
            ))}
          </div>
          {looking && (
            <div className="have-now-looking">
              <p role="status">Looking for parts in your {photos.length > 1 ? 'photos' : 'photo'}</p>
              <button type="button" className="btn small" onClick={forget}>
                Cancel
              </button>
            </div>
          )}
          {!looking && seen.length === 0 && (
            <div className="have-end">
              <button type="button" className="btn small" onClick={() => look(photos)}>
                Try again
              </button>
              <button type="button" className="btn small" onClick={forget}>
                Remove {photos.length > 1 ? 'photos' : 'photo'}
              </button>
            </div>
          )}
          {seen.length > 0 && (
            <>
              <h3>Is this right?</h3>
              <ul className="have-seen">
                {seen.map((s, i) => (
                  <li key={i} data-unsure={!s.sure || undefined}>
                    <input id={`${id}-${i}`} type="checkbox" checked={s.take} onChange={(e) => change(i, { take: e.target.checked })} />
                    <div>
                      <label htmlFor={`${id}-${i}`}>{s.name}</label>
                      {!s.sure && <small>{s.note ?? 'Not sure about this one.'}</small>}
                      {s.or.length > 0 && (
                        <div className="have-or" role="group" aria-label={`Or is ${s.name} one of these?`}>
                          {s.or.map((o) => (
                            <button key={o} type="button" onClick={() => change(i, { name: o, or: [s.name, ...s.or.filter((x) => x !== o)], take: true })}>
                              {o}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="have-count" role="group" aria-label={`How many: ${s.name}`}>
                      <button type="button" aria-label="One less" disabled={s.count < 2} onClick={() => change(i, { count: s.count - 1 })}>
                        −
                      </button>
                      <span>{s.count}</span>
                      <button type="button" aria-label="One more" onClick={() => change(i, { count: s.count + 1 })}>
                        +
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              {unclear.length > 0 && <p className="have-hint">Couldn't make out: {unclear.join('; ')}. Take a closer photo, or type it below.</p>}
              <div className="have-end">
                <button type="button" className="btn next" disabled={!taken.length} onClick={confirm}>
                  Add {taken.length} {taken.length === 1 ? 'part' : 'parts'}
                </button>
                <button type="button" className="btn" onClick={forget}>
                  Cancel
                </button>
              </div>
            </>
          )}
        </div>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}

      <form
        className="have-type"
        onSubmit={(e) => {
          e.preventDefault();
          add(typed(text));
        }}
      >
        <input value={text} maxLength={400} placeholder="Or type a part, such as BC547" aria-label="Add a part" autoComplete="off" enterKeyHint="done" onChange={(e) => setText(e.target.value)} />
        <button className="btn" disabled={!text.trim()}>
          Add
        </button>
      </form>
      {found.length > 0 && (
        <div className="have-common" role="group" aria-label="Parts by that name">
          {found.map((name) => (
            <button key={name} type="button" onClick={() => add([name])}>
              + {name}
            </button>
          ))}
        </div>
      )}
      {!text && (
        <div className="have-common" role="group" aria-label="Common parts">
          {COMMON.filter((name) => !has(value, name)).map((name) => (
            <button key={name} type="button" onClick={() => add([name])}>
              + {name}
            </button>
          ))}
        </div>
      )}

      {value.length > 0 && (
        <div className="have-mine">
          <h3>You have</h3>
          <ul aria-label="Your parts">
            {value.map((name) => (
              <li key={name}>
                {name}
                <button type="button" aria-label={`Remove ${name}`} onClick={() => onChange(without(value, name))}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
