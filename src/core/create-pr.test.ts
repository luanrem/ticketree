import { describe, expect, it } from 'vitest';
import { createPr, createPrAddress, createPrRefused, type CreatePrPorts, type CreatePrTarget } from './create-pr.ts';
import type { RepoUrlReading, WorktreeStatus } from './ports.ts';
import type { WorktreeState } from './worktree-state.ts';

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

/** The worktree of ACME-202, on its branch, already on the remote and level with it. */
function status(changes: Partial<Read> = {}): WorktreeStatus {
  return {
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-202-filter-types' },
    defaultBranch: 'main',
    commit: '2b9c4e7a1d3f5b8c0e2a4d6f8b1c3e5a7d9f0b21',
    defaultCommit: '7e3f5a1b2c4d6e8f0a9b1c3d5e7f2a4b6c8d0e02',
    behindDefault: 0,
    behindRemote: 0,
    unpushed: 0,
    localOnly: false,
    localChanges: [],
    shallow: false,
    merging: false,
    huskyCommitted: false,
    huskyGenerated: false,
    hooksPath: undefined,
    lockfiles: [],
    dependenciesCommitted: false,
    ...changes,
  };
}

const TARGET: CreatePrTarget = { worktree: '/workspace/z-tickets/ACME-200/ACME-202/shared-types', repo: 'shared-types', shortKey: '202' };
const REPO_URL = 'https://github.example/acme/shared-types';

describe('the address of the page that creates the pull request of a branch', () => {
  it('is the page that compares the branch, with the default branch as the base', () => {
    expect(createPrAddress(REPO_URL, 'ACME-202-filter-types')).toBe('https://github.example/acme/shared-types/compare/ACME-202-filter-types?expand=1');
  });

  it('keeps the slashes of a branch with slashes and encodes the rest of each of its parts', () => {
    expect(createPrAddress(REPO_URL, 'feature/ACME-202 filter#types?')).toBe('https://github.example/acme/shared-types/compare/feature/ACME-202%20filter%23types%3F?expand=1');
  });
});

describe('the error notice of a Create PR that could not open the page', () => {
  it('says the repo and the short key, with Show output, and writes the folder and the first line of the error to the output channel', () => {
    expect(createPrRefused(TARGET, 'HTTP 404: Not Found\nsecond line')).toEqual({
      text: 'Could not open the page to create the PR in shared-types (202).',
      button: 'Show output',
      outputLine: '/workspace/z-tickets/ACME-200/ACME-202/shared-types: HTTP 404: Not Found',
    });
  });

  it('leaves the user and the password of an address out of the line of the channel', () => {
    expect(createPrRefused(TARGET, 'could not read https://user:s3cret@github.example/acme/shared-types').outputLine).toBe(`${TARGET.worktree}: could not read https://github.example/acme/shared-types`);
  });
});

/** The ports of a Create PR with the worktree read as `reading`, a gh that answers `repoUrl` and a VS Code that answers `open`, which records what it is asked. */
function imitated(
  options: { reading?: WorktreeStatus | undefined; repoUrl?: RepoUrlReading | Error; open?: boolean | Error } = {},
): { ports: CreatePrPorts; asked: string[]; opened: string[]; marked: string[] } {
  const asked: string[] = [];
  const opened: string[] = [];
  const marked: string[] = [];
  const reading = 'reading' in options ? options.reading : status();
  const repoUrl = options.repoUrl ?? { kind: 'url', url: REPO_URL };
  const open = options.open ?? true;
  const ports: CreatePrPorts = {
    gh: {
      repoUrl(worktree) {
        asked.push(worktree);
        return repoUrl instanceof Error ? Promise.reject(repoUrl) : Promise.resolve(repoUrl);
      },
    },
    read: () => Promise.resolve(reading === undefined ? undefined : ({ status: reading, preview: undefined } satisfies WorktreeState)),
    openExternal(address) {
      opened.push(address);
      return open instanceof Error ? Promise.reject(open) : Promise.resolve(open);
    },
    awaiting: { pageOpened: (worktree) => void marked.push(worktree) },
  };
  return { ports, asked, opened, marked };
}

