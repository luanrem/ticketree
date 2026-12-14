import { UNEXPECTED_GH_ANSWER } from './gh-pr-list.ts';
import { isObject } from './is-object.ts';
import type { PrViewReading } from './ports.ts';

/**
 * The pull request in what `gh pr view {url} --json number,title,headRefName,isCrossRepository` wrote, or the failure `unexpected answer from gh` when it is not one: a text that is not JSON,
 * JSON that is not an object, or a pull request without number or branch, which are what the extension keeps. The title, read only for a key, is read with tolerance,
 * and so is `isCrossRepository`: only `true` makes it a pull request from a fork.
 */
export function readPrView(text: string): PrViewReading {
  let answer: unknown;
  try {
    answer = JSON.parse(text);
  } catch {
    return { kind: 'failed', detail: UNEXPECTED_GH_ANSWER };
  }
  if (!isObject(answer)) return { kind: 'failed', detail: UNEXPECTED_GH_ANSWER };
  const { number, title, headRefName, isCrossRepository } = answer;
  if (typeof number !== 'number' || typeof headRefName !== 'string' || headRefName === '') return { kind: 'failed', detail: UNEXPECTED_GH_ANSWER };
  return { kind: 'pr', pr: { number, title: typeof title === 'string' ? title : '', branch: headRefName, fork: isCrossRepository === true } };
}
