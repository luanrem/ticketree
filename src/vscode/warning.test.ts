import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { host } from '../../sim/vscode/host.ts';
import { SHOW_OUTPUT, type Warning } from '../core/warning.ts';
import { showWarning } from './warning.ts';

const WARNING: Warning = { text: 'Could not read the Reference', button: SHOW_OUTPUT, outputLine: 'web-app: fatal: broken' };
const TWO_LINES = "fatal: unable to access 'https://user:token@example.test/web-app.git/'\nhint: check the address";

/** The settled promises of the notice: the rejection of the stage comes after the call. */
const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('the notice of a warning', () => {
  beforeEach(() => host.reset());

  it('writes the lines of the detail to the output channel and shows the notice with its button', () => {
    const output = vscode.window.createOutputChannel('Ticketree');
    showWarning({ ...WARNING, moreOutputLines: ['  more detail'] }, output);
    expect(host.outputLines('Ticketree')).toEqual(['web-app: fatal: broken', '  more detail']);
    expect(host.messages.map((message) => [message.severity, message.text, message.buttons])).toEqual([['error', 'Could not read the Reference', [SHOW_OUTPUT]]]);
  });

  it('writes one line with no user and no password, and no second line, when VS Code cannot show the notice, with an error of two lines', async () => {
    const output = vscode.window.createOutputChannel('Ticketree');
    host.failNotices(TWO_LINES);
    showWarning(WARNING, output);
    await settled();
    expect(host.outputLines('Ticketree')).toEqual(['web-app: fatal: broken', "Could not show a notice: fatal: unable to access 'https://example.test/web-app.git/'"]);
    expect(host.outputLines('Ticketree').join('\n')).not.toContain('token');
    expect(host.messages).toEqual([]);
  });
});
