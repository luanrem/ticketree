import { describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_WORKTREES, EXTRA_WORKTREE_101 } from '../../sim/ports/example-worktrees.ts';
import { buildCopiesView, EMPTY_COPIES_MESSAGE, hasEditorCopies, nextStretch } from './copies-view.ts';
import { readFileCopies, type Comparison, type FileCopies, type SubtaskCopy } from './file-copies.ts';
import { readIssueFile } from './issue-file.ts';
import { parseIssueKey } from './issue-key.ts';
import { DEFAULT_STORIES_SETTINGS } from './settings.ts';
import { readStoriesFolder } from './stories.ts';
import type { StoryColor } from './story-colors.ts';

const ROOT = '/workspace';
const STORIES = `${ROOT}/z-tickets`;

const key = (text: string): NonNullable<ReturnType<typeof parseIssueKey>> => {
  const parsed = parseIssueKey(text);
  if (!parsed) throw new Error(`not an issue key: ${text}`);
  return parsed;
};

interface CopyOptions {
  story?: string;
  active?: boolean;
  comparison?: Comparison;
  summary?: string;
  /** The title that counts, which the model works out of the typed title and the Summary; it is the Summary when not given. */
  title?: string;
  repo?: string;
  /** The lines of the copy; undefined is a copy that could not be read. */
  lines?: number;
}

/** The copy of a Sub-task of the repo `billing-api`, of the file `src/late-fee.ts`. */
function copy(name: string, { story = 'ACME-100', active = false, comparison, summary, title = summary, repo = 'billing-api', lines }: CopyOptions = {}): SubtaskCopy {
  const worktree = { name: repo, path: `${STORIES}/${story}/${name}/${repo}`, branch: { kind: 'branch', name: `${name}-work` } } as const;
  return {
    story: { key: key(story), issue: undefined, title: undefined, subtasks: [], folder: `${STORIES}/${story}`, notes: [] },
    subtask: { key: key(name), folder: `${STORIES}/${story}/${name}`, issue: summary === undefined ? undefined : readIssueFile(`Summary: ${summary}\n`), title, repo, prBranch: undefined, worktree, extras: [], plan: [], blockerFiles: new Map() },
    worktree,
    path: `${worktree.path}/src/late-fee.ts`,
    active,
    comparison,
    lineCount: lines,
  };
}

interface ReferenceOptions {
  active?: boolean;
  defaultBranch?: string | undefined;
  reasons?: string[];
  lines?: number;
}

function copies(subtasks: SubtaskCopy[], reference: ReferenceOptions | 'none' = {}, failures: string[] = []): FileCopies {
  const active = subtasks.find((found) => found.active)?.path ?? `${ROOT}/billing-api/src/late-fee.ts`;
  return {
    repo: 'billing-api',
    path: 'src/late-fee.ts',
    file: active,
    subtasks,
    failures,
    reference:
      reference === 'none'
        ? undefined
        : {
            reference: { name: 'billing-api', path: `${ROOT}/billing-api`, branch: 'main', defaultBranch: 'defaultBranch' in reference ? reference.defaultBranch : 'main', shallow: false, reasons: reference.reasons ?? [] },
            path: `${ROOT}/billing-api/src/late-fee.ts`,
            active: reference.active ?? false,
            lineCount: reference.lines,
          },
  };
}

const COLORS: ReadonlyMap<string, StoryColor> = new Map([
  ['ACME-100', 'blue'],
  ['ACME-200', 'purple'],
  ['OPS-100', 'teal'],
]);

const view = (found: FileCopies | undefined, stretch = 0) => buildCopiesView(found, COLORS, stretch);

