import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { conflictPreview } from './conflict-preview.ts';
import { scenarios } from './index.ts';

describe('the conflict-preview scenario', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  const stories = async (): Promise<RowSnapshot[]> => (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('conflict-preview');
  });

  it('shows the Stories ACME-100 and ACME-200 open, with 101 billing-api ↓3 · no conflicts ↑1 and 201 web-app ↓5 · conflict in 2 files ↑2', async () => {
    await conflictPreview.setup();
    const rows = await stories();
    expect(rows.slice(0, 2).map((row) => [row.label, row.collapsible])).toEqual([
      ['100 Late fees on invoices', 'expanded'],
      ['200 Invoice list filters', 'expanded'],
    ]);
    expect(['101 billing-api', '201 web-app'].map((label) => [label, findRow(rows, label)?.description])).toEqual([
      ['101 billing-api', '↓3 · no conflicts ↑1'],
      ['201 web-app', '↓5 · conflict in 2 files ↑2'],
    ]);
  });

  it('puts the attention color on the label of 101, whose merge is clean, and the color of error on 201, which would conflict', async () => {
    await conflictPreview.setup();
    const rows = await stories();
    expect(['101 billing-api', '201 web-app'].map((label) => findRow(rows, label)?.labelColor)).toEqual(['list.warningForeground', 'list.errorForeground']);
  });

  it('lists the two files in conflict of 201 in its tooltip, one per line, and none on the row of 101, which has nothing in conflict', async () => {
    await conflictPreview.setup();
    const rows = await stories();
    expect(findRow(rows, '201 web-app')?.tooltip).toContain('conflict in 2 files:\nsrc/invoices/filters.tsx\nsrc/invoices/list.tsx');
    const tooltip101 = findRow(rows, '101 billing-api')?.tooltip;
    expect(tooltip101).toContain('no conflicts expected');
    expect(tooltip101).not.toMatch(/\.(ts|tsx)\b/);
  });

  it('shows 101 with its files committed: no changed file under its branch, its pull request and its plan', async () => {
    await conflictPreview.setup();
    const row = findRow(await stories(), '101 billing-api');
    expect(row?.children.map((child) => child.label)).toEqual(['ACME-101-late-fee', 'PR #220', 'Plan']);
  });
});
