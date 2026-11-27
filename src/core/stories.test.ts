import { describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { DEFAULT_STORIES_SETTINGS, type StoriesSettings } from './settings.ts';
import { readStoriesFolder, type StoriesModel } from './stories.ts';

const ROOT = '/workspace';

function issueFile(type: string, summary = 'Some work'): string {
  return `Fetched from Jira on 2026-11-20\n\n**Type:** ${type}\n**Status:** To Do\n**Summary:** ${summary}\n`;
}

async function read(files: Record<string, string>, settings: Partial<StoriesSettings> = {}): Promise<StoriesModel> {
  return readStoriesFolder(createMemoryDisk(files), ROOT, { ...DEFAULT_STORIES_SETTINGS, ...settings });
}

const storyKeys = (model: StoriesModel): string[] => model.stories.map((story) => story.key.key);
const otherNames = (model: StoriesModel): string[] => model.otherFolders.map((folder) => folder.name);

describe('readStoriesFolder', () => {
  it('takes a folder named as an issue key with an issue file of type Story for a Story', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-100/ticket.md`]: issueFile('Story', 'Late fees') });
    expect(storyKeys(model)).toEqual(['ACME-100']);
    expect(model.stories[0]?.issue).toMatchObject({ type: 'Story', summary: 'Late fees' });
    expect(otherNames(model)).toEqual([]);
  });

  it('compares the issue type ignoring case', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-100/ticket.md`]: issueFile('story') });
    expect(storyKeys(model)).toEqual(['ACME-100']);
  });

  it('compares the configured issue types ignoring case too', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-100/ticket.md`]: issueFile('Story') }, { storyIssueTypes: ['STORY'] });
    expect(storyKeys(model)).toEqual(['ACME-100']);
  });

  it('sends a folder with an issue file of another type to Other folders', async () => {
    const model = await read({ [`${ROOT}/z-tickets/OPS-7/ticket.md`]: issueFile('Task') });
    expect(storyKeys(model)).toEqual([]);
    expect(otherNames(model)).toEqual(['OPS-7']);
  });

  it('sends a folder with an issue file of another type to Other folders even when it has its own plan', async () => {
    const model = await read({
      [`${ROOT}/z-tickets/OPS-7/ticket.md`]: issueFile('Task'),
      [`${ROOT}/z-tickets/OPS-7/tickets/01-rotate-logs.md`]: '# 01',
    });
    expect(otherNames(model)).toEqual(['OPS-7']);
  });

  it('makes OPS-7 a Story when the configured types contain Story and Task', async () => {
    const model = await read({ [`${ROOT}/z-tickets/OPS-7/ticket.md`]: issueFile('Task') }, { storyIssueTypes: ['Story', 'Task'] });
    expect(storyKeys(model)).toEqual(['OPS-7']);
    expect(otherNames(model)).toEqual([]);
  });

  it('takes a folder named as an issue key, with no issue file and no own plan, for a Story', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-400/notes.md`]: 'x' });
    expect(storyKeys(model)).toEqual(['ACME-400']);
    expect(model.stories[0]?.issue).toBeUndefined();
  });

  it('takes an empty folder named as an issue key for a Story', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-400/`]: '' });
    expect(storyKeys(model)).toEqual(['ACME-400']);
  });

  it('sends a folder with no issue file but with its own plan to Other folders', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-500/tickets/01-first.md`]: '# 01' });
    expect(storyKeys(model)).toEqual([]);
    expect(otherNames(model)).toEqual(['ACME-500']);
  });

  it('does not count a plan folder without any plan ticket as an own plan', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-500/tickets/README.txt`]: 'x', [`${ROOT}/z-tickets/ACME-501/tickets/`]: '' });
    expect(storyKeys(model)).toEqual(['ACME-500', 'ACME-501']);
  });

  it('finds the own plan in the folder the plan folder setting names', async () => {
    const files = { [`${ROOT}/z-tickets/ACME-500/plan/01-first.md`]: '# 01' };
    expect(otherNames(await read(files, { planFolder: 'plan' }))).toEqual(['ACME-500']);
    expect(storyKeys(await read(files))).toEqual(['ACME-500']);
  });

  it('does not count a plan folder that is only deeper inside as an own plan', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-100/ACME-101/tickets/01-first.md`]: '# 01' });
    expect(storyKeys(model)).toEqual(['ACME-100']);
  });

  it('sends a folder whose name is not an issue key to Other folders, whatever it has inside', async () => {
    const model = await read({
      [`${ROOT}/z-tickets/scratch/ticket.md`]: issueFile('Story'),
      [`${ROOT}/z-tickets/_retro/ACME-100/ticket.md`]: issueFile('Story'),
    });
    expect(storyKeys(model)).toEqual([]);
    expect(otherNames(model)).toEqual(['_retro', 'scratch']);
  });

  it('sends a folder with an empty issue file to Other folders, because it has no type', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-100/ticket.md`]: '' });
    expect(otherNames(model)).toEqual(['ACME-100']);
  });

  it('does not let an empty entry in the configured types make a typeless issue file a Story', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-100/ticket.md`]: '' }, { storyIssueTypes: [''] });
    expect(otherNames(model)).toEqual(['ACME-100']);
  });

  it('sends a folder with an issue file that is not an issue file to Other folders without failing', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-100/ticket.md`]: '\u0000 not an issue file �' });
    expect(otherNames(model)).toEqual(['ACME-100']);
  });

  it('lists the Stories in ascending order of number', async () => {
    const model = await read({
      [`${ROOT}/z-tickets/ACME-300/`]: '',
      [`${ROOT}/z-tickets/ACME-20/`]: '',
      [`${ROOT}/z-tickets/ACME-100/`]: '',
    });
    expect(storyKeys(model)).toEqual(['ACME-20', 'ACME-100', 'ACME-300']);
  });

  it('breaks a tie between Stories of the same number by the whole key', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ZED-5/`]: '', [`${ROOT}/z-tickets/ACME-5/`]: '', [`${ROOT}/z-tickets/ACME-4/`]: '' });
    expect(storyKeys(model)).toEqual(['ACME-4', 'ACME-5', 'ZED-5']);
  });

  it('lists Other folders in the order of the Explorer', async () => {
    const model = await read({ [`${ROOT}/z-tickets/scratch/a.md`]: '', [`${ROOT}/z-tickets/OPS-7/ticket.md`]: issueFile('Task'), [`${ROOT}/z-tickets/_retro/a.md`]: '' });
    expect(otherNames(model)).toEqual(['_retro', 'OPS-7', 'scratch']);
  });

  it('never lists the state folder, in any list', async () => {
    const model = await read({ [`${ROOT}/z-tickets/.ticketree/colors.json`]: '{}', [`${ROOT}/z-tickets/ACME-100/`]: '' });
    expect(storyKeys(model)).toEqual(['ACME-100']);
    expect(otherNames(model)).toEqual([]);
  });

  it('sends the other hidden folders to Other folders', async () => {
    const model = await read({ [`${ROOT}/z-tickets/.git/HEAD`]: 'ref', [`${ROOT}/z-tickets/.ticketree/colors.json`]: '{}' });
    expect(otherNames(model)).toEqual(['.git']);
  });

  it('does not list loose files of the Stories folder', async () => {
    const model = await read({ [`${ROOT}/z-tickets/GLOSSARY.md`]: '# Glossary', [`${ROOT}/z-tickets/ACME-100`]: 'a file named as a key' });
    expect(model).toEqual({ stories: [], otherFolders: [] });
  });

  it('gives nothing for an empty Stories folder', async () => {
    expect(await read({ [`${ROOT}/z-tickets/`]: '' })).toEqual({ stories: [], otherFolders: [] });
  });

  it('gives nothing for a Stories folder that does not exist', async () => {
    expect(await read({ [`${ROOT}/web-app/package.json`]: '{}' })).toEqual({ stories: [], otherFolders: [] });
  });

  it('reads the Stories folder the setting names', async () => {
    const model = await read({ [`${ROOT}/z-tickets/ACME-1/`]: '', [`${ROOT}/work/ACME-2/`]: '' }, { storiesFolder: 'work' });
    expect(storyKeys(model)).toEqual(['ACME-2']);
  });

  it('finds, with the example data, the three Stories and three other folders', async () => {
    const model = await readStoriesFolder(createExampleDisk(ROOT), ROOT, DEFAULT_STORIES_SETTINGS);
    expect(storyKeys(model)).toEqual(['ACME-100', 'ACME-200', 'ACME-300']);
    expect(otherNames(model)).toEqual(['_retro', 'OPS-7', 'scratch']);
    expect(model.stories[0]?.issue).toMatchObject({ summary: 'Late fees on invoices', status: 'In Progress', fetchedOn: '2026-11-20' });
  });
});