describe('buildCopiesView, for src/late-fee.ts of ACME-101 open, with the Reference', () => {
  const found = copies([copy('ACME-101', { active: true, comparison: 'differs', summary: '[billing-api] Calculate late fees' })]);

  it('gives the active file as the first and only row of the first level, pointing to the file, with the icon of a file, the repo in the description and no tooltip', () => {
    const { rows } = view(found);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      kind: 'activeFile',
      label: 'src/late-fee.ts',
      description: 'in billing-api',
      icon: 'file',
      file: `${STORIES}/ACME-100/ACME-101/billing-api/src/late-fee.ts`,
      tooltip: undefined,
      iconColor: undefined,
      labelColor: undefined,
      diff: undefined,
      copy: undefined,
      initialState: 'expanded',
    });
  });

  it('gives it two rows, the Sub-task and then the Reference', () => {
    expect(view(found).rows[0]?.children.map((row) => [row.kind, row.label])).toEqual([
      ['copySubtask', '101'],
      ['copyReference', 'REF'],
    ]);
  });

  it('gives the row of the Sub-task the dot in the color of its Story, the short key, this tab and differs from REF, and the key and the summary as tooltip, with no arrow', () => {
    expect(view(found).rows[0]?.children[0]).toMatchObject({
      icon: 'circle-filled',
      iconColor: 'ticketree.storyBlue',
      label: '101',
      description: 'this tab · differs from REF',
      tooltip: 'ACME-101 [billing-api] Calculate late fees',
      file: undefined,
      labelColor: undefined,
      initialState: 'none',
      children: [],
    });
  });

  it('gives the row of the Reference the lock, REF and the default branch up to date, with no color and no tooltip', () => {
    expect(view(found).rows[0]?.children[1]).toMatchObject({
      icon: 'lock',
      iconColor: undefined,
      label: 'REF',
      description: 'main · up to date',
      tooltip: undefined,
      file: undefined,
      labelColor: undefined,
      initialState: 'none',
      children: [],
    });
  });

  it('gives no message to a view with rows', () => {
    expect(view(found).message).toBeUndefined();
  });

  it('gives the header 2 copies, counting the Reference', () => {
    expect(view(found).header).toBe('2 copies');
  });
});

describe('the description of a copy of a Sub-task', () => {
  it.each<[string, boolean, Comparison | undefined, string]>([
    ['the active tab that differs', true, 'differs', 'this tab · differs from REF'],
    ['the active tab that is the same', true, 'same', 'this tab · same as REF'],
    ['the active tab that is not in the Reference', true, 'notInReference', 'this tab · not in REF'],
    ['the active tab with nothing to compare', true, undefined, 'this tab'],
    ['another copy that differs', false, 'differs', 'differs from REF'],
    ['another copy that is the same', false, 'same', 'same as REF'],
    ['another copy that is not in the Reference', false, 'notInReference', 'not in REF'],
    ['another copy with nothing to compare', false, undefined, ''],
  ])('is as follows for %s', (_what, active, comparison, description) => {
    const found = copies([copy('ACME-101', { active, comparison })]);
    expect(view(found).rows[0]?.children[0]?.description).toBe(description);
  });
});

describe('the description of the copy of the Reference', () => {
  it.each<[string, boolean, string | undefined, string]>([
    ['the Reference in another tab', false, 'main', 'main · up to date'],
    ['the Reference as the active tab', true, 'main', 'this tab · main · up to date'],
    ['a Reference whose default branch is master', false, 'master', 'master · up to date'],
    ['a Reference whose default branch is not known', false, undefined, 'default branch unknown'],
    ['the active tab of a Reference whose default branch is not known', true, undefined, 'this tab · default branch unknown'],
  ])('is as follows for %s', (_what, active, defaultBranch, description) => {
    const found = copies([copy('ACME-101', { comparison: 'same' })], { active, defaultBranch });
    expect(view(found).rows[0]?.children.at(-1)).toMatchObject({ kind: 'copyReference', description });
  });
});

