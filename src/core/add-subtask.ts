import { readTypedKey, storyOfSubtask } from './add-story.ts';
import { firstLineOf, firstLineOfFailure } from './first-line.ts';
import { isGitBranchName } from './git-branch-name.ts';
import { compareNames, parseIssueKey } from './issue-key.ts';
import { withoutSecret } from './no-access.ts';
import { pathFailureLine } from './output-lines.ts';
import type { DiskPort, GhPort } from './ports.ts';
import { readPrBranches, savePrBranch, takeBackPrBranch, type PrBranch } from './pr-branches.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/** The command of the button `Add existing Sub-task…` of the row `story`, which stays out of the command palette (DESIGN.md C3 and C4). */
export const ADD_EXISTING_SUBTASK = { command: 'ticketree.addExistingSubtask', title: 'Add existing Sub-task…' } as const;

/** The box of `Add existing Sub-task…` for the Story of this whole key (DESIGN.md C12): it opens empty, with no placeholder. */
export function addSubtaskBox(storyKey: string): { title: string; prompt: string; value: string } {
  return { title: `Add existing Sub-task to ${parseIssueKey(storyKey)?.shortKey ?? storyKey}`, prompt: 'Sub-task key, pull request URL or branch', value: '' };
}

/**
 * What the text typed in the box comes to: nothing (empty or only spaces), a text the box refuses, the key, without the spaces around it and in capitals, the address of
 * a pull request, without what comes after its number, with the name of its repo and its number, or a branch, by its address with the name of its repo or by its name alone with
 * no repo, and the key in its name, in capitals, or undefined when it has none.
 */
export type SubtaskEntry =
  | { kind: 'empty' }
  | { kind: 'invalid' }
  | { kind: 'key'; key: string }
  | { kind: 'pr'; url: string; repo: string; number: number }
  | { kind: 'branch'; repo: string | undefined; branch: string; key: string | undefined };

/**
 * The address of a pull request on any site: `http://` or `https://`, whose capitals do not count, then `/{owner}/{repo}/pull/{number}`, and after the number nothing, or
 * `/`, `?` or `#` and anything, as an address copied from the browser has (`/files`, `#issuecomment-12`, `?w=1`).
 */
