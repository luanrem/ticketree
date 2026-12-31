import { copyNameOf } from './copy-name.ts';
import { compareTitle } from './copy-target.ts';
import type { Comparison, FileCopies, SubtaskCopy } from './file-copies.ts';
import { compareNames } from './issue-key.ts';
import { ERROR_COLOR } from './reference-view.ts';
import type { Row } from './row.ts';
import { keyAndTitle } from './stories.ts';
import { storyColorId, type StoryColor } from './story-colors.ts';

/** The text of an empty `Where am I` view (DESIGN.md C10). */
export const EMPTY_COPIES_MESSAGE = 'Open a file from a repo to see its copies.';

/** What the `Where am I` view shows: its rows, the summary beside the name of the view (DESIGN.md C2) and the text that stands in when there is no file (C10). */
export interface CopiesView {
  rows: Row[];
  /** Undefined for no text. */
  header: string | undefined;
  /** Undefined when the view has rows. */
  message: string | undefined;
  /** The lines for the output channel (DESIGN.md C11): one for each copy that could not be read. */
  outputLines: string[];
  /**
   * The rows the buttons at the top of the editor act on (DESIGN.md C7): the copy of the active Sub-task, and the copy of the Reference. Undefined unless the active file is
   * of a Sub-task and exists in the Reference. They are rows of `rows`, so that a button at the top of the editor does what the button of the row does.
   */
  editorCopies: { subtask: Row; reference: Row } | undefined;
}

/** The value of the context key `REFERENCE_COPY_KEY` (DESIGN.md C7): the buttons at the top of the editor show when the view has the copies they act on. */
export function hasEditorCopies(view: CopiesView): boolean {
  return view.editorCopies !== undefined;
}

const SEPARATOR = ' · ';

/** Which stretch of time the active file belongs to: it counts up each time the active file changes, even back to a file that was active before. */
export interface ActiveFileStretch {
  file: string | undefined;
  stretch: number;
}

/** The stretch for the file of a new reading: the same as the one before for the same file, the next for any other. */
export function nextStretch(previous: ActiveFileStretch | undefined, file: string | undefined): ActiveFileStretch {
  if (previous === undefined) return { file, stretch: 0 };
  return previous.file === file ? previous : { file, stretch: previous.stretch + 1 };
}

const COMPARISON_TEXT: Record<Comparison, string> = {
  same: 'same as REF',
  differs: 'differs from REF',
  notInReference: 'not in REF',
};

function copySubtaskRow(copy: SubtaskCopy, colors: ReadonlyMap<string, StoryColor>, reference: string | undefined): Row {
  const color = colors.get(copy.story.key.key);
  const name = copyNameOf(copy.subtask, copy.worktree);
  const pieces = [copy.active ? 'this tab' : undefined, copy.comparison === undefined ? undefined : COMPARISON_TEXT[copy.comparison]];
  return {
    id: `copySubtask:${copy.subtask.key.key}`,
    kind: 'copySubtask',
    label: name,
    highlights: [],
    description: pieces.filter((piece) => piece !== undefined).join(SEPARATOR),
    icon: 'circle-filled',
    iconColor: color === undefined ? undefined : storyColorId(color),
    labelColor: undefined,
    file: undefined,
    diff: undefined,
    copy: { file: copy.path, lineCount: copy.lineCount, compare: reference === undefined ? undefined : { reference, title: compareTitle(copy.path, name) } },
    sync: undefined,
    pull: undefined,
    start: undefined,
    unshallow: undefined,
    install: undefined,
    abortUpdate: undefined,
    finishUpdate: undefined,
    undoUpdate: undefined,
    update: undefined,
    commit: undefined,
    push: undefined,
    createPr: undefined,
    addExtraRepo: undefined,
    link: undefined,
    jira: undefined,
    docLinkStory: undefined,
    addSubtaskStory: undefined,
    updateStory: undefined,
    setTitle: undefined,
    fileClick: undefined,
    tooltip: keyAndTitle(copy.subtask.key.key, copy.subtask.title),
    initialState: 'none',
    children: [],
  };
}