describe('the copy of the Reference in alert', () => {
  const reference = (options: ReferenceOptions) => view(copies([copy('ACME-101', { comparison: 'same' })], options)).rows[0]?.children.at(-1);

  it('says the default branch and the reason, in the color of an error on the label, keeping the lock, with the reason as tooltip, for local changes', () => {
    expect(reference({ reasons: ['local changes'] })).toMatchObject({
      kind: 'copyReference',
      label: 'REF',
      description: 'main · local changes',
      icon: 'lock',
      iconColor: undefined,
      labelColor: 'list.errorForeground',
      tooltip: 'local changes',
    });
  });

  it('says the first of the reasons, and has all of them as tooltip, one on each line, for a Reference on a Sub-task branch with local changes', () => {
    expect(reference({ reasons: ['on a Sub-task branch', 'local changes'] })).toMatchObject({
      description: 'main · on a Sub-task branch',
      labelColor: 'list.errorForeground',
      tooltip: 'on a Sub-task branch\nlocal changes',
    });
  });

  it('says the reason without the default branch when the default branch is not known', () => {
    expect(reference({ defaultBranch: undefined, reasons: ['default branch unknown'] })).toMatchObject({
      description: 'default branch unknown',
      labelColor: 'list.errorForeground',
      tooltip: 'default branch unknown',
    });
  });

  it('starts with this tab, as the copy that is up to date does, when the Reference is the active tab', () => {
    expect(reference({ active: true, reasons: ['local changes'] })).toMatchObject({ description: 'this tab · main · local changes', labelColor: 'list.errorForeground' });
    expect(reference({ active: true, defaultBranch: undefined, reasons: ['default branch unknown'] })).toMatchObject({ description: 'this tab · default branch unknown' });
  });

  it('gives a Reference up to date no color and no tooltip', () => {
    expect(reference({ reasons: [] })).toMatchObject({ description: 'main · up to date', labelColor: undefined, tooltip: undefined });
  });

  it('gives the Reference in alert the same id as the one up to date, so that the decoration of its label follows it', () => {
    expect(reference({ reasons: ['local changes'] })?.id).toBe(reference({ reasons: [] })?.id);
  });
});

describe('a copy that cannot be read', () => {
  it('stays a row, with nothing to compare, and the view says no more than it did before', () => {
    const found = copies([copy('ACME-101', { active: true }), copy('ACME-102', { comparison: 'same' })], {}, ['/x/a.ts: EACCES: permission denied']);
    expect(view(found).rows[0]?.children.map((row) => [row.label, row.description])).toEqual([
      ['101', 'this tab'],
      ['102', 'same as REF'],
      ['REF', 'main · up to date'],
    ]);
  });

  it('hands over the lines for the output channel, one for each copy, and none when every copy was read', () => {
    expect(view(copies([copy('ACME-101')], {}, ['/x/a.ts: EACCES: permission denied', '/y/a.ts: EISDIR: illegal operation on a directory, read'])).outputLines).toEqual([
      '/x/a.ts: EACCES: permission denied',
      '/y/a.ts: EISDIR: illegal operation on a directory, read',
    ]);
    expect(view(copies([copy('ACME-101')])).outputLines).toEqual([]);
  });
});

describe('the tooltip of a copy of a Sub-task', () => {
  it('is the whole key and the title that counts, which a typed title makes of a Sub-task with no issue file', () => {
    expect(view(copies([copy('ACME-302', { title: 'Export totals' })])).rows[0]?.children[0]?.tooltip).toBe('ACME-302 Export totals');
  });

  it('is the whole key and the typed title, not the summary, of a Sub-task that has both', () => {
    expect(view(copies([copy('ACME-302', { summary: '[billing-api] Export totals', title: 'Totals' })])).rows[0]?.children[0]?.tooltip).toBe('ACME-302 Totals');
  });

  it('is the whole key and the summary of its issue file', () => {
    const found = copies([copy('ACME-101', { summary: '[billing-api] Calculate late fees' })]);
    expect(view(found).rows[0]?.children[0]?.tooltip).toBe('ACME-101 [billing-api] Calculate late fees');
  });

  it('is only the whole key for a Sub-task with no issue file', () => {
    expect(view(copies([copy('ACME-101')])).rows[0]?.children[0]?.tooltip).toBe('ACME-101');
  });
});

