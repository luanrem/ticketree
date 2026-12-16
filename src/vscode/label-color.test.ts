import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { REFERENCE_REPOS, buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { findRow, readView, treeRow } from '../../sim/host/snapshot.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createTurnedOn } from '../../sim/turned-on.ts';
import { host } from '../../sim/vscode/host.ts';
import { SYNC_SUBTASK } from '../core/sync-repos.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';

const VIEW = 'ticketree.stories';
const ATTENTION = 'list.warningForeground';
const ERROR = 'list.errorForeground';

describe('the color of the label of a Sub-task going from attention to error and back, with the real adapters and the sandbox', () => {
  const turnedOn = createTurnedOn();
  let folder: string;
  let sandbox: Sandbox;
  // The machine's git configuration never counts (CODING_STANDARDS.md 15).
  const git = createNodeGit({ env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' } });
  /** Every address a decoration provider said changed, in the order it said them. */
  let changed: string[];

  // One sandbox for the whole file: building it is the slow part. Each test changes a different Sub-task.
  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-label-color-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  beforeEach(async () => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
    host.setWorkspaceFolders([sandbox.workspace]);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    const api = turnedOn.start(host.createContext(), { disk: createNodeDisk(), git: fetchedAt(git), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    await api.referencesWritten();
    changed = [];
    for (const provider of host.decorationProviders) {
      provider.onDidChangeFileDecorations?.((change) => {
        for (const uri of Array.isArray(change) ? change : [change]) if (uri !== undefined) changed.push(uri.toString());
      });
    }
  });

  afterEach(async () => {
    await turnedOn.turnOff();
  });

  const addressOf = (path: string): vscode.Uri => vscode.Uri.from({ scheme: 'ticketree', path });

  /** The colors of the label that the decoration providers give the address, as VS Code asks them after the event. */
  async function decorationColors(address: vscode.Uri): Promise<vscode.ThemeColor[]> {
    const token = { isCancellationRequested: false, onCancellationRequested: () => ({ dispose: () => undefined }) } as unknown as vscode.CancellationToken;
    const decorations = await Promise.all(host.decorationProviders.map(async (provider) => provider.provideFileDecoration(address, token)));
    return decorations.flatMap((decoration) => (decoration?.color === undefined ? [] : [decoration.color]));
  }

  async function rowOf(label: string): Promise<{ description: string; labelColor: string } | undefined> {
    const row = findRow((await readView(VIEW, manifest)).rows, label);
    return row && { description: row.description, labelColor: row.labelColor };
  }

  const sync = async (label: string): Promise<void> => {
    await vscode.commands.executeCommand(SYNC_SUBTASK.command, await treeRow(VIEW, label));
  };

  it('says the row 101 changed after the Sync that brings a commit in conflict with ACME-101, and decorates it with the error color', async () => {
    // The preview of a conflict is worked out only for a worktree with no local change: the user commits the two staged files first, as in the validation run.
    await sandbox.git(sandbox.worktree('ACME-100', 'ACME-101', 'billing-api'), 'commit', '--quiet', '--no-verify', '-m', 'ACME-101: charge the late fee');
    await sync('101 billing-api');
    expect(await rowOf('101 billing-api')).toEqual({ description: '↓3 · no conflicts ↑1', labelColor: ATTENTION });

    // ACME-101 adds src/fees/rate.ts on its branch: the same file, with another content, on main conflicts with it.
    const other = join(folder, 'billing-api-other');
    await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, 'billing-api.git'), other);
    await mkdir(dirname(join(other, 'src/fees/rate.ts')), { recursive: true });
    await writeFile(join(other, 'src/fees/rate.ts'), 'export const DAILY_RATE = 0.002;\n');
    await sandbox.git(other, 'add', '-A');
    await sandbox.git(other, 'commit', '--quiet', '-m', 'Raise the daily rate');
    await sandbox.git(other, 'push', '--quiet', 'origin', 'HEAD:main');
    changed = [];
    await sync('101 billing-api');

    expect(await rowOf('101 billing-api')).toEqual({ description: '↓4 · conflict in 1 file ↑1', labelColor: ERROR });
    const address = addressOf('/subtask:ACME-100/ACME-101');
    expect(changed).toContain(address.toString());
    expect(await decorationColors(address)).toEqual([new vscode.ThemeColor(ERROR)]);
  });

  it('says the row 201 changed after a local change in ACME-201, and decorates it with the attention color', async () => {
    const worktree = sandbox.worktree('ACME-200', 'ACME-201', 'web-app');
    expect(await rowOf('201 web-app')).toEqual({ description: '↓5 · conflict in 2 files ↑2', labelColor: ERROR });
    const address = addressOf('/subtask:ACME-200/ACME-201');

    await writeFile(join(worktree, 'src/invoices/page.tsx'), "export const title = 'Invoices by state';\n");
    host.fireWatchers('changed', join(worktree, 'src/invoices/page.tsx'));
    await vi.waitFor(() => expect(changed).toContain(address.toString()), { timeout: 10_000, interval: 100 });

    expect(await rowOf('201 web-app')).toEqual({ description: '↓5 ↑2 ●1', labelColor: ATTENTION });
    expect(await decorationColors(address)).toEqual([new vscode.ThemeColor(ATTENTION)]);
  });
});
