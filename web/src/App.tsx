import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { emptyCircuit } from '../../core/src/circuit.ts';
import type { Circuit } from '../../core/src/circuit.ts';
import { decodeText, ImportError, isSchematicFile, LARGEST_FILE } from '../../core/src/files.ts';
import type { ReadingResult } from '../../core/src/reading.ts';
import { KeyButton } from './keys/KeyButton.tsx';
import { lazily } from './lazily.ts';
import { useImagePaste } from './read/drop.ts';
import { counted } from './usage.ts';
import { ImageError, prepareImage } from './read/image.ts';
import type { PreparedImage } from './read/image.ts';
import { ThemeButton } from './ThemeButton.tsx';
import { ToTop, useScrolledPast } from './ToTop.tsx';
import { StartScreen } from './start/StartScreen.tsx';
import { Logo } from './Logo.tsx';
import { Menu } from './Menu.tsx';
import { Rail, Tabs } from './Nav.tsx';
import type { Place } from './Nav.tsx';
import { ALL } from './parts/KindIcon.tsx';
import { has3D } from './scene/has3d.ts';
import { Stages } from './Stages.tsx';
import { currentRoute, scrolledTo, useRoute } from './route.ts';
import type { Screen } from './route.ts';
import { asExample, forPartCards } from './check/cards.ts';
import { jobOfPlan, jobOfProject } from './list/job.ts';
import type { Job } from './list/job.ts';
import { projects } from './projects/all.ts';
import type { Project } from './projects/projects.ts';
import { keepAnswer, keepDrawing, keepJob, keepPhoto, keepWires, keepWork, keptJob, keptPhoto } from './work.ts';
import type { Work } from './work.ts';

// Every screen but the start page loads when it is first opened, so that the start page waits for
// none of them; and each is fetched once the start page is up, so that it opens at once later.
const CheckScreen = lazily(() => import('./check/CheckScreen.tsx').then((m) => m.CheckScreen));
const DrawScreen = lazily(() => import('./check/DrawScreen.tsx').then((m) => m.DrawScreen));
const SnapScreen = lazily(() => import('./read/SnapScreen.tsx').then((m) => m.SnapScreen));
const ListScreen = lazily(() => import('./list/ListScreen.tsx').then((m) => m.ListScreen));
const ProjectsScreen = lazily(() => import('./projects/ProjectsScreen.tsx').then((m) => m.ProjectsScreen));
const BuildScreen = lazily(() => import('./build/BuildScreen.tsx').then((m) => m.BuildScreen));
const PartRoute = lazily(() => import('./parts/PartRoute.tsx').then((m) => m.PartRoute));
const PartsCatalog = lazily(() => import('./parts/PartsCatalog.tsx').then((m) => m.PartsCatalog));
const CommunityPage = lazily(() => import('./community/CommunityPage.tsx').then((m) => m.CommunityPage));
const ReviewScreen = lazily(() => import('./ReviewScreen.tsx').then((m) => m.ReviewScreen));
const SCREENS = [CheckScreen, SnapScreen, BuildScreen, DrawScreen, ListScreen, ProjectsScreen, PartsCatalog, PartRoute, CommunityPage];

// Once the page and its board have loaded (the catalog, and the 3D where there is 3D), while the
// browser has nothing else to do: on a slow network, nothing fetched ahead holds the board up.
function whenIdle(then: () => void): void {
  const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(then, { timeout: 4000 }) : setTimeout(then, 1500));
  const loaded = new Promise((done) => (document.readyState === 'complete' ? done(null) : window.addEventListener('load', done, { once: true })));
  Promise.all([loaded, import('./data.ts'), has3D ? import('./scene/BoardScene.ts') : null]).then(idle, () => {});
}

// Shown while a screen loads.
const loading = <main className="main" aria-busy="true" />;
// The test circuits, only for ?debug: loaded when asked for.
const DebugScreen = lazy(() => import('./DebugScreen.tsx').then((m) => ({ default: m.DebugScreen })));

// The start page's title, as in index.html: search engines may read either.
const START_TITLE = 'CircuitHobbyHub: Describe It, Shop for It, Build It';

// The pages around a build; the other screens are its stages.
const PAGES = new Set<Screen>(['start', 'make', 'projects', 'list', 'parts', 'part', 'review', 'community']);

// The review page used to be opened with ?review, and links to it still are.
if (new URLSearchParams(window.location.search).has('review')) window.history.replaceState(null, '', `${window.location.pathname}#/review`);