describe('the color of a copy of a Sub-task', () => {
  it('is the color of the Story of the Sub-task, not of the Story of the active file', () => {
    const found = copies([copy('ACME-101', { active: true }), copy('ACME-201', { story: 'ACME-200' }), copy('OPS-101', { story: 'OPS-100' })]);
    expect(view(found).rows[0]?.children.map((row) => row.iconColor)).toEqual(['ticketree.storyBlue', 'ticketree.storyTeal', 'ticketree.storyPurple', undefined]);
  });

  it('is no color for a Story that has none', () => {
    const found = copies([copy('ACME-301', { story: 'ACME-300' })]);
    expect(view(found).rows[0]?.children[0]?.iconColor).toBeUndefined();
  });
});

describe('the order of the copies', () => {
  const labels = (found: FileCopies): string[] => (view(found).rows[0]?.children ?? []).map((row) => row.label);

  it('puts the Sub-tasks in ascending order of number, and the Reference after them, whatever order they come in', () => {
    expect(labels(copies([copy('ACME-102', { comparison: 'same' }), copy('ACME-101', { active: true, comparison: 'differs' })]))).toEqual(['101', '102', 'REF']);
  });

  it('sorts the numbers as numbers, not as text', () => {
    expect(labels(copies([copy('ACME-1000'), copy('ACME-99'), copy('ACME-101')]))).toEqual(['99', '101', '1000', 'REF']);
  });

  it('puts ACME-101 before OPS-101, whichever comes first, as they have the same number', () => {
    const acme = copy('ACME-101', { story: 'ACME-100' });
    const ops = copy('OPS-101', { story: 'OPS-100' });
    expect(labels(copies([ops, acme]))).toEqual(['101', '101', 'REF']);
    expect(view(copies([ops, acme])).rows[0]?.children.map((row) => row.tooltip)).toEqual(['ACME-101', 'OPS-101', undefined]);
    expect(view(copies([acme, ops])).rows[0]?.children.map((row) => row.tooltip)).toEqual(['ACME-101', 'OPS-101', undefined]);
  });
});

describe('a repo with no Reference', () => {
  const found = copies([copy('ACME-101', { active: true }), copy('ACME-102')], 'none');

  it('shows only the copies of the worktrees, with this tab and nothing after it, and no row of the Reference', () => {
    expect(view(found).rows[0]?.children.map((row) => [row.kind, row.label, row.description])).toEqual([
      ['copySubtask', '101', 'this tab'],
      ['copySubtask', '102', ''],
    ]);
  });

  it('counts only those copies in the header', () => {
    expect(view(found).header).toBe('2 copies');
  });
});

describe('a file that the Reference does not have', () => {
  it('gives one row, the copy of the Sub-task, which says this tab and not in REF, and no row of the Reference', () => {
    const found = copies([copy('ACME-101', { active: true, comparison: 'notInReference' })], 'none');
    expect(view(found).rows[0]?.children.map((row) => [row.kind, row.description])).toEqual([['copySubtask', 'this tab · not in REF']]);
  });

  it('gives the header 1 copy, in the singular', () => {
    const found = copies([copy('ACME-101', { active: true, comparison: 'notInReference' })], 'none');
    expect(view(found).header).toBe('1 copy');
  });
});

describe('the file open from the Reference', () => {
  const found = copies([copy('ACME-101', { comparison: 'differs' })], { active: true });

  it('points the active file row to the file of the Reference, which has no badge or color of the extension', () => {
    expect(view(found).rows[0]).toMatchObject({ kind: 'activeFile', label: 'src/late-fee.ts', description: 'in billing-api', file: `${ROOT}/billing-api/src/late-fee.ts` });
  });

  it('says this tab on the Reference and differs from REF on the Sub-task', () => {
    expect(view(found).rows[0]?.children.map((row) => row.description)).toEqual(['differs from REF', 'this tab · main · up to date']);
  });
});

