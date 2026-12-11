// Inside a Paperclip run, the first `git` of the PATH is a launcher in a `paperclip-github-runtime` folder that hands over the GitHub
// credential. It starts a Node process on every call, which makes the thousands of calls of the tests slow, and it drops the `GIT_*`
// variables that keep the example workspace the same everywhere. The tests and `pnpm sandbox` need no credential, so they skip it.

import { delimiter } from 'node:path';

/** The PATH without the folders of the Paperclip launcher, in the same order. */
export function withoutPaperclipLauncher(path: string | undefined): string {
  return (path ?? '')
    .split(delimiter)
    .filter((entry) => !entry.includes('paperclip-github-runtime'))
    .join(delimiter);
}
