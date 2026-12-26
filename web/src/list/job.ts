// A project someone is about to build, wherever it came from: planned by the helper from their words, or
// one of the ready ones. The shopping list shows it, and it stays with the build.

import type { Circuit } from '../../../core/src/circuit.ts';
import type { Plan } from '../../../server/protocol.ts';
import { creditedCode, onBoard } from '../projects/projects.ts';
import type { Project } from '../projects/projects.ts';

export interface Job {
  from: 'plan' | 'project';
  title: string;
  about: string;
  // None when nothing of a plan can be wired on a breadboard.
  circuit?: Circuit;
  // What the checks still say about a planned circuit.
  findings: Plan['findings'];
  missing: Plan['missing'];
  swaps: Plan['swaps'];
  leftOut: string[];
  offBoard: string[];
  notes: string[];
  links: { title: string; url: string }[];
  program?: { language: string; code: string };
  // A ready project that works on several boards, and the one it is built with.
  project?: { id: string; boards: string[]; board: string };
}

export const jobOfPlan = (p: Plan): Job => ({
  from: 'plan',
  title: p.title,
  about: p.summary,
  circuit: p.circuit,
  findings: p.findings,
  missing: p.missing,
  swaps: p.swaps,
  leftOut: p.leftOut,
  offBoard: p.offBoard,
  notes: p.notes,
  links: [],
  program: p.program,
});

// `board`: the one of its boards it is built with, its first unless one is picked.
export const jobOfProject = (p: Project, board = p.boards?.[0]): Job => ({
  from: 'project',
  title: p.name,
  about: p.about,
  circuit: board ? onBoard(p, board) : p.circuit,
  project: p.boards && board ? { id: p.id, boards: p.boards, board } : undefined,
  findings: [],
  missing: [],
  swaps: [],
  leftOut: [],
  offBoard: [],
  notes: p.notes ?? [],
  links: p.links ?? [],
  program: p.program && { language: p.program.language, code: creditedCode(p.name, p.program) },
});