describe('no file of anyone', () => {
  it('gives no rows, no text beside the name of the view and the message of an empty view', () => {
    expect(view(undefined)).toEqual({ rows: [], header: undefined, message: 'Open a file from a repo to see its copies.', outputLines: [] });
  });

  it('says the message of DESIGN.md C10 in the constant the thin layer reads', () => {
    expect(EMPTY_COPIES_MESSAGE).toBe('Open a file from a repo to see its copies.');
  });
});

describe('a file with no copy at all, such as the tab of a file that was just deleted', () => {
  const found = copies([], 'none');

  it('keeps the row of the file, with no arrow and nothing inside, and no text beside the name of the view and no message', () => {
    expect(view(found)).toMatchObject({ header: undefined, message: undefined });
    expect(view(found).rows[0]).toMatchObject({ kind: 'activeFile', initialState: 'none', children: [] });
  });
});

describe('the id of the rows', () => {
  const first = copies([copy('ACME-101', { active: true })]);
  const other = copies([copy('ACME-102', { active: true })]);

  it('changes in the row of the active file when the active file changes, so that VS Code opens it again', () => {
    expect(view(first).rows[0]?.id).not.toBe(view(other).rows[0]?.id);
  });

  it('does not change in the row of the active file for a new reading of the same file, whatever the copies say', () => {
    const again = copies([copy('ACME-101', { active: true, comparison: 'same' }), copy('ACME-102')]);
    expect(view(first).rows[0]?.id).toBe(view(again).rows[0]?.id);
  });

  it('changes in the row of the active file with the stretch, for the same file', () => {
    expect(view(first, 0).rows[0]?.id).not.toBe(view(first, 1).rows[0]?.id);
  });

  it('is different for the file of a Sub-task and for the same path in the Reference', () => {
    const reference = copies([copy('ACME-101')], { active: true });
    expect(view(first).rows[0]?.id).not.toBe(view(reference).rows[0]?.id);
  });

  it('is different for each row of the view', () => {
    const ids = [view(copies([copy('ACME-101', { active: true }), copy('ACME-102')])).rows[0]].flatMap((row) => [row?.id, ...(row?.children.map((child) => child.id) ?? [])]);
    expect(new Set(ids).size).toBe(4);
  });
});

describe('nextStretch', () => {
  it('starts at the first stretch', () => {
    expect(nextStretch(undefined, '/a')).toEqual({ file: '/a', stretch: 0 });
  });

  it('keeps the stretch for a new reading of the same file', () => {
    const first = nextStretch(undefined, '/a');
    expect(nextStretch(first, '/a')).toEqual(first);
  });

  it('counts up for another file, and again for a return to a file that was active before', () => {
    const a = nextStretch(undefined, '/a');
    const b = nextStretch(a, '/b');
    const back = nextStretch(b, '/a');
    expect([b.stretch, back.stretch]).toEqual([1, 2]);
  });

  it('counts up for the file of nobody, and for the file after it', () => {
    const a = nextStretch(undefined, '/a');
    const none = nextStretch(a, undefined);
    expect([none.stretch, nextStretch(none, '/a').stretch]).toEqual([1, 2]);
  });
});

