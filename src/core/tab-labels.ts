import { copyNameOf } from './copy-name.ts';
import { planEntries, type EntriesPlan } from './entries-plan.ts';
import type { ReferenceFindings } from './reference-repos.ts';
import { worktreesOf, type StoriesModel } from './stories.ts';

/** The setting that holds the label entries; the notices name it in the output channel. */
export const LABEL_PATTERNS_SETTING = 'workbench.editor.customLabels.patterns';

/** What the plan of the label entries starts from. */
export interface TabLabelsInput {
  /** What the last reading of the Stories folder found; undefined when it failed or has not happened: the entries of the worktrees stay as they are. */
  model: StoriesModel | undefined;
  /** What the last reading of the Reference list found; undefined while it has not been read: the entries of the Reference stay as they are. */
  references: ReferenceFindings | undefined;
  /** The name of the first folder of the workspace, which a relative pattern starts with. */
  workspaceName: string;
  /** The value of `ticketree.storiesFolder`. */
  storiesFolder: string;
  /** The value of the setting at the level of the workspace, as it is; undefined when the workspace does not set it. */
  current: unknown;
  /** The entries the extension wrote and has not seen changed: the pattern and the value it wrote. */
  registered: ReadonlyMap<string, string>;
}

/** What to write, and whether it is worth writing. */
export interface TabLabelsPlan {
  /** The new value of the setting at the level of the workspace; undefined when no entry is left, which clears the setting. Only to be written when `settingsChanged`. */
  patterns: Record<string, unknown> | undefined;
  /** The entries of the extension after the reading. */
  registry: Map<string, string>;
  settingsChanged: boolean;
  registryChanged: boolean;
}

function referencePattern(workspaceName: string, repo: string): string {
  return `${workspaceName}/${repo}/**`;
}

/**
 * Whether the pattern has the shape of the one of a Reference: the folder of the workspace, one folder and everything below it. The
 * pattern of a worktree always has more folders, because it goes through the Stories folder, a Story and a Sub-task.
 */
function isReferenceShape(pattern: string): boolean {
  return /^[^/]+\/[^/]+\/\*\*$/.test(pattern);
}

/** The entry each worktree, the extras too, and each Reference should have: the pattern for every file inside it, and the label that gives, with the name of the copy for a worktree. */
function wantedEntries(input: TabLabelsInput): Map<string, string> {
  const wanted = new Map<string, string>();
  for (const story of input.model?.stories ?? []) {
    for (const subtask of story.subtasks) {
      for (const worktree of worktreesOf(subtask)) {
        const pattern = `${input.workspaceName}/${input.storiesFolder}/${story.key.key}/${subtask.key.key}/${worktree.name}/**`;
        wanted.set(pattern, `\${filename}.\${extname} · ${copyNameOf(subtask, worktree)}`);
      }
    }
  }
  for (const repo of input.references?.repos ?? []) {
    wanted.set(referencePattern(input.workspaceName, repo), `\${filename}.\${extname} · REF/${repo}`);
  }
  return wanted;
}

/**
 * The label entries after this reading. An entry is the extension's only while the setting has the value the extension wrote; one
 * changed by hand becomes the user's and is forgotten, and the user's entries, even for the folder of a worktree or a Reference, are
 * never touched. A part that was not read, the Stories folder or a Reference, keeps the entries it had.
 */
export function planTabLabels(input: TabLabelsInput): TabLabelsPlan {
  const failed = new Set((input.references?.failed ?? []).map((repo) => referencePattern(input.workspaceName, repo)));
  const { entries, ...rest }: EntriesPlan<string> = planEntries({
    current: input.current,
    registered: input.registered,
    wanted: wantedEntries(input),
    unread: (pattern) => (isReferenceShape(pattern) ? input.references === undefined || failed.has(pattern) : input.model === undefined),
  });
  return { patterns: entries, ...rest };
}
