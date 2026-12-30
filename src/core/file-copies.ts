import { ownerOfFile, type FileAddress } from './file-identity.ts';
import { pathFailureLine } from './output-lines.ts';
import type { BytesReading, DiskPort } from './ports.ts';
import type { ReferenceClone } from './reference-view.ts';
import { worktreesOf, type StoriesModel, type Story, type Subtask, type Worktree } from './stories.ts';

/** What a copy of a Sub-task is against the copy of the Reference. */
export type Comparison = 'same' | 'differs' | 'notInReference';

/** The copy of the file in the worktree of a Sub-task. */
export interface SubtaskCopy {
  story: Story;
  subtask: Subtask;
  /** The worktree that holds the copy: the primary of the Sub-task or an extra. */
  worktree: Worktree;
  /** The absolute path of the copy. */
  path: string;
  /** The copy is the file of the active tab. */
  active: boolean;
  /** Undefined when there is nothing to compare with: the repo has no Reference, or one of the two copies could not be read. */
  comparison: Comparison | undefined;
  /** The lines of the copy as an editor counts them; undefined when the copy could not be read. */
  lineCount: number | undefined;
}

/** The copy of the file in the Reference. */
export interface ReferenceCopy {
  reference: ReferenceClone;
  /** The absolute path of the copy. */
  path: string;
  /** The copy is the file of the active tab. */
  active: boolean;
  /** The lines of the copy as an editor counts them; undefined when the copy could not be read. */
  lineCount: number | undefined;
}

/** The copies of the file of the active tab, as facts: nothing here says what to show or in which order. */
export interface FileCopies {
  /** The name of the repo, which is the name of the folder of its worktrees and of its Reference. */
  repo: string;
  /** The path of the file relative to the repo, the same in every copy. */
  path: string;
  /** The absolute path of the file of the active tab. */
  file: string;
  /** The worktrees of the repo that have the file, primary or extra. */
  subtasks: SubtaskCopy[];
  /** Undefined when the repo has no Reference that git confirmed, or the Reference does not have the file. */
  reference: ReferenceCopy | undefined;
  /** One line for the output channel, `{path}: {first line of the error}`, for each copy that exists and could not be read (DESIGN.md C11). */
  failures: string[];
}

/**
 * The lines of a text as the editor of VS Code counts them: one more than the line breaks (CRLF, LF or a lone CR, each one a break), so a text that ends with
 * a line break has an empty last line, and an empty file has one line.
 */
function countLines(bytes: Uint8Array): number {
  let lines = 1;
  bytes.forEach((byte, index) => {
    if (byte === 0x0a || (byte === 0x0d && bytes[index + 1] !== 0x0a)) lines += 1;
  });
  return lines;
}

const linesOf = (reading: BytesReading | undefined): number | undefined => (reading?.kind === 'bytes' ? countLines(reading.bytes) : undefined);

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

/** The repo and the path inside it of a file that belongs to someone; undefined for a file of nobody. */
function locate(model: StoriesModel, address: FileAddress, references: readonly ReferenceClone[]): { repo: string; path: string } | undefined {
  const owner = ownerOfFile(model, address, references);
  if (owner.kind === 'none') return undefined;
  const folder = owner.kind === 'subtask' ? owner.worktree : owner.reference;
  return { repo: folder.name, path: address.path.slice(folder.path.length + 1) };
}

/**
 * The copies of the file of the active tab: the same path, relative to the repo, in each worktree with the name of the repo and in the Reference
 * with that name, if git confirmed it as a clone (`references`). A copy where the file is not there is not a copy. The content of each copy is
 * read as bytes, and the copy of a Sub-task is compared with the Reference byte by byte, with what is saved on the disk. Undefined for a file of nobody, and for no file at all.
 */
export async function readFileCopies(disk: DiskPort, model: StoriesModel, references: readonly ReferenceClone[], address: FileAddress | undefined): Promise<FileCopies | undefined> {
  if (address === undefined) return undefined;
  const found = locate(model, address, references);
  if (found === undefined) return undefined;
  const { repo, path } = found;

  const reference = references.find((clone) => clone.name === repo);
  const referencePath = reference && `${reference.path}/${path}`;
  const referenceReading: BytesReading | undefined = referencePath === undefined ? undefined : await disk.tryReadBytes(referencePath);

  const failures: string[] = [];
  if (referencePath !== undefined && referenceReading?.kind === 'failed') failures.push(pathFailureLine(referencePath, referenceReading.detail));

  const subtasks: SubtaskCopy[] = [];
  for (const story of model.stories) {
    for (const subtask of story.subtasks) {
      // A Sub-task has one worktree of a repo at most: its primary or one of its extras.
      const worktree = worktreesOf(subtask).find(({ name }) => name === repo);
      if (worktree === undefined) continue;
      const copyPath = `${worktree.path}/${path}`;
      const reading = await disk.tryReadBytes(copyPath);
      if (reading.kind === 'missing') continue;
      if (reading.kind === 'failed') failures.push(pathFailureLine(copyPath, reading.detail));
      let comparison: Comparison | undefined;
      if (referenceReading?.kind === 'missing') comparison = 'notInReference';
      else if (referenceReading?.kind === 'bytes' && reading.kind === 'bytes') comparison = sameBytes(reading.bytes, referenceReading.bytes) ? 'same' : 'differs';
      subtasks.push({ story, subtask, worktree, path: copyPath, active: copyPath === address.path, comparison, lineCount: linesOf(reading) });
    }
  }

  return {
    repo,
    path,
    file: address.path,
    subtasks,
    failures,
    reference: reference && referencePath !== undefined && referenceReading?.kind !== 'missing' ? { reference, path: referencePath, active: referencePath === address.path, lineCount: linesOf(referenceReading) } : undefined,
  };
}