describe('what a copy opens and compares', () => {
  const reference = `${ROOT}/billing-api/src/late-fee.ts`;
  const worktree = (name: string, story = 'ACME-100') => `${STORIES}/${story}/${name}/billing-api/src/late-fee.ts`;
  const rowsOf = (found: FileCopies) => view(found).rows[0]?.children ?? [];

  it('gives the row of the Sub-task its own file, the Reference to compare with and the title of the tab, with the lines it has', () => {
    const [row] = rowsOf(copies([copy('ACME-101', { comparison: 'differs', lines: 12 })], { lines: 10 }));
    expect(row?.copy).toEqual({ file: worktree('ACME-101'), lineCount: 12, compare: { reference, title: 'late-fee.ts (REF ↔ 101)' } });
  });

  it('gives the row of the Reference its own file and nothing to compare with, with the lines it has', () => {
    const row = rowsOf(copies([copy('ACME-101', { comparison: 'differs', lines: 12 })], { lines: 10 })).at(-1);
    expect(row?.copy).toEqual({ file: reference, lineCount: 10, compare: undefined });
  });

  it('gives the row of the active file nothing to open', () => {
    expect(view(copies([copy('ACME-101', { active: true, comparison: 'differs', lines: 12 })])).rows[0]?.copy).toBeUndefined();
  });

  it('names the tab after the file without its folders and after the short key of each Sub-task', () => {
    const rows = rowsOf(copies([copy('ACME-101', { comparison: 'same', lines: 1 }), copy('ACME-102', { comparison: 'same', lines: 1 })]));
    expect(rows.map((row) => row.copy?.compare?.title)).toEqual(['late-fee.ts (REF ↔ 101)', 'late-fee.ts (REF ↔ 102)', undefined]);
  });

  it('has nothing to compare with in a repo with no Reference', () => {
    const [row] = rowsOf(copies([copy('ACME-101', { active: true, lines: 12 })], 'none'));
    expect(row?.copy).toEqual({ file: worktree('ACME-101'), lineCount: 12, compare: undefined });
  });

  it('has nothing to compare with when the Reference does not have the file, which leaves no row of the Reference', () => {
    const found = copies([copy('ACME-101', { active: true, comparison: 'notInReference', lines: 12 })], 'none');
    expect(rowsOf(found).map((row) => [row.kind, row.copy?.compare])).toEqual([['copySubtask', undefined]]);
  });

  it('keeps what to compare with in the copy of the active tab and in a copy that is the same as the Reference', () => {
    const rows = rowsOf(copies([copy('ACME-101', { active: true, comparison: 'same', lines: 3 }), copy('ACME-102', { comparison: 'same', lines: 3 })]));
    expect(rows.slice(0, 2).map((row) => row.copy?.compare?.reference)).toEqual([reference, reference]);
  });

  it('keeps what to compare with in a copy that could not be read, and gives it no line count', () => {
    const [row] = rowsOf(copies([copy('ACME-101')]));
    expect(row?.copy).toEqual({ file: worktree('ACME-101'), lineCount: undefined, compare: { reference, title: 'late-fee.ts (REF ↔ 101)' } });
  });

  it('keeps what to compare with when the Reference could not be read, and gives its row no line count', () => {
    const rows = rowsOf(copies([copy('ACME-101', { lines: 12 })], {}));
    expect(rows.map((row) => [row.kind, row.copy?.lineCount, row.copy?.compare?.reference])).toEqual([
      ['copySubtask', 12, reference],
      ['copyReference', undefined, undefined],
    ]);
  });
});


