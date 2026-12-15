// The links and the notes of a Story, with an issue URL base: every Story has the row Jira, the Story 100 has the doc link Late fees design and its row Notes open,
// with its three notes, and the Story 200 has Doc not set. The mouse is over the row Doc of the Story 100, which shows its pencil, Set doc link….

import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

const DOC_LINKS = { version: 1, links: { 'ACME-100': { url: 'https://docs.example/late-fees', name: 'Late fees design' } } };

export const storyLinks: Scenario = {
  id: 'story-links',
  title: 'Story links',
  // In the Story 100: Jira, Doc, Notes, then the Sub-tasks.
  opened: [{ view: 'ticketree.stories', path: '0/2' }],
  hover: [{ view: 'ticketree.stories', path: '0/1' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.issueUrlBase': 'https://tracker.example/browse/' });
    const disk = createExampleDisk('/workspace', { '/workspace/z-tickets/.ticketree/doc-links.json': JSON.stringify(DOC_LINKS) });
    const api = start(host.createContext(), { disk, git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