const PR_ADDRESS = /^([Hh][Tt][Tt][Pp][Ss]?):\/\/([^/\s]+\/[^/?#\s]+\/([^/?#\s]+)\/pull\/(\d+))(?:[/?#].*)?$/;

/**
 * The address of a branch on any site: `http://` or `https://`, whose capitals do not count, then `/{owner}/{repo}/tree/{branch}`, where the branch is all that comes after
 * `tree/` up to a `?` or a `#`, which end it with what follows them. Whether that is a branch is for `branchOfAddress`.
 */
const BRANCH_ADDRESS = /^[Hh][Tt][Tt][Pp][Ss]?:\/\/[^/\s]+\/[^/?#\s]+\/([^/?#\s]+)\/tree\/([^?#\s]*)(?:[?#].*)?$/;

/** The branch an address names: what comes after `tree/` without one slash at its end and with the codes `%XX` read, or undefined when git does not take that as a branch name. */
function branchOfAddress(path: string): string | undefined {
  let name: string;
  try {
    name = decodeURIComponent(path.endsWith('/') ? path.slice(0, -1) : path);
  } catch {
    // A code that is not a letter in UTF-8 (`%ZZ`, `%FF`) is no name.
    return undefined;
  }
  return isGitBranchName(name) ? name : undefined;
}

/**
 * Reads the text typed in the box of `Add existing Sub-task…`: ` acme-302 ` is the key `ACME-302`, `https://github.example/acme/web-app/pull/58/files` the pull request #58 of
 * `web-app`, and `https://github.example/acme/billing-api/tree/ACME-302-export-totals` the branch `ACME-302-export-totals` of `billing-api`, with the key `ACME-302`. The order is
 * the address of a pull request, the address of a branch, the key, the name of a branch (`acme-302-export`, in the capitals typed, with the key `ACME-302` and no repo); the rest
 * is invalid.
 */
export function readSubtaskEntry(text: string): SubtaskEntry {
  const address = PR_ADDRESS.exec(text.trim());
  if (address !== null) {
    const [, scheme = '', rest = '', repo = '', digits = ''] = address;
    // The scheme goes in small letters, as gh and every browser write it.
    return { kind: 'pr', url: `${scheme.toLowerCase()}://${rest}`, repo, number: Number(digits) };
  }
  const onBranch = BRANCH_ADDRESS.exec(text.trim());
  if (onBranch !== null) {
    const [, repo = '', path = ''] = onBranch;
    const branch = branchOfAddress(path);
    return branch === undefined ? { kind: 'invalid' } : { kind: 'branch', repo, branch, key: prSubtaskKey(branch, '') };
  }
  const typed = readTypedKey(text);
  if (typed.kind !== 'notAKey') return typed;
  const name = text.trim();
  // An address with no `http://` nor `https://` is still no name: it would be a branch of folders called `pull` or `tree`, or one whose first folder, with a dot, looks like a site
  // (`github.example/acme/web-app`, `v1.2/fix`). A dot after the first folder, or a name with no slash (`release-1.2`), is a branch.
  if (/\/(?:pull|tree)\//.test(name) || looksLikeSite(name) || !isGitBranchName(name)) return { kind: 'invalid' };
  return { kind: 'branch', repo: undefined, branch: name, key: prSubtaskKey(name, '') };
}

/** Whether the text has a slash and a dot before the first one, as a site has. */
function looksLikeSite(name: string): boolean {
  const slash = name.indexOf('/');
  return slash > 0 && name.slice(0, slash).includes('.');
}

/** The first issue key in a text, read whatever its capitals: `acme-201` in `acme-201-invoice-filters`. */
const KEY_IN_TEXT = /[A-Za-z][A-Za-z0-9]*-\d+/;

/**
 * The key of the Sub-task of a pull request or of a branch, in capitals: the first key in the name of the branch, or else the first one in the title (empty for a branch with no pull request), or undefined when neither has one.
 * A branch with no real key but a word, a hyphen and a number (`fix-totals-2`) gives one (`TOTALS-2`): the new row shows it, and a wrong folder is removed by hand.
 */
export function prSubtaskKey(branch: string, title: string): string | undefined {
  return (KEY_IN_TEXT.exec(branch) ?? KEY_IN_TEXT.exec(title))?.[0].toUpperCase();
}

/**
 * What the boxes take and the extension registers: a key typed in the first box, the address of a pull request or of a branch typed there, or the key typed in the second box
 * for a pull request or a branch already read, with the repo and the branch to save.
 */
export type SubtaskChoice =
  | { kind: 'key'; key: string }
  | { kind: 'pr'; url: string; repo: string; number: number }
  | { kind: 'branch'; repo: string; branch: string; key: string | undefined }
  | { kind: 'prKey'; key: string; saved: PrBranch };

/** What is taken where a Sub-task would be registered, as known when the box opens. */
export interface SubtaskTaken {
  /** The whole key of each Story of the last reading of the tree. */
  storyKeys: readonly string[];
  /** The whole keys of the Sub-tasks of each Story of the last reading, by the whole key of the Story, in the order of the tree. */
  subtaskKeys: ReadonlyMap<string, readonly string[]>;
  /** The names of the folders of `Other folders` in the last reading, as on the disk. */
  otherFolders: readonly string[];
  /** The names of the folders inside the folder of the Story the box is for, as on the disk: a hidden one, whose issue file names another parent, is only seen here. */
  storyFolders: readonly string[];
}

/** Why the key cannot be registered in this Story, or undefined when it can: the first rule that holds, in the order of DESIGN.md C12. Capitals do not count. */
export function subtaskKeyError(key: string, storyKey: string, taken: SubtaskTaken): string | undefined {
  const same = (name: string): boolean => name.toUpperCase() === key;
  if (same(storyKey)) return `${key} is the Story itself.`;
  if (taken.subtaskKeys.get(storyKey)?.some(same) === true) return `${key} is already in this Story.`;
  const otherStory = storyOfSubtask(key, taken.subtaskKeys);
  if (otherStory !== undefined) return `${key} is already in Story ${parseIssueKey(otherStory)?.shortKey ?? otherStory}.`;
  if (taken.storyKeys.some(same)) return `${key} is a Story.`;
  if (taken.otherFolders.some(same)) return `${key} already exists in Other folders.`;
  if (taken.storyFolders.some(same)) return `${key} already has a folder in this Story.`;
  return undefined;
}

/** What the last reading of the tree knows is taken: all of `SubtaskTaken` but the folders inside the Story, which are listed when the box opens. */
export type LastReadingTaken = Omit<SubtaskTaken, 'storyFolders'>;

/**
 * What is taken where a Sub-task of this Story would be registered: the last reading of the tree, and the folders inside the folder of the Story, listed now. A listing
 * that fails leaves the last reading alone to refuse by, and hands back the line for the output channel: the creation still fails on a name already there.
 */
export async function readSubtaskTaken(disk: DiskPort, storiesRoot: string, storyKey: string, last: LastReadingTaken): Promise<{ taken: SubtaskTaken; outputLine: string | undefined }> {
  const path = `${storiesRoot}/${storyKey}`;
  return disk.list(path).then(
    (entries) => ({ taken: { ...last, storyFolders: entries.filter((entry) => entry.kind === 'directory').map((entry) => entry.name) }, outputLine: undefined }),
    (error: unknown) => ({ taken: { ...last, storyFolders: [] }, outputLine: pathFailureLine(path, firstLineOf(error)) }),
  );
}

/** Why the box of `Add existing Sub-task…` refuses this text, or undefined when it takes it. Nothing typed is taken: it closes the box as Esc does. */
export function addSubtaskError(text: string, storyKey: string, taken: SubtaskTaken): string | undefined {
  const entry = readSubtaskEntry(text);
  if (entry.kind === 'invalid') return 'Type an issue key, a pull request URL or a branch.';
  // The key of a branch is known as soon as it is read, so it is refused here, before any second box.
  const key = entry.kind === 'key' || entry.kind === 'branch' ? entry.key : undefined;
  return key === undefined ? undefined : subtaskKeyError(key, storyKey, taken);
}

/** A branch typed by its name alone, which has no repo yet: the picker of the repo comes next, and `branchInRepo` makes it what is registered. */
export interface BranchToPlace {
  kind: 'pickRepo';
  branch: string;
  key: string | undefined;
}

/** What to register for the answer of the box, or undefined to register nothing: Esc (undefined), nothing typed, or a text the box refuses. A name alone asks its repo first. */
export function subtaskToAdd(answer: string | undefined): SubtaskChoice | BranchToPlace | undefined {
  if (answer === undefined) return undefined;
  const entry = readSubtaskEntry(answer);
  if (entry.kind === 'key') return { kind: 'key', key: entry.key };
  if (entry.kind === 'pr') return entry;
  if (entry.kind !== 'branch') return undefined;
  const { repo, branch, key } = entry;
  return repo === undefined ? { kind: 'pickRepo', branch, key } : { kind: 'branch', repo, branch, key };
}

/** The picker of the repo of a branch typed by its name alone (DESIGN.md C12): its title and help text, and an item for each repo of the Reference list, with no description. */
export function branchRepoStep(storyKey: string, branch: string, repos: readonly string[]): { title: string; help: string; options: { label: string; description: string }[] } {
  const options = [...repos].sort(compareNames).map((label) => ({ label, description: '' }));
  return { title: addSubtaskBox(storyKey).title, help: `Pick the repo of ${branch}`, options };
}

/** The branch typed by its name alone, in the repo chosen: what the address of that branch gives. */
export function branchInRepo(place: BranchToPlace, repo: string): SubtaskChoice {
  return { kind: 'branch', repo, branch: place.branch, key: place.key };
}

/** The second box of `Add existing Sub-task…` (DESIGN.md C12), for a pull request with no key in its branch nor in its title: the same title as the first, empty. */
export function prKeyBox(storyKey: string, prNumber: number): { title: string; prompt: string; value: string } {
  return { ...addSubtaskBox(storyKey), prompt: `No issue key in pull request #${prNumber}. Type the Sub-task key.` };
}

/** The second box of `Add existing Sub-task…` (DESIGN.md C12), for a branch with no key in its name: the same title as the first, empty. */
export function branchKeyBox(storyKey: string, branch: string): { title: string; prompt: string; value: string } {
  return { ...addSubtaskBox(storyKey), prompt: `No issue key in branch ${branch}. Type the Sub-task key.` };
}

/** Why the second box refuses this text, or undefined when it takes it: a text that is no key, or a key taken, as the first box says. Nothing typed closes it as Esc does. */
export function prKeyError(text: string, storyKey: string, taken: SubtaskTaken): string | undefined {
  const typed = readTypedKey(text);
  if (typed.kind === 'notAKey') return 'Enter an issue key, like ACME-123.';
  return typed.kind === 'key' ? subtaskKeyError(typed.key, storyKey, taken) : undefined;
}

/** What to register for the answer of the second box, with the repo and the branch of the pull request, or undefined to register nothing: Esc, nothing typed, or no key. */
export function prKeyToAdd(answer: string | undefined, saved: PrBranch): SubtaskChoice | undefined {
  if (answer === undefined) return undefined;
  const typed = readTypedKey(answer);
  return typed.kind === 'key' ? { kind: 'prKey', key: typed.key, saved } : undefined;
}

/**
 * What registering a Sub-task came to: its folder created; the notice to show, with its button (DESIGN.md C11); the key of the pull request refused, in a notice with no
 * button; or the second box to ask the key in, for the pull request or the branch with no key, whose repo and branch are saved with it.
 */
export type AddSubtaskResult =
  | { kind: 'created'; key: string }
  | { kind: 'warning'; warning: Warning }
  | { kind: 'refused'; text: string }
  | { kind: 'askKey'; box: { title: string; prompt: string; value: string }; saved: PrBranch };

/** What registering a Sub-task works with. `gh` is only read, and not at all for a key or a branch. */
export interface AddSubtaskPorts {
  disk: DiskPort;
  gh: GhPort;
  /** Runs the reading of a pull request with the bar of progress of the view Stories on, from before it starts to its end, and gives back what the reading gives. */
  whileReading<T>(read: () => Promise<T>): Promise<T>;
}

/**
 * Registers the Sub-task in the Story, in this order, and stops at the first step that fails, so nothing half done is left. By a key: creates its empty folder inside the
 * folder of the Story. By the address of a pull request: reads the saved file, and one that cannot be read stops everything before gh is asked; reads the pull request with
 * gh; takes the key from its branch or its title, or asks it; refuses a key that is taken; saves the repo of the address and the branch gh gives; creates the folder, and
 * takes the entry out of the file again when the folder fails. A name already there fails the folder, and so does a folder of the Story that is gone: it is never created again.
 * By the address of a branch: the same, with no gh and no bar of progress, because nothing is read: the repo and the branch are the address's, and the key is the one in the name
 * of the branch, already refused by the box when taken, or else asked in the second box.
 */
export async function addExistingSubtask(ports: AddSubtaskPorts, storiesRoot: string, storyKey: string, choice: SubtaskChoice, taken: SubtaskTaken): Promise<AddSubtaskResult> {
  if (choice.kind === 'key') return createSubtaskFolder(ports.disk, storiesRoot, storyKey, choice.key);
  if (choice.kind === 'prKey') return saveAndCreate(ports.disk, storiesRoot, storyKey, choice.key, choice.saved);
  const file = await readPrBranches(ports.disk, storiesRoot);
  if (file.kind === 'unreadable') return { kind: 'warning', warning: file.warning };
  if (choice.kind === 'branch') {
    const saved: PrBranch = { repo: choice.repo, branch: choice.branch };
    if (choice.key === undefined) return { kind: 'askKey', box: branchKeyBox(storyKey, choice.branch), saved };
    return saveAndCreate(ports.disk, storiesRoot, storyKey, choice.key, saved);
  }
  const reading = await ports.whileReading(() => ports.gh.readPr(storiesRoot, choice.url));
  if (reading.kind === 'failed') {
    const outputLine = pathFailureLine(withoutSecret(choice.url), firstLineOfFailure(reading.detail));
    return { kind: 'warning', warning: { text: 'Cannot read that pull request: no access.', button: SHOW_OUTPUT, outputLine } };
  }
  const saved: PrBranch = reading.pr.fork ? { repo: choice.repo, branch: reading.pr.branch, fork: true } : { repo: choice.repo, branch: reading.pr.branch };
  const key = prSubtaskKey(reading.pr.branch, reading.pr.title);
  if (key === undefined) return { kind: 'askKey', box: prKeyBox(storyKey, reading.pr.number), saved };
  const refusal = subtaskKeyError(key, storyKey, taken);
  if (refusal !== undefined) return { kind: 'refused', text: refusal };
  return saveAndCreate(ports.disk, storiesRoot, storyKey, key, saved);
}

/** Saves the repo and the branch of the Sub-task, then creates its folder; a folder that fails takes the entry out again, and a taking out that fails adds its line. */
async function saveAndCreate(disk: DiskPort, storiesRoot: string, storyKey: string, key: string, saved: PrBranch): Promise<AddSubtaskResult> {
  const saving = await savePrBranch(disk, storiesRoot, key, saved);
  if (saving.kind === 'failed') return { kind: 'warning', warning: saving.warning };
  const created = await createSubtaskFolder(disk, storiesRoot, storyKey, key);
  if (created.kind !== 'warning') return created;
  const takeBackLine = await takeBackPrBranch(disk, storiesRoot, key, saving.previous);
  return takeBackLine === undefined ? created : { kind: 'warning', warning: { ...created.warning, moreOutputLines: [takeBackLine] } };
}

/** Creates the empty folder of the Sub-task inside the folder of the Story, which is never created again. */
async function createSubtaskFolder(disk: DiskPort, storiesRoot: string, storyKey: string, key: string): Promise<AddSubtaskResult> {
  const path = `${storiesRoot}/${storyKey}/${key}`;
  return disk.createFolder(path, { parents: false }).then(
    (): AddSubtaskResult => ({ kind: 'created', key }),
    (error: unknown): AddSubtaskResult => ({
      kind: 'warning',
      warning: { text: `Could not create the folder of ${key}.`, button: SHOW_OUTPUT, outputLine: pathFailureLine(path, firstLineOf(error)) },
    }),
  );
}