describe('the copies the buttons at the top of the editor act on', () => {
  const buttons = (found: FileCopies | undefined) => view(found).editorCopies;

  it('are the copy of the active Sub-task and the copy of the Reference, for a file of a Sub-task that exists in the Reference', () => {
    const found = copies([copy('ACME-101', { active: true, comparison: 'differs', lines: 6 }), copy('ACME-102', { comparison: 'same', lines: 6 })], { lines: 4 });
    const editor = buttons(found);
    expect([editor?.subtask.label, editor?.subtask.copy?.file, editor?.subtask.copy?.compare?.title]).toEqual(['101', `${STORIES}/ACME-100/ACME-101/billing-api/src/late-fee.ts`, 'late-fee.ts (REF ↔ 101)']);
    expect([editor?.reference.label, editor?.reference.copy?.file, editor?.reference.copy?.lineCount]).toEqual(['REF', `${ROOT}/billing-api/src/late-fee.ts`, 4]);
  });

  it('are the rows of the view, so that the buttons do what the buttons of the rows do', () => {
    const found = copies([copy('ACME-101', { active: true, comparison: 'differs' })]);
    const { rows, editorCopies } = view(found);
    expect(rows[0]?.children).toEqual([editorCopies?.subtask, editorCopies?.reference]);
  });

  it('take the copy of the active tab, not the first of the Sub-tasks', () => {
    const found = copies([copy('ACME-101', { comparison: 'differs' }), copy('ACME-102', { active: true, comparison: 'differs' })]);
    expect(buttons(found)?.subtask.label).toBe('102');
  });

  it.each<[string, FileCopies | undefined]>([
    ['a file that the Reference does not have', copies([copy('ACME-101', { active: true, comparison: 'notInReference' })], 'none')],
    ['a repo with no Reference', copies([copy('ACME-101', { active: true })], 'none')],
    ['a file of the Reference', copies([copy('ACME-101', { comparison: 'same' })], { active: true })],
    ['a file of nobody', undefined],
  ])('are none for %s', (_name, found) => {
    expect(buttons(found)).toBeUndefined();
  });

  it('are there when the Reference could not be read, because the file is in it', () => {
    expect(buttons(copies([copy('ACME-101', { active: true, lines: 6 })], {}))).toBeDefined();
  });

  it('say, for the context key, true with a file of a Sub-task that exists in the Reference and false with the rest', () => {
    expect(hasEditorCopies(view(copies([copy('ACME-101', { active: true, comparison: 'differs' })])))).toBe(true);
    expect(hasEditorCopies(view(copies([copy('ACME-101', { active: true, comparison: 'notInReference' })], 'none')))).toBe(false);
    expect(hasEditorCopies(view(copies([copy('ACME-101')], { active: true })))).toBe(false);
    expect(hasEditorCopies(view(undefined))).toBe(false);
  });
});

describe('buildCopiesView, for invoice.tsx of the extra worktree of ACME-101 open', () => {
  const EXTRA = `${ROOT}/${EXTRA_WORKTREE_101.path}`;
  const OTHER = `${STORIES}/ACME-100/ACME-102/web-app`;
  /** The example workspace with the worktree of web-app in ACME-101, an extra next to billing-api, and one of web-app in ACME-102, each with invoice.tsx, and the Reference of web-app with it too. */
  async function invoiceCopies(): Promise<FileCopies | undefined> {
    const disk = createExampleDisk(ROOT, { [`${EXTRA}/src/invoice.tsx`]: 'a', [`${OTHER}/src/invoice.tsx`]: 'a', [`${ROOT}/web-app/src/invoice.tsx`]: 'b' });
    const git = createExampleGit(ROOT, [...EXAMPLE_WORKTREES, EXTRA_WORKTREE_101, { ...EXTRA_WORKTREE_101, path: 'z-tickets/ACME-100/ACME-102/web-app' }]);
    const model = await readStoriesFolder(disk, git, ROOT, DEFAULT_STORIES_SETTINGS);
    const reference = { name: 'web-app', path: `${ROOT}/web-app`, branch: 'main', defaultBranch: 'main', shallow: false, reasons: [] };
    return readFileCopies(disk, model, [reference], { scheme: 'file', path: `${EXTRA}/src/invoice.tsx` });
  }

  it('says in web-app on the row of the file, and gives the copies 101/web-app, 102 and REF, in this order', async () => {
    const [file] = view(await invoiceCopies()).rows;
    expect(file?.description).toBe('in web-app');
    expect(file?.children.map((row) => [row.label, row.description])).toEqual([
      ['101/web-app', 'this tab · differs from REF'],
      ['102', 'differs from REF'],
      ['REF', 'main · up to date'],
    ]);
  });

  it('names the tab that compares the copy of the extra with the Reference invoice.tsx (REF ↔ 101/web-app), and the one of the primary of ACME-102 invoice.tsx (REF ↔ 102)', async () => {
    const rows = view(await invoiceCopies()).rows[0]?.children ?? [];
    expect(rows.map((row) => row.copy?.compare?.title)).toEqual(['invoice.tsx (REF ↔ 101/web-app)', 'invoice.tsx (REF ↔ 102)', undefined]);
  });
});
