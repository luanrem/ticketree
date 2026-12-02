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

  it('is not shown until something calls show, and then it is', () => {
    const channel = vscode.window.createOutputChannel('Ticketree');
    expect(host.outputShown('Ticketree')).toBe(false);
    channel.show();
    expect(host.outputShown('Ticketree')).toBe(true);
  });

  it('is not shown when it was never created, and forgets that it was shown on reset', () => {
    expect(host.outputShown('Ticketree')).toBe(false);
    vscode.window.createOutputChannel('Ticketree').show(true);
    host.reset();
    expect(host.outputShown('Ticketree')).toBe(false);
  });
});

describe('the output channels the host lists', () => {
  beforeEach(() => host.reset());

  it('lists the name of each channel that was created and not disposed, so that a test can say there is none', () => {
    expect(host.outputChannelNames).toEqual([]);
    const channel = vscode.window.createOutputChannel('Ticketree');
    expect(host.outputChannelNames).toEqual(['Ticketree']);
    channel.dispose();
    expect(host.outputChannelNames).toEqual([]);
  });
});
