// The box of `Set title…` of the Story 400, which has no issue file and no title, open over the window with `Late fee rules` typed in it: its title is `Set title of 400`, and its
// help text says which key the title is shown for. The user has not pressed Enter, so the scenario stops there and nothing is saved: the row behind the box is still `400`.

import * as vscode from 'vscode';
import { SET_TITLE } from '../../src/core/titles.ts';
import { start } from '../../src/vscode/start.ts';
import { treeRow } from '../host/snapshot.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

export const setTitleBox: Scenario = {
  id: 'set-title-box',
  title: 'Set title: the box',
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    // A path that ends with `/` is an empty folder.
    const disk = createExampleDisk('/workspace', { '/workspace/z-tickets/ACME-400/': '' });
    const api = start(host.createContext(), { disk, git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    void vscode.commands.executeCommand(SET_TITLE.command, await treeRow('ticketree.stories', '400'));
    const box = await host.untilInputBox((candidate) => candidate.title === 'Set title of 400');
    await host.typeInInputBox(box, 'Late fee rules');
  },
};