// Shows the next screen with one thing growing into place: a part's picture into its own
// page. Without support for that, or with reduced motion, the screen just changes.
function flyInto(name: string, from: HTMLElement | null | undefined, show: () => void): void {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!from || still || !('startViewTransition' in document)) return show();
  from.style.viewTransitionName = name;
  let shown = false;
  const land = () => {
    if (shown) return;
    shown = true;
    from.style.viewTransitionName = '';
    flushSync(show);
  };
  // The browser may skip the flight (the next one has started, say). That is no problem.
  const flight = document.startViewTransition(land);
  for (const done of [flight.ready, flight.finished]) done.catch(() => {});
  // The flight waits for the browser to draw; the page must not.
  setTimeout(land, 500);
}

// A new circuit starts its build from the first step.
function forgetStep(c: Circuit): void {
  try {
    sessionStorage.removeItem(`circuithobby:step:${c.title}`);
  } catch {
    // Storage blocked: nothing was remembered anyway.
  }
}

export function App({ saved }: { saved: Work | null }) {
  const { route, go, goBack } = useRoute();
  const [circuit, setCircuit] = useState<Circuit | null>(saved?.circuit ?? null);
  // Build only opens for a circuit that went through the Check screen. A change takes it back there.
  const [passed, setPassed] = useState(saved?.passed ?? false);
  const [reading, setReading] = useState<Work['reading']>(saved?.reading ?? null);
  const [same, setSame] = useState<Record<string, string>>(saved?.same ?? {});
  // The project the circuit belongs to, if it came with a shopping list.
  const [job, setJob] = useState<Job | null>(keptJob);
  // The Check screen asks nothing more about it: it can be shared from there.
  const [sharable, setSharable] = useState(false);
  const [photo, setPhoto] = useState<PreparedImage | null>(keptPhoto);
  const [imageError, setImageError] = useState('');
  const opening = useRef(0);
  const [partTab, setPartTab] = useState(ALL);

  useEffect(() => keepWork(circuit && { circuit, passed, reading, same }), [circuit, passed, reading, same]);
  useEffect(() => keepJob(job), [job]);

  const openCircuit = (next: Circuit, from: Work['reading']) => {
    setCircuit(next);
    setPassed(false);
    setReading(from);
    setSame({});
    setJob(null);
  };
  const ready = !!circuit && passed;
  // A circuit of the student's own is drawn where others are checked.
  const drawn = !!reading?.drawn;
  const before: Screen = drawn ? 'draw' : 'check';
  useEffect(() => {
    if (drawn && circuit) keepDrawing(circuit);
  }, [drawn, circuit]);
  const takeDrawing = async () => {
    const [{ catalog }, { keptDrawing }] = await Promise.all([import('./data.ts'), import('./reopen.ts')]);
    const mine = keptDrawing(catalog) ?? emptyCircuit('My circuit');
    forgetStep(mine);
    openCircuit(mine, { notes: [], demo: false, drawn: true });
    counted('draw');
  };
  useEffect(() => {
    if (route.screen === 'draw' && !drawn) void takeDrawing();
  }, [route, drawn]);

  // A link someone sent: the circuit in it goes to Check, like any other. From there on it is
  // kept in the tab, and the address is the Check screen's. A link made for flat wires builds
  // with them, until the student picks jumper wires again.
  useEffect(() => {
    if (route.screen !== 'shared') return;
    let gone = false;
    Promise.all([import('../../core/src/share.ts'), import('./data.ts')]).then(
      ([{ fromShareCode, ShareError }, { catalog }]) =>
        fromShareCode(route.code ?? '', catalog).catch((e: unknown) => {
          throw new Error(e instanceof ShareError ? e.message : "This link couldn't be opened.");
        }),
      () => {
        throw new Error("This link couldn't be opened.");
      },
    ).then(
      (sent) => {
        if (gone) return;
        if (route.flat) keepWires('flat');
        forgetStep(sent);
        openCircuit(sent, { notes: [], demo: false, shared: true });
        setImageError('');
        go({ screen: 'check' }, true);
      },
      (e) => {
        if (gone) return;
        setImageError(e instanceof Error ? e.message : "This link couldn't be opened.");
        go({ screen: 'start' }, true);
      },
    );
    return () => {
      gone = true;
    };
  }, [route, go]);

  // An address can ask for a screen that has nothing to show yet. (A part that isn't there is
  // found out by its page, PartRoute.)
  const screen: Screen =
    (route.screen === 'snap' || route.screen === 'paste') && !photo
      ? 'start'
      : (route.screen === 'check' || route.screen === 'build') && !circuit
        ? 'start'
        : route.screen === 'make' || (route.screen === 'list' && !job)
          ? 'start'
        : route.screen === 'check' || (route.screen === 'build' && !ready)
          ? before
          : route.screen;
  useEffect(() => {
    if (screen !== route.screen) go({ screen }, true);
  }, [screen, route, go]);

  // A part's page names itself.
  useEffect(() => {
    if (screen === 'part') return;
    const on = screen === 'parts' ? 'Parts' : screen === 'community' ? 'Community' : screen === 'list' ? job?.title : screen === 'projects' ? 'Ready projects' : screen === 'draw' ? 'Draw' : screen === 'check' || screen === 'build' ? circuit?.title : undefined;
    document.title = on ? `${on} · CircuitHobbyHub` : screen === 'start' ? START_TITLE : 'CircuitHobbyHub';
  }, [screen, circuit?.title, job?.title]);

  useEffect(() => whenIdle(() => SCREENS.forEach((s) => void s.preload().catch(() => {}))), []);
  // A student on Check is about to build: the worker that lays their board out (aside.ts) loads
  // meanwhile, so that a small board shows at once.
  useEffect(() => {
    if (screen === 'check' || screen === 'draw') whenIdle(() => void import('./build/aside.ts').then((a) => a.warmUp(), () => {}));
  }, [screen]);

  const openStart = () => {
    if (screen === 'start') return window.scrollTo({ top: 0, behavior: 'smooth' });
    go({ screen: 'start' });
  };
  const openDrawing = () => go({ screen: 'draw' });
  const openProjects = () => go({ screen: 'projects' });
  const openParts = () => go({ screen: 'parts' });
  const openPart = (id: string, picture: HTMLElement | null) => flyInto('part-stage', picture, () => go({ screen: 'part', part: id }));
  // Every screen starts at its top. Going back to one finds it where it was left.
  useEffect(() => void window.scrollTo(0, scrolledTo()), [screen, route.part]);

  // A message about a file or a link that couldn't be opened is about that try: it is gone once
  // the student has moved on to another screen, and doesn't come back with the start page.
  useEffect(() => {
    if (screen !== 'start' && screen !== 'snap' && screen !== 'paste') setImageError('');
  }, [screen]);

  // A project with its shopping list. Its circuit passed the checks already, so the list leads straight to
  // the board; one the checks found a danger in is looked at first.
  const openJob = async (next: Job) => {
    if (next.circuit) {
      const [{ catalog }, { layOut }, { hasBigBoard }] = await Promise.all([import('./data.ts'), import('./check/arrange.ts'), import('./build/diagram.ts')]);
      forgetStep(next.circuit);
      if (next.from === 'plan') openCircuit(layOut(next.circuit, catalog), { notes: [], demo: false, planned: true });
      else openCircuit(!next.circuit.layout && hasBigBoard(next.circuit, catalog) ? layOut(asExample(next.circuit), catalog) : asExample(next.circuit), null);
      setPassed(!next.findings.some((f) => f.severity === 'danger'));
    }
    setJob(next);
    go({ screen: 'list' });
  };
  const openProject = (p: Project, board?: string) => {
    counted('example');
    void openJob(jobOfProject(p, board));
  };

  const changeCircuit = (c: Circuit) => {
    setCircuit(c);
    setPassed(false);
  };
  const openBuild = () => {
    // A circuit that was changed starts its build from the first step.
    if (circuit && !passed) forgetStep(circuit);
    counted('build', !reading ? 'example' : reading.shared ? 'link' : reading.drawn ? 'draw' : reading.planned ? 'plan' : reading.file ? 'file' : reading.demo ? 'example' : 'photo');
    setPassed(true);
    go({ screen: 'build' });
  };

  // A photo or screenshot from the camera, the file picker, a drop or the clipboard.
  const openImage = useCallback(async (file: File) => {
    const ticket = ++opening.current;
    setImageError('');
    try {
      const prepared = await prepareImage(file);
      if (ticket !== opening.current) return URL.revokeObjectURL(prepared.url);
      setPhoto((old) => {
        if (old) URL.revokeObjectURL(old.url);
        return prepared;
      });
      keepPhoto(prepared);
      keepAnswer(null);
      if (currentRoute().screen !== 'paste') go({ screen: 'snap' });
    } catch (e) {
      if (ticket === opening.current) setImageError(e instanceof ImageError ? e.message : "That image couldn't be opened. Try a JPG or PNG.");
    }
  }, [go]);
  useImagePaste(screen === 'start' || screen === 'snap' || screen === 'paste', openImage);

  // An LTspice or KiCad file, or a SPICE netlist, read right here without AI. LTspice symbol files
  // (.asy) may come along with the schematic, and model files (.lib) with a netlist.
  const openSchematic = useCallback(async (files: File[]) => {
    const ticket = ++opening.current;
    setImageError('');
    try {
      const wanted = files.filter((f) => isSchematicFile(f.name));
      if (wanted.some((f) => f.size > LARGEST_FILE)) throw new ImportError('That file is too big for a schematic.');
      const opened = await Promise.all(wanted.map(async (f) => ({ name: f.name, text: decodeText(new Uint8Array(await f.arrayBuffer())) })));
      const [{ importSchematic }, { catalog }] = await Promise.all([import('../../core/src/import.ts'), import('./data.ts')]);
      if (ticket !== opening.current) return;
      const result = importSchematic(opened, catalog);
      forgetStep(result.circuit);
      openCircuit(result.circuit, { notes: result.notes, demo: false, file: result.from, ...(result.left.length ? { left: result.left } : {}) });
      counted('file', result.from.toLowerCase());
      go({ screen: 'check' });
    } catch (e) {
      if (ticket !== opening.current) return;
      if (!(e instanceof ImportError)) console.error(e);
      setImageError(e instanceof ImportError ? e.message : "That file couldn't be opened.");
    }
  }, [go]);

  // From a drop or a file picker: a picture goes to the reader, schematic files are read here.
  const openFiles = useCallback(
    (files: File[]) => {
      if (files.some((f) => isSchematicFile(f.name))) void openSchematic(files);
      else if (files[0]) void openImage(files[0]);
    },
    [openImage, openSchematic],
  );

  const onRead = (result: ReadingResult, demo: boolean, upright?: PreparedImage) => {
    // A page read upright is shown upright, where the Check screen points at its parts.
    if (upright) {
      setPhoto((old) => {
        if (old) URL.revokeObjectURL(old.url);
        return upright;
      });
      keepPhoto(upright);
    }
    forgetStep(result.circuit);
    // Which way round a part goes, or where its legs go, its own card on the Check screen asks.
    openCircuit(forPartCards(result.circuit), { notes: result.notes, demo });
    keepAnswer(null);
    // Back from Check is the photo, not the box the answer was pasted into.
    go({ screen: 'check' }, screen === 'paste');
  };

  // ?debug swaps the start screen for the test circuits (DebugScreen.tsx).
  const debug = useMemo(() => new URLSearchParams(window.location.search).has('debug'), []);
  const place: Place | undefined = screen === 'part' ? 'parts' : screen === 'start' || screen === 'projects' || screen === 'draw' || screen === 'parts' || screen === 'community' ? screen : undefined;
  const openPlace = (to: Place) => (to === 'start' ? openStart() : go({ screen: to }));
  // The way of this circuit from its beginning to the board.
  const names = drawn ? ['Draw', 'Build'] : job ? (screen === 'check' ? ['Idea', 'Shopping list', 'Edit', 'Build'] : ['Idea', 'Shopping list', 'Build']) : ['Start', 'Check', 'Build'];
  const at = screen === 'build' ? names.length - 1 : drawn || screen === 'snap' || screen === 'paste' ? 0 : screen === 'check' ? names.length - 2 : 1;
  const openStage = (i: number) => {
    const to = names[i];
    go({ screen: to === 'Build' ? 'build' : to === 'Draw' ? 'draw' : to === 'Shopping list' ? 'list' : to === 'Check' || to === 'Edit' ? 'check' : photo && reading && !job ? 'snap' : job?.from === 'project' ? 'projects' : 'start' });
  };
  // The bar stays at the top of a page, with a line under it once the page is scrolled.
  const scrolled = useScrolledPast(0);

  return (
    <div className="app" data-page={PAGES.has(screen) ? '' : undefined}>
      <Rail at={place} onOpen={openPlace} />
      <header className="topbar" data-scrolled={scrolled || undefined}>
        {!PAGES.has(screen) && <Menu at={place} sharing={circuit && (screen === 'build' || (screen === 'check' && sharable)) ? { circuit, community: screen === 'build' } : undefined} onOpen={openPlace} />}
        <button className="brand" onClick={openStart} aria-label="CircuitHobbyHub, back to start">
          <Logo />
          <span className="wordmark">CircuitHobbyHub</span>
        </button>
        {(!PAGES.has(screen) || screen === 'list') && <Stages names={names} at={at} open={names.map((n) => (n === 'Build' ? ready : n === 'Check' ? !!circuit : true))} onOpen={openStage} />}
        <div className="topbar-end">
          {PAGES.has(screen) && screen !== 'list' && circuit && circuit.parts.length > 0 && (
            <button className="resume" onClick={() => go({ screen: ready ? 'build' : before })}>
              <span>Continue</span> {circuit.title}
            </button>
          )}
          {circuit && (screen === 'check' || screen === 'build') && <span className="circuit-title">{circuit.title}</span>}
          {(PAGES.has(screen) || screen === 'snap') && <KeyButton />}
          <ThemeButton />
        </div>
      </header>
      <Suspense fallback={loading}>
        {(screen === 'snap' || screen === 'paste') && photo ? (
          <SnapScreen
            photo={photo}
            imageError={imageError}
            onFiles={openFiles}
            pasting={screen === 'paste'}
            onPasting={(on) => (on ? go({ screen: 'paste' }) : goBack({ screen: 'snap' }))}
            onRead={onRead}
          />
        ) : screen === 'shared' ? (
          loading
        ) : screen === 'part' ? (
          <PartRoute key={route.part} id={route.part ?? ''} onMissing={() => go({ screen: 'parts' }, true)} onBack={() => goBack({ screen: 'parts' })} onReview={() => go({ screen: 'review' })} />
        ) : screen === 'list' && job ? (
          <ListScreen
            key={job.title}
            job={job}
            circuit={job.circuit && circuit ? circuit : undefined}
            onBoard={(board) => {
              const project = projects.find((p) => p.id === job.project?.id);
              if (project) void openJob(jobOfProject(project, board));
            }}
            onBuild={() => (passed ? openBuild() : go({ screen: 'check' }))}
            onEdit={() => go({ screen: 'check' })}
            onBack={openStart}
          />
        ) : screen === 'projects' ? (
          <ProjectsScreen onProject={openProject} />
        ) : screen === 'community' ? (
          <CommunityPage onOpen={(code) => go({ screen: 'shared', code })} />
        ) : screen === 'parts' ? (
          <PartsCatalog tab={partTab} onTab={setPartTab} onPart={openPart} />
        ) : screen === 'review' ? (
          <ReviewScreen />
        ) : screen === 'start' && debug ? (
          <DebugScreen
            onCheck={(c) => {
              openCircuit(c, null);
              go({ screen: 'check' });
            }}
          />
        ) : screen === 'draw' && !(drawn && circuit) ? (
          loading
        ) : screen === 'start' || !circuit ? (
          <StartScreen
            onPlan={(plan) => void openJob(jobOfPlan(plan))}
            onProject={openProject}
            onProjects={openProjects}
            onFiles={openFiles}
            onDraw={openDrawing}
            onParts={openParts}
            imageError={imageError}
          />
        ) : screen === 'check' ? (
          <CheckScreen
            circuit={circuit}
            onChange={changeCircuit}
            photo={reading && !reading.shared && !reading.planned && !reading.file && !drawn ? (photo ?? undefined) : undefined}
            same={same}
            onSame={setSame}
            example={!reading}
            notes={reading?.notes}
            demo={reading?.demo}
            shared={reading?.shared}
            planned={reading?.planned}
            file={reading?.file}
            left={reading?.left}
            unsure={reading?.unsure}
            onReading={(change) => setReading((r) => r && { ...r, ...change })}
            onBuild={openBuild}
            aiRead={!!reading && !reading.shared && !reading.planned && !reading.file && !reading.drawn}
            onSharable={setSharable}
          />
        ) : screen === 'draw' ? (
          <DrawScreen circuit={circuit} onChange={changeCircuit} onBuild={openBuild} />
        ) : (
          <BuildScreen circuit={circuit} from={drawn ? 'your drawing' : job ? 'the shopping list' : 'Check'} about={job?.about} program={job?.program} shared={!!reading?.shared} onBack={() => goBack({ screen: job ? 'list' : before })} onNew={() => go({ screen: 'start' })} />
        )}
      </Suspense>
      {PAGES.has(screen) && <ToTop />}
      {PAGES.has(screen) && <Tabs at={place} onOpen={openPlace} />}
    </div>
  );
}