function copyReferenceRow(reference: NonNullable<FileCopies['reference']>): Row {
  const { defaultBranch } = reference.reference;
  // A clone that does not say its default is in alert for that, whatever the reasons the reading gave.
  const reasons = reference.reference.reasons.length === 0 && defaultBranch === undefined ? ['default branch unknown'] : reference.reference.reasons;
  const alert = reasons.length > 0;
  // Without a default there is no name to put before the reason: it says the reason alone.
  const state = defaultBranch === undefined ? (reasons[0] ?? '') : `${defaultBranch}${SEPARATOR}${reasons[0] ?? 'up to date'}`;
  return {
    id: 'copyReference',
    kind: 'copyReference',
    label: 'REF',
    highlights: [],
    description: reference.active ? `this tab${SEPARATOR}${state}` : state,
    icon: 'lock',
    iconColor: undefined,
    labelColor: alert ? ERROR_COLOR : undefined,
    file: undefined,
    diff: undefined,
    copy: { file: reference.path, lineCount: reference.lineCount, compare: undefined },
    sync: undefined,
    pull: undefined,
    start: undefined,
    unshallow: undefined,
    install: undefined,
    abortUpdate: undefined,
    finishUpdate: undefined,
    undoUpdate: undefined,
    update: undefined,
    commit: undefined,
    push: undefined,
    createPr: undefined,
    addExtraRepo: undefined,
    link: undefined,
    jira: undefined,
    docLinkStory: undefined,
    addSubtaskStory: undefined,
    updateStory: undefined,
    setTitle: undefined,
    fileClick: undefined,
    // Every reason, even when there is one only: the row says the first and the tooltip says them all.
    tooltip: alert ? reasons.join('\n') : undefined,
    initialState: 'none',
    children: [],
  };
}

/** The Sub-tasks by the number of the short key, and by the whole key when two have the same number: `ACME-101` before `OPS-101`. */
function byNumber(a: SubtaskCopy, b: SubtaskCopy): number {
  return a.subtask.key.number - b.subtask.key.number || compareNames(a.subtask.key.key, b.subtask.key.key);
}

function header(count: number): string | undefined {
  if (count === 0) return undefined;
  return count === 1 ? '1 copy' : `${count} copies`;
}

/**
 * The view of the copies of the file of the active tab: the row of the file, always open, with a row for each copy inside, the Sub-tasks in order of number
 * and the Reference last. `stretch` is the one of `nextStretch`. `undefined` is a file of nobody, or no file: no rows, and the text of an empty view.
 */
export function buildCopiesView(copies: FileCopies | undefined, colors: ReadonlyMap<string, StoryColor>, stretch: number): CopiesView {
  if (copies === undefined) return { rows: [], header: undefined, message: EMPTY_COPIES_MESSAGE, outputLines: [], editorCopies: undefined };
  const subtasks = [...copies.subtasks].sort(byNumber);
  const subtaskRows = subtasks.map((copy) => copySubtaskRow(copy, colors, copies.reference?.path));
  const referenceRow = copies.reference && copyReferenceRow(copies.reference);
  const children = [...subtaskRows, ...(referenceRow ? [referenceRow] : [])];
  // The active file is of a Sub-task when one of its copies is the active tab: with the Reference as the active tab, the buttons are out of scope.
  const activeSubtask = subtaskRows[subtasks.findIndex((copy) => copy.active)];
  const editorCopies = activeSubtask && referenceRow ? { subtask: activeSubtask, reference: referenceRow } : undefined;
  const activeFile: Row = {
    // The id follows the stretch of the active file, so that a row the user closed opens again when another file becomes active, even one that was active before; VS Code keeps the closed rows by id.
    id: `activeFile:${stretch}:${copies.file}`,
    kind: 'activeFile',
    label: copies.path,
    highlights: [],
    description: `in ${copies.repo}`,
    icon: 'file',
    iconColor: undefined,
    labelColor: undefined,
    file: copies.file,
    diff: undefined,
    copy: undefined,
    sync: undefined,
    pull: undefined,
    start: undefined,
    unshallow: undefined,
    install: undefined,
    abortUpdate: undefined,
    finishUpdate: undefined,
    undoUpdate: undefined,
    update: undefined,
    commit: undefined,
    push: undefined,
    createPr: undefined,
    addExtraRepo: undefined,
    link: undefined,
    jira: undefined,
    docLinkStory: undefined,
    addSubtaskStory: undefined,
    updateStory: undefined,
    setTitle: undefined,
    fileClick: undefined,
    tooltip: undefined,
    initialState: children.length === 0 ? 'none' : 'expanded',
    children,
  };
  return { rows: [activeFile], header: header(children.length), message: undefined, outputLines: copies.failures, editorCopies };
}
