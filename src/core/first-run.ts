import type { ClaudeCliPort, DiskPort } from './ports.ts';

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

/** What the First run asks of the screen. The thin layer implements it with VS Code; the tests of the core script it. */
export interface FirstRunAsker {
  /** How many Stories the Stories view shows now, without `Other folders`. */
  storyCount(): Promise<number>;
  /** Shows the summary and resolves once it is on the screen, before the user closes it. */
  showSummary(summary: FirstRunSummary): Promise<void>;
}

/** What the First run starts from: the workspace root, the two settings as they were read, and what it asks of the outside world. */
export interface FirstRunInput {
  workspaceRoot: string;
  /** The value of `ticketree.storiesFolder`, relative to the workspace root, with `/` between the folders. */
  storiesFolder: string;
  /** The names of the Reference list. */
  referenceRepos: readonly string[];
  disk: DiskPort;
  claudeCli: ClaudeCliPort;
  asker: FirstRunAsker;
}

/** How the First run ended: with the summary on the screen, so that it counts as done, or stopped before it, so that the next activation tries again. */
export type FirstRunEnd = 'summary' | 'stopped';

/**
 * Runs the First run. A workspace that has its Stories folder and a Reference list gets only the summary. Without the folder, or with the list empty, it stops
 * with nothing on the screen: the questions for those come later.
 */
export async function runFirstRun(input: FirstRunInput): Promise<FirstRunEnd> {
  if (!(await input.disk.isDirectory(`${input.workspaceRoot}/${input.storiesFolder}`))) return 'stopped';
  if (input.referenceRepos.length === 0) return 'stopped';
  const stories = await input.asker.storyCount();
  const claudeCliFound = await input.claudeCli.isFound();
  await input.asker.showSummary(firstRunSummary({ stories, referenceRepos: input.referenceRepos.length, claudeCliFound }));
  return 'summary';
}
