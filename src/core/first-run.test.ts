import { describe, expect, it } from 'vitest';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { firstRunStarts, firstRunSummary, runFirstRun, type FirstRunAsker, type FirstRunSummary } from './first-run.ts';
import type { ClaudeCliPort } from './ports.ts';

describe('the summary of the First run', () => {
  it.each([
    { stories: 3, repos: 6, cli: true, text: 'Ticketree is ready: 3 Stories, 6 Reference repos.' },
    { stories: 1, repos: 1, cli: true, text: 'Ticketree is ready: 1 Story, 1 Reference repo.' },
    { stories: 0, repos: 0, cli: true, text: 'Ticketree is ready: 0 Stories, 0 Reference repos.' },
    { stories: 2, repos: 1, cli: true, text: 'Ticketree is ready: 2 Stories, 1 Reference repo.' },
    { stories: 3, repos: 5, cli: false, text: 'Ticketree is ready: 3 Stories, 5 Reference repos. Claude CLI not found: sessions need it.' },
    { stories: 1, repos: 1, cli: false, text: 'Ticketree is ready: 1 Story, 1 Reference repo. Claude CLI not found: sessions need it.' },
    { stories: 0, repos: 0, cli: false, text: 'Ticketree is ready: 0 Stories, 0 Reference repos. Claude CLI not found: sessions need it.' },
  ])('says $stories Stories and $repos Reference repos, in the singular for one and the plural for zero, with the Claude CLI found $cli', ({ stories, repos, cli, text }) => {
    expect(firstRunSummary({ stories, referenceRepos: repos, claudeCliFound: cli })).toEqual({ text, button: 'Open settings' });
  });
});

const ROOT = '/workspace';

/** An asker that answers as scripted and keeps what the flow showed. */
function scriptedAsker(storyCount: number): FirstRunAsker & { shown: FirstRunSummary[] } {
  const shown: FirstRunSummary[] = [];
  return {
    shown,
    storyCount: () => Promise.resolve(storyCount),
    showSummary: (summary) => {
      shown.push(summary);
      return Promise.resolve();
    },
  };
}

const cli = (found: boolean): ClaudeCliPort => ({ isFound: () => Promise.resolve(found) });

const SIX = ['admin-tools', 'billing-api', 'docs-site', 'legacy-reports', 'shared-types', 'web-app'];

describe('the First run', () => {
  it('asks nothing in a workspace that has its Stories folder and its Reference list, and ends with the summary', async () => {
    const asker = scriptedAsker(3);
    const end = await runFirstRun({ workspaceRoot: ROOT, storiesFolder: 'z-tickets', referenceRepos: SIX, disk: createMemoryDisk({ [`${ROOT}/z-tickets/`]: '' }), claudeCli: cli(true), asker });
    expect(end).toBe('summary');
    expect(asker.shown).toEqual([{ text: 'Ticketree is ready: 3 Stories, 6 Reference repos.', button: 'Open settings' }]);
  });

  it('adds the sentence of the Claude CLI to the summary when it was not found', async () => {
    const asker = scriptedAsker(3);
    await runFirstRun({ workspaceRoot: ROOT, storiesFolder: 'z-tickets', referenceRepos: SIX.slice(0, 5), disk: createMemoryDisk({ [`${ROOT}/z-tickets/`]: '' }), claudeCli: cli(false), asker });
    expect(asker.shown.map((summary) => summary.text)).toEqual(['Ticketree is ready: 3 Stories, 5 Reference repos. Claude CLI not found: sessions need it.']);
  });

  it('counts a repo of the Reference list that is not on the disk', async () => {
    const asker = scriptedAsker(1);
    await runFirstRun({ workspaceRoot: ROOT, storiesFolder: 'z-tickets', referenceRepos: ['payments-api'], disk: createMemoryDisk({ [`${ROOT}/z-tickets/`]: '' }), claudeCli: cli(true), asker });
    expect(asker.shown.map((summary) => summary.text)).toEqual(['Ticketree is ready: 1 Story, 1 Reference repo.']);
  });

  it.each<{ case: string; files: Record<string, string>; repos: string[] }>([
    { case: 'the Stories folder is missing', files: { [`${ROOT}/billing-api/README.md`]: '' }, repos: SIX },
    { case: 'a file has the name of the Stories folder', files: { [`${ROOT}/z-tickets`]: 'not a folder' }, repos: SIX },
    { case: 'the Reference list is empty', files: { [`${ROOT}/z-tickets/`]: '' }, repos: [] },
  ])('stops with no summary when $case', async ({ files, repos }) => {
    const asker = scriptedAsker(3);
    const end = await runFirstRun({ workspaceRoot: ROOT, storiesFolder: 'z-tickets', referenceRepos: repos, disk: createMemoryDisk(files), claudeCli: cli(true), asker });
    expect(end).toBe('stopped');
    expect(asker.shown).toEqual([]);
  });

  it('looks for the Stories folder below the workspace root, with the folders of a deeper value', async () => {
    const asker = scriptedAsker(0);
    const end = await runFirstRun({ workspaceRoot: ROOT, storiesFolder: 'work/items', referenceRepos: SIX, disk: createMemoryDisk({ [`${ROOT}/work/items/`]: '' }), claudeCli: cli(true), asker });
    expect(end).toBe('summary');
  });
});

describe('when the First run starts', () => {
  const ready = { workspaceOpen: true, done: false, triedInThisWindow: false, viewVisible: true };

  it.each([
    { case: 'a view of Ticketree is visible in an open workspace where it never ran', given: ready, starts: true },
    { case: 'no view of Ticketree is visible', given: { ...ready, viewVisible: false }, starts: false },
    { case: 'no folder is open', given: { ...ready, workspaceOpen: false }, starts: false },
    { case: 'it is done in the workspace', given: { ...ready, done: true }, starts: false },
    { case: 'it was tried in this window already', given: { ...ready, triedInThisWindow: true }, starts: false },
  ])('starts $starts when $case', ({ given, starts }) => {
    expect(firstRunStarts(given)).toBe(starts);
  });
});
