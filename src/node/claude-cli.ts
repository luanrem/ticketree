import { stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import type { ClaudeCliPort } from '../core/ports.ts';

/** Where to look for the Claude CLI: the name of the command, the PATH and PATHEXT of the process, the home folder and the system. A test gives its own. */
export interface ClaudeCliLookup {
  command: string;
  path: string | undefined;
  /** The extensions a command can have on Windows; the default of Windows when it is not set. Other systems do not read it. */
  pathExt?: string | undefined;
  home: string;
  platform: NodeJS.Platform;
}

/** What Windows takes as PATHEXT when the variable is not set. */
const DEFAULT_PATHEXT = '.COM;.EXE;.BAT;.CMD';

function lookupOfProcess(): ClaudeCliLookup {
  return { command: 'claude', path: process.env.PATH, pathExt: process.env.PATHEXT, home: homedir(), platform: process.platform };
}

/** Joins a folder and a file name with `/`, which Windows takes as a separator too. */
function joined(folder: string, name: string): string {
  return `${folder.replace(/[/\\]+$/, '')}/${name}`;
}

/** The files that would be the command, in the order they are looked for: the folders of the PATH, then the places where its installer puts it. */
function candidates(lookup: ClaudeCliLookup): string[] {
  const windows = lookup.platform === 'win32';
  const folders = (lookup.path ?? '')
    .split(windows ? ';' : ':')
    // Windows allows a folder of the PATH in quotes, for one with a `;` in its name.
    .map((folder) => folder.trim().replace(/^"(.*)"$/, '$1'))
    .filter((folder) => folder !== '');
  const names = windows
    ? (lookup.pathExt ?? DEFAULT_PATHEXT)
        .split(';')
        .filter((extension) => extension !== '')
        .map((extension) => `${lookup.command}${extension}`)
    : [lookup.command];
  const inPath = folders.flatMap((folder) => names.map((name) => joined(folder, name)));
  const common = windows ? [joined(lookup.home, `.local/bin/${lookup.command}.exe`)] : [joined(lookup.home, `.local/bin/${lookup.command}`), joined(lookup.home, `.claude/local/${lookup.command}`)];
  return [...inPath, ...common];
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    // Missing, or not reachable: either way the command is not there for the extension.
    return false;
  }
}

/** Looks for the Claude CLI on this machine. It only checks that a file is there; it never runs it. */
export function createNodeClaudeCli(lookup: ClaudeCliLookup = lookupOfProcess()): ClaudeCliPort {
  return {
    async isFound() {
      for (const candidate of candidates(lookup)) if (await isFile(candidate)) return true;
      return false;
    },
  };
}
