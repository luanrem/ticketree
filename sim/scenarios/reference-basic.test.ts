import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, type RowSnapshot, type ViewSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { scenarios } from './index.ts';
import { referenceBasic } from './reference-basic.ts';
import { storiesBasic } from './stories-basic.ts';
import { openedRows } from './types.ts';

function tree(rows: RowSnapshot[], depth = 0): string[] {
  return rows.flatMap((row) => [`${'  '.repeat(depth)}${row.label} | ${row.description} | ${row.collapsible}`, ...tree(row.children, depth + 1)]);
}

async function views(options: { opened?: boolean } = {}): Promise<ViewSnapshot[]> {
  const toggled = new Set(options.opened ? openedRows(referenceBasic) : []);
  return (await collectWorkbench(manifest, { toggled })).containers[0]?.views ?? [];
}

describe('the reference-basic scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('reference-basic');
  });

  it('shows the Where am I view, the Stories view below it and the Reference view below that', async () => {
    await referenceBasic.setup();
    expect((await views()).map((view) => view.name)).toEqual(['Where am I', 'Stories', 'Reference']);
  });

  it('shows the Stories view as the scenario of the Stories does', async () => {
    await storiesBasic.setup();
    const expected = tree((await views())[1]?.rows ?? []);
    host.reset();
    host.loadConfigurationDefaults(manifest);
    await referenceBasic.setup();
    expect(tree((await views())[1]?.rows ?? [])).toEqual(expected);
  });

  it('shows admin-tools at the top in alert and the group up to date, closed until the scenario opens it', async () => {
    await referenceBasic.setup();
    expect(tree((await views())[2]?.rows ?? [])).toEqual(['admin-tools | on a Sub-task branch | none', 'up to date | (5) | collapsed']);
  });

  it('opens the group up to date, which starts closed, as a user would, and shows the five Reference that are up to date inside it', async () => {
    await referenceBasic.setup();
    expect(tree((await views({ opened: true }))[2]?.rows ?? [])).toEqual([
      'admin-tools | on a Sub-task branch | none',
      'up to date | (5) | expanded',
      '  billing-api | main | none',
      '  docs-site | main · shallow | none',
      '  legacy-reports | main | none',
      '  shared-types | main | none',
      '  web-app | main | none',
    ]);
  });

  it('shows the summary beside the name of the view, the label of admin-tools in the error color and the counter 1 on the icon', async () => {
    await referenceBasic.setup();
    const workbench = await collectWorkbench(manifest);
    const reference = workbench.containers[0]?.views[2];
    expect(reference?.description).toBe('5 up to date, 1 needs action');
    expect(reference?.rows[0]).toMatchObject({ icon: 'warning', iconColor: 'list.errorForeground', labelColor: 'list.errorForeground' });
    expect(workbench.containers[0]?.badge).toBe(1);
  });
});

describe('the reference-basic scenario, in the editor', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('opens two tabs of src/late-fee.ts: the one of billing-api, which is active, and the one of the worktree of ACME-101 beside it', async () => {
    await referenceBasic.setup();
    const { tabs } = await collectWorkbench(manifest);
    expect(tabs.map((tab) => [tab.path, tab.label, tab.active])).toEqual([
      ['/workspace/billing-api/src/late-fee.ts', 'late-fee.ts · REF/billing-api', true],
      ['/workspace/z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts', 'late-fee.ts · 101', false],
    ]);
  });

  it('locks the tab of the Reference, with no badge and no color, and leaves the tab of the worktree free, with its badge in the color of its Story', async () => {
    await referenceBasic.setup();
    const [reference, worktree] = (await collectWorkbench(manifest)).tabs;
    expect(reference).toMatchObject({ locked: true, badge: '', labelColor: '' });
    expect(worktree).toMatchObject({ locked: false, badge: '01' });
    expect(worktree?.labelColor).not.toBe('');
  });
});

describe('the reference-basic scenario, in the status bar', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('shows the Arquivo item of the Reference of the active tab: the lock, billing-api, its branch main and read-only, with no color, no tooltip and no command', async () => {
    await referenceBasic.setup();
    const { statusLeft } = await collectWorkbench(manifest);
    expect(statusLeft).toHaveLength(1);
    expect(statusLeft[0]).toMatchObject({
      text: '$(lock) REF · billing-api · main · read-only',
      parts: [{ kind: 'icon', id: 'lock' }, { kind: 'text' }],
      tooltip: '',
      color: '',
      command: '',
    });
  });
});

describe('the rows a scenario opens', () => {
  it('are the rows it lists, written as the simulator keeps the rows a user toggled', () => {
    expect(openedRows({ id: 'x', title: 'X', setup: () => undefined, opened: [{ view: 'ticketree.reference', path: '1' }, { view: 'a', path: '0/2' }] })).toEqual([
      'ticketree.reference:1',
      'a:0/2',
    ]);
  });

  it('are none for a scenario that lists none', () => {
    expect(openedRows({ id: 'x', title: 'X', setup: () => undefined })).toEqual([]);
  });
});
