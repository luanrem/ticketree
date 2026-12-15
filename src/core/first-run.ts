import { firstLineOfFailure } from './first-line.ts';
import { compareNames } from './issue-key.ts';
import { workspaceRootReadingFailureLine, workspaceSettingsFailureLine } from './output-lines.ts';
import type { ClaudeCliPort, DiskPort, GitPort } from './ports.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/** Where the workspaceState keeps that the First run of the workspace is done: `true` once its summary appeared. */
export const FIRST_RUN_DONE_KEY = 'ticketree.firstRunDone';

/** What the window knows when one of the three views becomes visible, or is visible as the extension turns on in a trusted workspace. */
export interface FirstRunMoment {
  workspaceOpen: boolean;
  /** Whether the workspaceState says it is done. */
  done: boolean;
  /** Whether this window already tried it, whatever the end: it tries again only in a new activation. */
  triedInThisWindow: boolean;
  /** Whether a view of Ticketree (`Where am I`, `Stories`, `Reference`) is visible. */
  viewVisible: boolean;
}

/** Whether the First run starts now: the first time a view of Ticketree is visible, with a folder open, once per window, and never again once done. */
export function firstRunStarts(moment: FirstRunMoment): boolean {
  return moment.workspaceOpen && moment.viewVisible && !moment.done && !moment.triedInThisWindow;
}

/** What the summary of the First run counts, after the answers. */
export interface FirstRunCounts {
  /** The Stories the Stories view shows, without `Other folders`. */
  stories: number;
  /** The names of the Reference list, the ones missing from the disk too. */
  referenceRepos: number;
  claudeCliFound: boolean;
}

/** The notice that ends the First run (DESIGN.md C11): the sentence and its one button. */
export interface FirstRunSummary {
  text: string;
  button: string;
}

/** What the button of the summary calls: the settings of VS Code, filtered on the ones of Ticketree. */
export const OPEN_SETTINGS = {
  command: 'workbench.action.openSettings',
  query: '@ext:luanrem.ticketree',
} as const;

