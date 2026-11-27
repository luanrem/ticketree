import { beforeEach, describe, expect, it } from 'vitest';
import { host } from './host.ts';
import * as vscode from './index.ts';

describe('the output channel of the imitation', () => {
  beforeEach(() => host.reset());

  it('keeps what is written to it, line by line, under its name', () => {
    const channel = vscode.window.createOutputChannel('Ticketree');
    channel.appendLine('first');
    channel.appendLine('second');
    expect(host.outputLines('Ticketree')).toEqual(['first', 'second']);
  });

  it('has no lines for a channel that was never created', () => {
    expect(host.outputLines('Ticketree')).toEqual([]);
  });

  it('forgets the channel when it is disposed', () => {
    const channel = vscode.window.createOutputChannel('Ticketree');
    channel.appendLine('first');
    channel.dispose();
    expect(host.outputLines('Ticketree')).toEqual([]);
  });

  it('forgets the channels on reset', () => {
    vscode.window.createOutputChannel('Ticketree').appendLine('first');
    host.reset();
    expect(host.outputLines('Ticketree')).toEqual([]);
  });
});