describe('the Create PR, in order', () => {
  it('asks gh for the address of the repo in the folder of the worktree and opens the page of the branch', async () => {
    const { ports, asked, opened } = imitated();
    expect(await createPr(ports, TARGET)).toBeUndefined();
    expect(asked).toEqual([TARGET.worktree]);
    expect(opened).toEqual(['https://github.example/acme/shared-types/compare/ACME-202-filter-types?expand=1']);
  });

  it('opens the page of a branch with commits not on the remote yet, which the next Push sends', async () => {
    const { ports, opened } = imitated({ reading: status({ unpushed: 1 }) });
    expect(await createPr(ports, TARGET)).toBeUndefined();
    expect(opened).toEqual(['https://github.example/acme/shared-types/compare/ACME-202-filter-types?expand=1']);
  });

  it('opens the page of the branch the worktree is on by the new reading, and not the one of the row', async () => {
    const { ports, opened } = imitated({ reading: status({ branch: { kind: 'branch', name: 'ACME-203-other' } }) });
    await createPr(ports, TARGET);
    expect(opened).toEqual(['https://github.example/acme/shared-types/compare/ACME-203-other?expand=1']);
  });

  it('says Push the branch first, and does not ask gh or open anything, for a branch that is not on the remote', async () => {
    const { ports, asked, opened } = imitated({ reading: status({ localOnly: true, unpushed: 2 }) });
    expect(await createPr(ports, TARGET)).toEqual({ text: 'Push the branch first.' });
    expect(asked).toEqual([]);
    expect(opened).toEqual([]);
  });

  it.each<[string, WorktreeStatus | undefined]>([
    ['a detached HEAD', status({ branch: { kind: 'detachedHead' } })],
    ['a reading that failed', { kind: 'failed', detail: 'fatal: not a git repository' }],
    ['a worktree that is not there any more', undefined],
  ])('does nothing, with no notice, for %s', async (_name, reading) => {
    const { ports, asked, opened } = imitated({ reading });
    expect(await createPr(ports, TARGET)).toBeUndefined();
    expect(asked).toEqual([]);
    expect(opened).toEqual([]);
  });

  it('gives the error notice, and opens nothing, when gh does not say the address of the repo', async () => {
    const { ports, opened } = imitated({ repoUrl: { kind: 'failed', detail: 'gh is not installed' } });
    expect(await createPr(ports, TARGET)).toEqual({
      text: 'Could not open the page to create the PR in shared-types (202).',
      button: 'Show output',
      outputLine: `${TARGET.worktree}: gh is not installed`,
    });
    expect(opened).toEqual([]);
  });

  it('gives the error notice, with the first line of the error, when gh throws', async () => {
    const { ports } = imitated({ repoUrl: new Error('spawn gh EACCES\nmore') });
    expect(await createPr(ports, TARGET)).toMatchObject({ text: 'Could not open the page to create the PR in shared-types (202).', outputLine: `${TARGET.worktree}: spawn gh EACCES` });
  });

  it('gives the error notice when VS Code rejects the request to open the page', async () => {
    const { ports, opened } = imitated({ open: new Error('No browser to open the page') });
    expect(await createPr(ports, TARGET)).toEqual({
      text: 'Could not open the page to create the PR in shared-types (202).',
      button: 'Show output',
      outputLine: `${TARGET.worktree}: No browser to open the page`,
    });
    expect(opened).toHaveLength(1);
  });

  it('gives nothing when VS Code answers false, which is the user refusing to open the site', async () => {
    const { ports, opened } = imitated({ open: false });
    expect(await createPr(ports, TARGET)).toBeUndefined();
    expect(opened).toHaveLength(1);
  });
});

describe('the mark of the worktree that awaits the pull request', () => {
  it('marks the worktree when VS Code opened the page', async () => {
    const { ports, marked } = imitated();
    await createPr(ports, TARGET);
    expect(marked).toEqual([TARGET.worktree]);
  });

  it('marks nothing when the user refused the question of VS Code about opening the site', async () => {
    const { ports, marked } = imitated({ open: false });
    await createPr(ports, TARGET);
    expect(marked).toEqual([]);
  });

  it('marks nothing when VS Code rejects the request to open the page', async () => {
    const { ports, marked } = imitated({ open: new Error('No browser to open the page') });
    await createPr(ports, TARGET);
    expect(marked).toEqual([]);
  });

  it('marks nothing when gh does not say the address of the repo', async () => {
    const { ports, marked } = imitated({ repoUrl: { kind: 'failed', detail: 'gh is not installed' } });
    await createPr(ports, TARGET);
    expect(marked).toEqual([]);
  });

  it('marks nothing for the notice Push the branch first', async () => {
    const { ports, marked } = imitated({ reading: status({ localOnly: true }) });
    await createPr(ports, TARGET);
    expect(marked).toEqual([]);
  });

  it('marks nothing for a worktree on no branch', async () => {
    const { ports, marked } = imitated({ reading: status({ branch: { kind: 'detachedHead' } }) });
    await createPr(ports, TARGET);
    expect(marked).toEqual([]);
  });
});
