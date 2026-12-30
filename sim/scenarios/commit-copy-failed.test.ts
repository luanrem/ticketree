import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, type RowSnapshot } from '../host/snapshot.ts';
import { host } from '../vscode/host.ts';
import { commitCopyFailed } from './commit-copy-failed.ts';
import { scenarios } from './index.ts';

describe('the commit-copy-failed scenario', () => {
  const stories = async (): Promise<RowSnapshot[]> => (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];

  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('is on the list of scenarios, so that pnpm shot captures it', () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain('commit-copy-failed');
  });

  it('draws the error Could not copy the commit command. with the button Show output, and not Commit command copied.', async () => {
    await commitCopyFailed.setup();
    expect((await collectWorkbench(manifest)).messages).toEqual([
      { index: 0, severity: 'error', text: 'Could not copy the commit command.', detail: '', modal: false, buttons: ['Show output'] },
    ]);
  });

  it('writes the first line of the error to the output channel and leaves the clipboard as it was', async () => {
    await commitCopyFailed.setup();
    expect(host.outputLines('Ticketree')).toContain('Could not copy the commit command: The clipboard is locked.');
    expect(host.clipboard).toBe('');
  });

  it('puts the mouse over the row 101 billing-api, which shows its buttons', async () => {
    await commitCopyFailed.setup();
    const row = findRow(await stories(), '101 billing-api');
    expect(row?.actions.map(({ title }) => title)).toContain('Copy command');
    expect(commitCopyFailed.hover).toEqual([{ view: 'ticketree.stories', path: row?.path }]);
  });
});
