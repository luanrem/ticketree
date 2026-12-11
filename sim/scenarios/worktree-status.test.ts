import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { worktreeStatus } from './worktree-status.ts';

describe('the worktree-status scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('worktree-status');
  });

  it('shows 101 billing-api ↓3 ●2, 201 web-app ↓5 · conflict in 2 files ↑2 and 202 shared-types ⇣4 from remote on the Stories view', async () => {
    await worktreeStatus.setup();
    const rows = (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];
    expect(['101 billing-api', '201 web-app', '202 shared-types'].map((label) => [label, findRow(rows, label)?.description])).toEqual([
      ['101 billing-api', '↓3 ●2'],
      ['201 web-app', '↓5 · conflict in 2 files ↑2'],
      ['202 shared-types', '⇣4 from remote'],
    ]);
  });

  it('puts the attention color on the labels of 101 and 202, which are behind, the color of error on 201, which would conflict, and none on 102 web-app, which has no worktree', async () => {
    await worktreeStatus.setup();
    const rows = (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];
    expect(['101 billing-api', '201 web-app', '202 shared-types', '102 web-app'].map((label) => findRow(rows, label)?.labelColor)).toEqual([
      'list.warningForeground',
      'list.errorForeground',
      'list.warningForeground',
      '',
    ]);
  });

  it('shows the file item of a file of ACME-101 with the indicators after the repo, in the blue of its Story', async () => {
    await worktreeStatus.setup();
    const [item] = (await collectWorkbench(manifest)).statusLeft;
    expect([item?.text, item?.color, item?.tooltip]).toEqual(['$(circle-filled) 101 · billing-api · ↓3 ●2 · PR #220 open', 'ticketree.storyBlue', 'ACME-101 [billing-api] Calculate late fees']);
  });
});
