import { describe, expect, it } from 'vitest';
import { installCommandAtClick, installCommandOf, installUnavailableLine, runInstall, type InstallTarget } from './install.ts';
import type { InstallPort, InstallResult, WorktreeStatus } from './ports.ts';

describe('the install command of a repo', () => {
  it.each<[string, string[], string]>([
    ['billing-api, with yarn.lock', ['yarn.lock'], 'yarn install --frozen-lockfile'],
    ['web-app, with package-lock.json', ['package-lock.json'], 'npm ci'],
    ['shared-types, with pnpm-lock.yaml', ['pnpm-lock.yaml'], 'pnpm install --frozen-lockfile'],
    ['a repo with yarn.lock and package-lock.json together', ['package-lock.json', 'yarn.lock'], 'yarn install --frozen-lockfile'],
    ['a repo with pnpm-lock.yaml and yarn.lock together', ['yarn.lock', 'pnpm-lock.yaml'], 'pnpm install --frozen-lockfile'],
    ['a repo with the three lockfiles', ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml'], 'pnpm install --frozen-lockfile'],
  ])('is chosen by the lockfile at the root of the worktree for %s', (_name, lockfiles, command) => {
    expect(installCommandOf({ lockfiles })).toEqual({ kind: 'command', command });
  });

  it('is none, with no install command as the reason, in a repo with no lockfile', () => {
    expect(installCommandOf({ lockfiles: [] })).toEqual({ kind: 'unavailable', reason: 'none' });
  });
});

describe('the install command at a click', () => {
  const reading = (lockfiles: string[]): WorktreeStatus => ({
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-101-late-fee' },
    defaultBranch: 'main',
    commit: '1a0e5b7c3d9f4a8e6b2c0d1f7a3e9b5c8d4f2a60',
    defaultCommit: '9c1d3e5f7a2b4c6d8e0f1a3b5c7d9e1f2a4b6c80',
    behindDefault: 0,
    behindRemote: 0,
    unpushed: 0,
    localOnly: false,
    localChanges: [],
    shallow: false,
    huskyCommitted: true,
    huskyGenerated: false,
    hooksPath: '.husky/_',
    lockfiles,
  });

  it('is the command of the reading made at the click', () => {
    expect(installCommandAtClick(reading(['pnpm-lock.yaml']))).toBe('pnpm install --frozen-lockfile');
  });

  it('is none when the reading at the click has no lockfile any more, or failed', () => {
    expect(installCommandAtClick(reading([]))).toBeUndefined();
    expect(installCommandAtClick({ kind: 'failed', detail: 'fatal: not a git repository' })).toBeUndefined();
  });
});

describe('the line of the tooltip of a row whose Install is unavailable', () => {
  it('says that billing-api has no install command', () => {
    expect(installUnavailableLine('none', 'billing-api')).toBe('Install unavailable: no install command for billing-api');
  });
});

const TARGET: InstallTarget = {
  worktree: '/workspace/z-tickets/ACME-100/ACME-101/billing-api',
  repo: 'billing-api',
  shortKey: '101',
  key: 'ACME-101',
  command: 'yarn install --frozen-lockfile',
};

/** An install port that writes these lines, one at a time, and then gives this result; it keeps what it was asked. */
function scripted(lines: string[], result: InstallResult): { port: InstallPort; asked: [string, string][] } {
  const asked: [string, string][] = [];
  const port: InstallPort = {
    run(folder, command, onLine) {
      asked.push([folder, command]);
      for (const line of lines) onLine(line);
      return Promise.resolve(result);
    },
  };
  return { port, asked };
}

describe('running an install', () => {
  it('runs the command of the target in the folder of its worktree, once', async () => {
    const { port, asked } = scripted([], { kind: 'installed' });
    await runInstall(port, TARGET, () => undefined);
    expect(asked).toEqual([[TARGET.worktree, 'yarn install --frozen-lockfile']]);
  });

  it('writes the line of the start, each line of the output as it comes, and the line of the end, and has no notice, when it installs', async () => {
    const written: string[] = [];
    const { port } = scripted(['yarn install v1.22.22', '[1/4] Resolving packages...', 'Done in 3.21s.'], { kind: 'installed' });
    const warning = await runInstall(port, TARGET, (line) => written.push(line));
    expect(warning).toBeUndefined();
    expect(written).toEqual([
      `Installing in ${TARGET.worktree}: yarn install --frozen-lockfile`,
      'yarn install v1.22.22',
      '[1/4] Resolving packages...',
      'Done in 3.21s.',
      `${TARGET.worktree}: install finished`,
    ]);
  });

  it('writes the line of the start before the command writes anything', async () => {
    const written: string[] = [];
    const port: InstallPort = {
      run(_folder, _command, onLine) {
        expect(written).toEqual([`Installing in ${TARGET.worktree}: yarn install --frozen-lockfile`]);
        onLine('yarn install v1.22.22');
        return Promise.resolve({ kind: 'installed' });
      },
    };
    await runInstall(port, TARGET, (line) => written.push(line));
    expect(written).toHaveLength(3);
  });

  it('gives the error notice Install failed in billing-api (101). with Show output, whose line for the channel says the exit code, and does not write that line itself', async () => {
    const written: string[] = [];
    const { port } = scripted(['error An unexpected error occurred.'], { kind: 'failed', code: 1 });
    const warning = await runInstall(port, TARGET, (line) => written.push(line));
    expect(warning).toEqual({ text: 'Install failed in billing-api (101).', button: 'Show output', outputLine: `${TARGET.worktree}: install failed with exit code 1` });
    expect(written).toEqual([`Installing in ${TARGET.worktree}: yarn install --frozen-lockfile`, 'error An unexpected error occurred.']);
  });

  it('gives the error notice with the first line of the error of the system as the line for the channel, when the command does not start', async () => {
    const { port } = scripted([], { kind: 'notStarted', detail: 'spawn /bin/sh ENOENT' });
    const warning = await runInstall(port, TARGET, () => undefined);
    expect(warning).toEqual({ text: 'Install failed in billing-api (101).', button: 'Show output', outputLine: `${TARGET.worktree}: spawn /bin/sh ENOENT` });
  });

  describe('with an address with a user and a password', () => {
    const SECRET = 'https://deploy:s3cr3t-token@registry.example/acme/';

    it('writes the lines of the output with no user and no password', async () => {
      const written: string[] = [];
      const { port } = scripted([`Fetching ${SECRET}left-pad`], { kind: 'installed' });
      await runInstall(port, TARGET, (line) => written.push(line));
      expect(written).toContain('Fetching https://registry.example/acme/left-pad');
      expect(written.join('\n')).not.toContain('s3cr3t-token');
    });

    it('writes the line of the start, and the one of the end of a command that did not start, with no user and no password', async () => {
      const written: string[] = [];
      const target = { ...TARGET, command: `npm ci --registry ${SECRET}` };
      const { port } = scripted([], { kind: 'notStarted', detail: `cannot reach ${SECRET}\nsecond line` });
      const warning = await runInstall(port, target, (line) => written.push(line));
      expect(written).toEqual([`Installing in ${TARGET.worktree}: npm ci --registry https://registry.example/acme/`]);
      expect(warning?.outputLine).toBe(`${TARGET.worktree}: cannot reach https://registry.example/acme/`);
    });
  });
});
