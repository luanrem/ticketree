import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { host } from './host.ts';

/** A task that ends when the test says so, and the way to say it. */
function held<T>(): { task: () => Promise<T>; finish(value: T): void; fail(error: Error): void } {
  let finish!: (value: T) => void;
  let fail!: (error: Error) => void;
  const promise = new Promise<T>((resolve, reject) => {
    finish = resolve;
    fail = reject;
  });
  return { task: () => promise, finish, fail };
}

describe('window.withProgress, in a view', () => {
  beforeEach(() => host.reset());

  it('records the request of a view as open from the start of its task, and closed when the task ends', async () => {
    const work = held<void>();
    const running = vscode.window.withProgress({ location: { viewId: 'ticketree.stories' } }, work.task);
    expect(host.progressRequests).toEqual([{ viewId: 'ticketree.stories', open: true }]);
    work.finish();
    await running;
    expect(host.progressRequests).toEqual([{ viewId: 'ticketree.stories', open: false }]);
  });

  it('gives back what the task gives, and hands the task a progress to report to and a token that was not cancelled', async () => {
    const seen: unknown[] = [];
    const result = await vscode.window.withProgress({ location: { viewId: 'ticketree.stories' } }, (progress, token) => {
      progress.report({ message: 'ignored' });
      seen.push(token.isCancellationRequested);
      return Promise.resolve(42);
    });
    expect([result, seen]).toEqual([42, [false]]);
  });

  it('closes the request and rejects with the same error when the task fails', async () => {
    const work = held<void>();
    const running = vscode.window.withProgress({ location: { viewId: 'ticketree.reference' } }, work.task);
    work.fail(new Error('nope'));
    await expect(running).rejects.toThrow('nope');
    expect(host.progressRequests).toEqual([{ viewId: 'ticketree.reference', open: false }]);
  });

  it('keeps a request for each ask, in order, and says a view is in progress while any request of it is open', async () => {
    const first = held<void>();
    const second = held<void>();
    const a = vscode.window.withProgress({ location: { viewId: 'ticketree.stories' } }, first.task);
    const b = vscode.window.withProgress({ location: { viewId: 'ticketree.reference' } }, second.task);
    expect([host.viewInProgress('ticketree.stories'), host.viewInProgress('ticketree.reference'), host.viewInProgress('ticketree.whereAmI')]).toEqual([true, true, false]);
    first.finish();
    await a;
    expect([host.viewInProgress('ticketree.stories'), host.viewInProgress('ticketree.reference')]).toEqual([false, true]);
    second.finish();
    await b;
    expect(host.progressRequests.map(({ viewId, open }) => [viewId, open])).toEqual([
      ['ticketree.stories', false],
      ['ticketree.reference', false],
    ]);
  });

  it('asks the window to draw again when a request opens and when it closes', async () => {
    let drawn = 0;
    host.onDidChange(() => drawn++);
    const work = held<void>();
    const running = vscode.window.withProgress({ location: { viewId: 'ticketree.stories' } }, work.task);
    expect(drawn).toBe(1);
    work.finish();
    await running;
    expect(drawn).toBe(2);
  });

  it('forgets the requests on reset', () => {
    void vscode.window.withProgress({ location: { viewId: 'ticketree.stories' } }, () => new Promise<void>(() => undefined));
    host.reset();
    expect([host.progressRequests, host.viewInProgress('ticketree.stories')]).toEqual([[], false]);
  });

  it('rejects with the error of the stage and opens no bar while the host fails the progress, and never runs the task', async () => {
    host.failProgress('no bar');
    let ran = false;
    await expect(vscode.window.withProgress({ location: { viewId: 'ticketree.stories' } }, () => ((ran = true), Promise.resolve()))).rejects.toThrow('no bar');
    expect([host.progressRequests, host.viewInProgress('ticketree.stories'), ran]).toEqual([[], false, false]);
    host.failProgress(undefined);
    await vscode.window.withProgress({ location: { viewId: 'ticketree.stories' } }, () => Promise.resolve());
    expect(host.progressRequests).toEqual([{ viewId: 'ticketree.stories', open: false }]);
  });

  it('throws the error at the call, with no promise, for the view whose request the host refuses: no request, no task, and the other view has its bar', async () => {
    host.refuseProgress('ticketree.stories', 'refused');
    let ran = false;
    expect(() => vscode.window.withProgress({ location: { viewId: 'ticketree.stories' } }, () => ((ran = true), Promise.resolve()))).toThrow('refused');
    const work = held<void>();
    const running = vscode.window.withProgress({ location: { viewId: 'ticketree.reference' } }, work.task);
    expect([host.progressRequests, host.viewInProgress('ticketree.stories'), ran]).toEqual([[{ viewId: 'ticketree.reference', open: true }], false, false]);
    work.finish();
    await running;
  });

  it('asks the view refused as before once the host stops refusing it, and forgets the refusal on reset', async () => {
    host.refuseProgress('ticketree.stories', 'refused');
    host.refuseProgress('ticketree.stories', undefined);
    await vscode.window.withProgress({ location: { viewId: 'ticketree.stories' } }, () => Promise.resolve());
    host.refuseProgress('ticketree.reference', 'refused');
    host.reset();
    await vscode.window.withProgress({ location: { viewId: 'ticketree.reference' } }, () => Promise.resolve());
    expect(host.progressRequests).toEqual([{ viewId: 'ticketree.reference', open: false }]);
  });

  it('forgets the failure of the progress on reset', async () => {
    host.failProgress('no bar');
    host.reset();
    await vscode.window.withProgress({ location: { viewId: 'ticketree.stories' } }, () => Promise.resolve());
    expect(host.progressRequests).toHaveLength(1);
  });
});
