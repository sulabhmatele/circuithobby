import { useEffect, useMemo, useRef, useState } from 'react';
import type { Circuit } from '../../../core/src/circuit.ts';
import { expectedText, measurePoints, partTests, verdictOn } from '../../../core/src/measure.ts';
import type { MeasurePoint, State } from '../../../core/src/measure.ts';
import { testPrograms } from '../../../core/src/test-programs.ts';
import type { FaultAnswer, PlanError } from '../../../server/protocol.ts';
import { catalog } from '../data.ts';
import { copyText } from '../read/clipboard.ts';
import { ImageError } from '../read/image.ts';
import type { PreparedImage } from '../read/image.ts';
import { useAi } from '../keys/ready.ts';
import { AiTrouble } from './AiTrouble.tsx';
import { faultOf, letGo, MOST_PHOTOS, preparedFrom, whyNot } from './ask.ts';
import { PhotoButtons } from './PhotoButtons.tsx';
import './help.css';

interface Props {
  circuit: Circuit;
  program?: { language: string; code: string };
}

const HOT = 'A part gets hot or smells';
const SIGNS = ['Nothing happens at all', 'One part does nothing', 'It works only sometimes', HOT];
const WITH_PROGRAM = 'The program shows an error';

// After the build, when it doesn't do what it should. The measuring, the tests of single parts and
// the small programs are worked out from the circuit and need no AI. What was measured goes along
// when the AI is asked.
export function NotWorking({ circuit, program }: Props) {
  const points = useMemo(() => measurePoints(circuit, catalog), [circuit]);
  const tests = useMemo(() => partTests(circuit, catalog), [circuit]);
  const programs = useMemo(() => testPrograms(circuit, catalog), [circuit]);
  const [read, setRead] = useState<Record<string, string>>({});
  const [tested, setTested] = useState<Record<string, 'good' | 'bad'>>({});
  const tried = [
    ...points.flatMap((p) => p.states.flatMap((s) => (numberIn(read[keyOf(p, s)]) === undefined ? [] : [`${p.at.join(' + ')}${s.when ? ` with ${s.when}` : ''}: ${numberIn(read[keyOf(p, s)])} V, should be ${expectedText(s)}`]))),
    ...tests.filter((t) => tested[t.refs[0]]).map((t) => `${t.what} ${t.refs.join(', ')}: ${tested[t.refs[0]] === 'good' ? 'tested, good' : 'tested, not as it should be'}`),
  ];
  return (
    <section className="not-working" aria-label="Find out why it doesn't work">
      <p className="nw-safe">Hot, smoking or smelling? Take the power off first, and don't touch it.</p>
      <Ask key={circuit.title} circuit={circuit} program={program} tried={tried} signs={programs.length ? [...SIGNS, WITH_PROGRAM] : SIGNS} />
      {points.length > 0 && (
        <details>
          <summary>Measure the voltages</summary>
          <p>Set the meter to DC volts, 20 V. Black probe on ground, red probe on the place below. Type what you read.</p>
          <ol className="nw-points">
            {points.map((p) => (
              <li key={p.net}>
                <strong>{p.at.slice(0, 3).join(' or ')}</strong>
                {p.supply && <small>Start here: this is where the power comes in.</small>}
                {p.states.map((s) => (
                  <Measured key={s.when ?? ''} point={p} state={s} text={read[keyOf(p, s)] ?? ''} onText={(t) => setRead({ ...read, [keyOf(p, s)]: t })} />
                ))}
              </li>
            ))}
          </ol>
          <p className="nw-small">Worked out for typical parts, so a little more or less is fine.</p>
        </details>
      )}
      {tests.length > 0 && (
        <details>
          <summary>Test the parts one by one</summary>
          <p>Take the power off first.</p>
          <ul className="nw-tests">
            {tests.map((t) => (
              <li key={t.refs[0]}>
                <strong>
                  {t.what} <span>{t.refs.join(', ')}</span>
                </strong>
                <p>{t.how}</p>
                <p>
                  <b>Good:</b> {t.good}
                </p>
                <div className="nw-pick" role="group" aria-label={`${t.what} ${t.refs.join(', ')}`}>
                  {(['good', 'bad'] as const).map((v) => (
                    <button key={v} type="button" aria-pressed={tested[t.refs[0]] === v} onClick={() => setTested({ ...tested, [t.refs[0]]: v })}>
                      {v === 'good' ? 'It is good' : 'It is not'}
                    </button>
                  ))}
                </div>
                {tested[t.refs[0]] === 'bad' && <p role="status">Swap it for another one, the same way round, and try again.</p>}
              </li>
            ))}
          </ul>
        </details>
      )}
      {programs.length > 0 && (
        <details>
          <summary>Run a small test program</summary>
          <p>Each tests one thing. Start with the first: it tells the board and the wiring apart. Stop your own program before you run one.</p>
          {programs.map((t) => (
            <details key={`${t.ref} ${t.id}`} className="nw-program">
              <summary>
                {t.title}
                {t.id === 'camera' || t.id === 'i2c' ? <small>Only if you use one</small> : null}
              </summary>
              <Code language={t.language} code={t.code} />
              <p>
                <b>All is well when:</b> {t.see}
              </p>
              <ul>
                {t.wrong.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
              {t.links?.map((l) => (
                <p key={l.url}>
                  <a href={l.url} target="_blank" rel="noreferrer">
                    {l.title}
                  </a>
                </p>
              ))}
            </details>
          ))}
        </details>
      )}
    </section>
  );
}

const keyOf = (p: MeasurePoint, s: State) => `${p.net} ${s.when ?? ''}`;
// "4,8" is a number too where people write it so.
function numberIn(text: string | undefined): number | undefined {
  const t = text?.trim().replace(',', '.').replace(/\s*v$/i, '');
  return t && Number.isFinite(Number(t)) ? Number(t) : undefined;
}

function Measured({ point, state, text, onText }: { point: MeasurePoint; state: State; text: string; onText: (text: string) => void }) {
  const volts = numberIn(text);
  const said = volts === undefined ? undefined : verdictOn(point, state, volts);
  return (
    <div className="nw-read">
      <label>
        <span>
          {state.when ? `${state.when}: ` : ''}
          <b>about {expectedText(state)}</b>
        </span>
        <span className="nw-volts">
          <input value={text} inputMode="text" maxLength={8} placeholder="?" aria-label={`Volts you read at ${point.at.join(' or ')}${state.when ? `, ${state.when}` : ''}`} onChange={(e) => onText(e.target.value)} />V
        </span>
      </label>
      {said && (
        <p role="status" data-verdict={said.verdict === 'right' ? 'right' : 'wrong'}>
          {said.say}
        </p>
      )}
    </div>
  );
}

function Code({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState('');
  return (
    <div className="nw-code">
      <div>
        <span>{language}</span>
        <button type="button" className="btn small" onClick={async () => setCopied((await copyText(code)) ? 'Copied' : "Couldn't copy")}>
          {copied || 'Copy'}
        </button>
      </div>
      <pre tabIndex={0}>{code}</pre>
    </div>
  );
}

interface Round {
  wrong: string;
  answer: FaultAnswer;
}
// What was answered, as it goes along with the next question.
const inShort = (a: FaultAnswer) => [a.summary, ...a.causes.map((c) => `${c.title}. Check: ${c.check}`), a.ask ?? ''].filter(Boolean).join('\n');

function Ask({ circuit, program, tried, signs }: { circuit: Circuit; program?: Props['program']; tried: string[]; signs: string[] }) {
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<PreparedImage[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const [trouble, setTrouble] = useState<PlanError>();
  const ai = useAi();
  const abort = useRef<AbortController | null>(null);
  const shown = useRef(photos);
  shown.current = photos;
  useEffect(
    () => () => {
      abort.current?.abort();
      letGo(shown.current);
    },
    [],
  );
  const open = async (files: File[]) => {
    setError('');
    try {
      const more = await preparedFrom(files, MOST_PHOTOS - photos.length);
      setPhotos((old) => [...old, ...more]);
    } catch (e) {
      setError(e instanceof ImageError ? e.message : "That image couldn't be opened. Try a JPG or PNG.");
    }
  };
  const start = async () => {
    if (ai.ready === 'none') return setTrouble('off');
    const ctrl = new AbortController();
    abort.current = ctrl;
    const wrong = text.trim();
    setAsking(true);
    setError('');
    setTrouble(undefined);
    try {
      const answer = await faultOf({ circuit, wrong, program, tried, before: rounds.map((r) => ({ wrong: r.wrong, answer: inShort(r.answer) })) }, photos, ctrl.signal);
      if (ctrl.signal.aborted) return;
      setRounds([...rounds, { wrong, answer }]);
      setText('');
      letGo(photos);
      setPhotos([]);
    } catch (e) {
      if (ctrl.signal.aborted) return;
      setTrouble(whyNot(e));
    }
    setAsking(false);
  };
  const cancel = () => {
    abort.current?.abort();
    setAsking(false);
  };
  const last = rounds.at(-1);
  return (
    <div className="nw-ask">
      {rounds.map((r, i) => (
        <div key={i} className="nw-round">
          <p className="nw-said">{r.wrong}</p>
          <Answer answer={r.answer} />
        </div>
      ))}
      <label>
        <span>{last ? (last.answer.ask ?? 'Still not working? Say what you found.') : 'What does it do, or not do?'}</span>
        <textarea rows={3} maxLength={2000} value={text} placeholder={last ? 'I checked it, and' : 'The LED stays dark when I press the button'} disabled={asking} onChange={(e) => setText(e.target.value)} />
      </label>
      {!last && !text && (
        <div className="nw-signs" role="group" aria-label="What it does">
          {signs.map((s) => (
            <button key={s} type="button" onClick={() => setText(s === WITH_PROGRAM ? 'The program shows this error: ' : `${s}. `)}>
              {s}
            </button>
          ))}
        </div>
      )}
      {text.startsWith(HOT) && (
        <p className="nw-safe" role="alert">
          Take the power off now. Then look for a part that is the wrong way round, and for two bare legs or wires that touch.
        </p>
      )}
      {photos.length > 0 && (
        <div className="nw-photos">
          {photos.map((p, i) => (
            <div key={p.url}>
              <img src={p.url} alt={`Your build, photo ${i + 1}`} />
              <button
                type="button"
                aria-label={`Remove photo ${i + 1}`}
                onClick={() => {
                  letGo([p]);
                  setPhotos(photos.filter((x) => x !== p));
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
      {photos.length < MOST_PHOTOS && !asking && <PhotoButtons take="Photo of my build" choose="Upload" onFiles={open} />}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      {trouble && <AiTrouble why={trouble} onChange={() => setTrouble(undefined)} />}
      {asking ? (
        <div className="nw-wait">
          <p role="status">Going through your circuit. This can take a minute.</p>
          <button type="button" className="btn small" onClick={cancel}>
            Cancel
          </button>
        </div>
      ) : (
        <button type="button" className="btn next" disabled={text.trim().length < 3} onClick={start}>
          {last ? 'Ask again' : 'Find the fault with AI'}
        </button>
      )}
      <p className="nw-small">{tried.length > 0 ? `Your ${tried.length} ${tried.length === 1 ? 'measurement goes' : 'measurements go'} along. ` : ''}Your words, circuit and photos go to {ai.to ?? 'the AI you connect'}. We don't keep them.</p>
    </div>
  );
}

function Answer({ answer: a }: { answer: FaultAnswer }) {
  return (
    <>
      <p>{a.summary}</p>
      <ol className="nw-causes">
        {a.causes.map((c, i) => (
          <li key={i}>
            <strong>{c.title}</strong>
            {c.why && <p>{c.why}</p>}
            {c.check && (
              <p>
                <b>Check:</b> {c.check}
              </p>
            )}
            {c.fix && (
              <p>
                <b>Then:</b> {c.fix}
              </p>
            )}
          </li>
        ))}
      </ol>
      {a.program && (
        <>
          <Code language={a.program.language} code={a.program.code} />
          <p className="nw-small">{a.program.see} The AI wrote this program and nobody has run it.</p>
        </>
      )}
    </>
  );
}
