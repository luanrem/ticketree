import { UNEXPECTED_GH_ANSWER } from './gh-pr-list.ts';
import { isObject } from './is-object.ts';
import type { RepoUrlReading } from './ports.ts';

/** The address of the repo in what `gh repo view --json url` wrote, or the failure `unexpected answer from gh` when it is not one: a text that is not JSON, JSON that is not an object, or an object with no text in `url`. */
export function readRepoUrl(text: string): RepoUrlReading {
  let answer: unknown;
  try {
    answer = JSON.parse(text);
  } catch {
    return { kind: 'failed', detail: UNEXPECTED_GH_ANSWER };
  }
  if (!isObject(answer) || typeof answer.url !== 'string' || answer.url.trim() === '') return { kind: 'failed', detail: UNEXPECTED_GH_ANSWER };
  return { kind: 'url', url: answer.url.trim() };
}