function counted(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** The summary of the First run: one in the singular, zero and more in the plural, and the sentence of the Claude CLI only when it was not found. */
export function firstRunSummary(counts: FirstRunCounts): FirstRunSummary {
  const ready = `Ticketree is ready: ${counted(counts.stories, 'Story', 'Stories')}, ${counted(counts.referenceRepos, 'Reference repo', 'Reference repos')}.`;
  return { text: counts.claudeCliFound ? ready : `${ready} Claude CLI not found: sessions need it.`, button: 'Open settings' };
}

/** The picker of Reference repos (DESIGN.md C12): a picker of many items, each only the name of a repo, that clicking outside does not close. */
export interface ReferencePicker {
  title: string;
  help: string;
  /** The suggested repos, in order. */
  repos: string[];
  /** The repos it opens with checked. */
  checked: string[];
}

/** The error notice of a setting of the workspace that could not be saved (DESIGN.md C11). */
export function settingsSavingWarning(error: unknown): Warning {
  return { text: 'Could not save the workspace settings.', button: SHOW_OUTPUT, outputLine: workspaceSettingsFailureLine(firstLineOfFailure(error)) };
}

/** What the First run asks of the screen. The thin layer implements it with VS Code; the tests of the core script it. */
export interface FirstRunAsker {
  /** How many Stories the Stories view shows now, without `Other folders`. */
  storyCount(): Promise<number>;
  /** Shows the summary and resolves once it is on the screen, before the user closes it. */
  showSummary(summary: FirstRunSummary): Promise<void>;
  /** Shows the picker of Reference repos and resolves with the names checked when it is confirmed, none too, or undefined when it is closed with Esc. */
  pickReferenceRepos(picker: ReferencePicker): Promise<string[] | undefined>;
  /** Writes the Reference list in the settings of the workspace. A failure is thrown. */
  saveReferenceRepos(names: readonly string[]): Promise<void>;
  /** Shows an error notice and writes its line to the output channel. */
  showError(warning: Warning): void;
  /** Writes a line to the output channel, with no notice. */
  writeOutput(line: string): void;
}

/** What the First run starts from: the workspace root, the two settings as they were read, and what it asks of the outside world. */
export interface FirstRunInput {
  workspaceRoot: string;
  /** The value of `ticketree.storiesFolder`, relative to the workspace root, with `/` between the folders. */
  storiesFolder: string;
  /** The names of the Reference list. */
  referenceRepos: readonly string[];
  disk: DiskPort;
  git: GitPort;
  claudeCli: ClaudeCliPort;
  asker: FirstRunAsker;
}

/** How the First run ended: with the summary on the screen, so that it counts as done, or stopped before it, so that the next activation tries again. */
export type FirstRunEnd = 'summary' | 'stopped';

/** The title and the help text of the picker of Reference repos. */
export const REFERENCE_PICKER = { title: 'Choose Reference repos', help: 'Checked repos get a lock and follow their default branch' } as const;

/**
 * The step of the Reference list: with the list empty and clones to suggest, the picker, and the list it gives, saved. It answers the new list, or undefined when the workspace
 * root could not be listed, the user closed the picker with Esc or the list could not be saved, after its line or its error. With the list filled, or with no clone, the list
 * stays as it is. A folder git could not be asked about is a line of the output channel, and the step goes on without it.
 */
async function answerReferenceList(input: FirstRunInput): Promise<readonly string[] | undefined> {
  if (input.referenceRepos.length > 0) return input.referenceRepos;
  let suggested: ReferenceSuggestion;
  try {
    suggested = await suggestReferenceRepos(input);
  } catch (error) {
    input.asker.writeOutput(workspaceRootReadingFailureLine(input.workspaceRoot, firstLineOfFailure(error)));
    return undefined;
  }
  for (const line of suggested.diagnostics) input.asker.writeOutput(line);
  const suggestion = suggested.repos;
  if (suggestion.length === 0) return input.referenceRepos;
  const confirmed = await input.asker.pickReferenceRepos({ ...REFERENCE_PICKER, repos: suggestion, checked: checkedReferenceRepos(input.referenceRepos, suggestion) });
  if (confirmed === undefined) return undefined;
  const list = newReferenceList(input.referenceRepos, suggestion, confirmed);
  try {
    await input.asker.saveReferenceRepos(list);
  } catch (error) {
    input.asker.showError(settingsSavingWarning(error));
    return undefined;
  }
  return list;
}

/**
 * Runs the First run. Without the Stories folder it stops with nothing on the screen: the question for it comes later. With the Reference list empty it asks for it in the
 * picker, unless the workspace root has no clone. Once both are answered, the summary; Esc in the picker, or a list that cannot be saved, stops it with no summary.
 */
export async function runFirstRun(input: FirstRunInput): Promise<FirstRunEnd> {
  if (!(await input.disk.isDirectory(`${input.workspaceRoot}/${input.storiesFolder}`))) return 'stopped';
  const referenceRepos = await answerReferenceList(input);
  if (referenceRepos === undefined) return 'stopped';
  const stories = await input.asker.storyCount();
  const claudeCliFound = await input.claudeCli.isFound();
  await input.asker.showSummary(firstRunSummary({ stories, referenceRepos: referenceRepos.length, claudeCliFound }));
  return 'summary';
}

/** Where the suggestion of Reference repos looks: the workspace root, the Stories folder, which it leaves out, and the disk and git that tell the clones. */
export interface SuggestionInput {
  workspaceRoot: string;
  /** The value of `ticketree.storiesFolder`, relative to the workspace root, with `/` between the folders. */
  storiesFolder: string;
  disk: DiskPort;
  git: GitPort;
}

/** The suggestion of Reference repos, and what could not be asked of git on the way. */
export interface ReferenceSuggestion {
  /** In the order of the Explorer. */
  repos: string[];
  /** Lines for the output channel, `{path}: {problem}`, one for each folder git could not be asked about, in the order of the Explorer. */
  diagnostics: string[];
}

/**
 * The clones of the first level of the workspace root, in the order of the Explorer: the folders that git says are the root of a repo, as the Reference view tells a clone, a
 * loose worktree too. The folder that is or contains the Stories folder is left out, even when it is a repo; a folder git could not be asked about counts as no clone, and has
 * its line. A workspace root that cannot be listed is thrown.
 */
export async function suggestReferenceRepos(input: SuggestionInput): Promise<ReferenceSuggestion> {
  const [storiesTop] = input.storiesFolder.split('/');
  const folders = (await input.disk.list(input.workspaceRoot))
    .filter((entry) => entry.kind === 'directory' && entry.name !== storiesTop)
    .map((entry) => entry.name)
    .sort(compareNames);
  const readings = await Promise.all(
    folders.map(async (name) => {
      const path = `${input.workspaceRoot}/${name}`;
      return { name, path, reading: await input.git.isWorktreeRoot(path) };
    }),
  );
  return {
    repos: readings.filter(({ reading }) => reading.root).map(({ name }) => name),
    diagnostics: readings.flatMap(({ path, reading }) => (reading.problem === undefined ? [] : [`${path}: ${reading.problem}`])),
  };
}

/** The repos the picker of Reference repos opens with checked: every suggested one when the list is empty, else the suggested ones the list has. */
export function checkedReferenceRepos(list: readonly string[], suggestion: readonly string[]): string[] {
  return list.length === 0 ? [...suggestion] : suggestion.filter((name) => list.includes(name));
}

/** The Reference list once the picker is confirmed: the names of the list that the picker did not show stay, and the confirmed ones come in, in alphabetical order, each once. */
export function newReferenceList(list: readonly string[], suggestion: readonly string[], confirmed: readonly string[]): string[] {
  return [...new Set([...list.filter((name) => !suggestion.includes(name)), ...confirmed])].sort(compareNames);
}
