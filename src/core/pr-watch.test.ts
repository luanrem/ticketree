import { describe, expect, it } from 'vitest';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock, type ManualClock } from '../../sim/ports/manual-clock.ts';
import type { GhPort, PrListReading, PullRequest } from './ports.ts';
import { PR_REREAD_INTERVAL_MS, createPrWatch, type PrWatch } from './pr-watch.ts';
import type { BranchWorktree } from './stories.ts';

const BILLING = '/workspace/z-tickets/ACME-100/ACME-101/billing-api';
const WEB_APP = '/workspace/z-tickets/ACME-200/ACME-201/web-app';
const SHARED_TYPES = '/workspace/z-tickets/ACME-200/ACME-202/shared-types';

const billing = (branch = 'ACME-101-late-fee'): BranchWorktree => ({ path: BILLING, branch });
const webApp = (branch = 'ACME-201-invoice-filters'): BranchWorktree => ({ path: WEB_APP, branch });
const sharedTypes = (branch = 'ACME-202-filter-types'): BranchWorktree => ({ path: SHARED_TYPES, branch });

/** A pull request of a branch, open with no checks. */
function pr(number: number): PullRequest {
  return { number, title: `change ${number}`, state: 'OPEN', isDraft: false, url: `https://github.example/acme/billing-api/pull/${number}`, isCrossRepository: false, checks: [] };
}

const list = (...prs: PullRequest[]): PrListReading => ({ kind: 'list', prs });

/** A gh whose answers the test gives, one question at a time, so that it sees what is asked while another question is on. */
function heldGh() {
  const questions: { worktree: string; branch: string; answer: (reading: PrListReading) => Promise<void>; fail: (error: Error) => Promise<void> }[] = [];
  // Lets what an answer started settle: the next question, and the telling of the change.
  const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
  const gh: GhPort = {
    ...createExampleGh(),
    listBranchPrs: (worktree, branch) =>
      new Promise<PrListReading>((resolve, reject) => {
        questions.push({
          worktree,
          branch,
          answer: async (reading) => {
            resolve(reading);
            await settle();
          },
          fail: async (error: Error) => {
            reject(error);
            await settle();
          },
        });
      }),
  };
  /** The questions asked so far, as `path @ branch`. */
  const asked = (): string[] => questions.map(({ worktree, branch }) => `${worktree} @ ${branch}`);
  return { gh, questions, asked };
}

function watched(): { watch: PrWatch; changes: () => number; lines: string[]; clock: ManualClock } & ReturnType<typeof heldGh> {
  const held = heldGh();
  const clock = createManualClock();
  let changes = 0;
  const lines: string[] = [];
  const watch = createPrWatch({ gh: held.gh, clock, changed: () => changes++, log: (line) => lines.push(line) });
  return { ...held, watch, changes: () => changes, lines, clock };
}

describe('the watch of the pull requests, when it asks gh', () => {
  it('asks for each worktree on a branch of the first reading of the Stories, one question at a time, in the order of the list', async () => {
    const { watch, questions, asked } = watched();
    watch.worktrees([billing(), webApp(), sharedTypes()]);
    expect(asked()).toEqual([`${BILLING} @ ACME-101-late-fee`]);
    await questions[0]?.answer(list(pr(220)));
    expect(asked()).toEqual([`${BILLING} @ ACME-101-late-fee`, `${WEB_APP} @ ACME-201-invoice-filters`]);
    await questions[1]?.answer(list(pr(58)));
    await questions[2]?.answer(list());
    expect(asked()).toHaveLength(3);
  });

  it('keeps each answer for the path and the branch it was asked for, and tells each change', async () => {
    const { watch, questions, changes } = watched();
    watch.worktrees([billing(), sharedTypes()]);
    await questions[0]?.answer(list(pr(220)));
    await questions[1]?.answer(list());
    expect([...watch.readings()]).toEqual([
      [BILLING, { branch: 'ACME-101-late-fee', reading: list(pr(220)) }],
      [SHARED_TYPES, { branch: 'ACME-202-filter-types', reading: list() }],
    ]);
    expect(changes()).toBe(2);
  });

  it('does not ask again for a worktree whose branch was answered, at the next reading of the Stories', async () => {
    const { watch, questions, asked } = watched();
    watch.worktrees([billing()]);
    await questions[0]?.answer(list(pr(220)));
    watch.worktrees([billing()]);
    expect(asked()).toHaveLength(1);
  });

  it('asks at once for a worktree that a reading of the Stories brings new', async () => {
    const { watch, questions, asked } = watched();
    watch.worktrees([billing()]);
    await questions[0]?.answer(list(pr(220)));
    watch.worktrees([billing(), webApp()]);
    expect(asked()).toEqual([`${BILLING} @ ACME-101-late-fee`, `${WEB_APP} @ ACME-201-invoice-filters`]);
  });

  it('keeps a failure as the reading of the worktree, and goes on with the next', async () => {
    const { watch, questions, asked } = watched();
    watch.worktrees([billing(), webApp()]);
    await questions[0]?.answer({ kind: 'failed', detail: 'HTTP 404: Not Found' });
    expect(watch.readings().get(BILLING)).toEqual({ branch: 'ACME-101-late-fee', reading: { kind: 'failed', detail: 'HTTP 404: Not Found' } });
    expect(asked()).toHaveLength(2);
  });

  it('never throws: a gh that throws is a failure with the first line of the error, and the next is asked', async () => {
    const { watch, questions, asked } = watched();
    watch.worktrees([billing(), webApp()]);
    await questions[0]?.fail(new Error('spawn failed\nat somewhere'));
    expect(watch.readings().get(BILLING)?.reading).toEqual({ kind: 'failed', detail: 'spawn failed' });
    expect(asked()).toHaveLength(2);
  });

  it('logs the first line of an error that the telling of a change throws, and goes on with the next', async () => {
    const held = heldGh();
    const lines: string[] = [];
    const watch = createPrWatch({
      gh: held.gh,
      clock: createManualClock(),
      changed: () => {
        throw new Error('rows failed\nat somewhere');
      },
      log: (line) => lines.push(line),
    });
    watch.worktrees([billing(), webApp()]);
    await held.questions[0]?.answer(list(pr(220)));
    expect(lines).toEqual(['rows failed']);
    expect(held.asked()).toHaveLength(2);
    await held.questions[1]?.answer(list(pr(58)));
    expect(watch.readings().get(WEB_APP)?.reading).toEqual(list(pr(58)));
  });

  it('resolves idle when no question waits and none is on', async () => {
    const { watch, questions } = watched();
    let idle = false;
    watch.worktrees([billing(), webApp()]);
    void watch.idle().then(() => (idle = true));
    await questions[0]?.answer(list());
    expect(idle).toBe(false);
    await questions[1]?.answer(list());
    expect(idle).toBe(true);
  });
});

describe('the watch of the pull requests, when a question fails', () => {
  it('writes the path of the worktree and the first line of the error, with no user and password in an address, for each question that fails', async () => {
    const { watch, questions, lines } = watched();
    watch.worktrees([billing(), webApp(), sharedTypes()]);
    await questions[0]?.answer({ kind: 'failed', detail: '\n  HTTP 404: Not Found (https://user:secret@github.example/acme/billing-api)  \nmore' });
    await questions[1]?.answer(list(pr(58)));
    await questions[2]?.answer({ kind: 'failed', detail: 'gh is not installed' });
    expect(lines).toEqual([`${BILLING}: HTTP 404: Not Found (https://github.example/acme/billing-api)`, `${SHARED_TYPES}: gh is not installed`]);
  });

  it('writes a line for each question that fails, also when the failure is the same as the last', async () => {
    const { watch, questions, lines } = watched();
    watch.worktrees([webApp()]);
    watch.worktrees([webApp()]);
    await questions[0]?.answer({ kind: 'failed', detail: 'unexpected answer from gh' });
    await questions[1]?.answer({ kind: 'failed', detail: 'unexpected answer from gh' });
    expect(lines).toEqual([`${WEB_APP}: unexpected answer from gh`, `${WEB_APP}: unexpected answer from gh`]);
  });

  it('writes the line of a gh that throws, with the first line of the error', async () => {
    const { watch, questions, lines } = watched();
    watch.worktrees([billing()]);
    await questions[0]?.fail(new Error('spawn failed\nat somewhere'));
    expect(lines).toEqual([`${BILLING}: spawn failed`]);
  });

  it('keeps a failure that comes after an answer that went well, for the same path and branch, and tells it', async () => {
    const { watch, questions, changes } = watched();
    // The worktree enters again while its question is on: it is asked twice for the same branch.
    watch.worktrees([webApp()]);
    watch.worktrees([webApp()]);
    await questions[0]?.answer(list(pr(58)));
    await questions[1]?.answer({ kind: 'failed', detail: 'HTTP 502: Bad Gateway' });
    expect(watch.readings().get(WEB_APP)).toEqual({ branch: 'ACME-201-invoice-filters', reading: { kind: 'failed', detail: 'HTTP 502: Bad Gateway' } });
    expect(changes()).toBe(2);
  });

  it('writes no line for a failure that comes after it is disposed', async () => {
    const { watch, questions, lines } = watched();
    watch.worktrees([billing()]);
    watch.dispose();
    await questions[0]?.answer({ kind: 'failed', detail: 'HTTP 404: Not Found' });
    expect(lines).toEqual([]);
  });
});

describe('the watch of the pull requests, when a worktree changes branch or goes', () => {
  it('drops the reading of the old branch at once, tells it, and asks for the new branch', async () => {
    const { watch, questions, asked, changes } = watched();
    watch.worktrees([billing()]);
    await questions[0]?.answer(list(pr(220)));
    watch.worktrees([billing('ACME-101-rounding')]);
    expect(watch.readings().has(BILLING)).toBe(false);
    expect(changes()).toBe(2);
    expect(asked()).toEqual([`${BILLING} @ ACME-101-late-fee`, `${BILLING} @ ACME-101-rounding`]);
  });

  it('discards an answer that arrives for a branch the worktree is not on any more, and asks for the new branch after it', async () => {
    const { watch, questions, asked, changes } = watched();
    watch.worktrees([billing()]);
    watch.worktrees([billing('ACME-101-rounding')]);
    await questions[0]?.answer(list(pr(220)));
    expect(watch.readings().has(BILLING)).toBe(false);
    expect(changes()).toBe(0);
    expect(asked()).toEqual([`${BILLING} @ ACME-101-late-fee`, `${BILLING} @ ACME-101-rounding`]);
    await questions[1]?.answer(list(pr(221)));
    expect(watch.readings().get(BILLING)).toEqual({ branch: 'ACME-101-rounding', reading: list(pr(221)) });
  });

  it('forgets a worktree that is gone, with what it knew of its pull request, and tells it', async () => {
    const { watch, questions, changes } = watched();
    watch.worktrees([billing(), webApp()]);
    await questions[0]?.answer(list(pr(220)));
    await questions[1]?.answer(list(pr(58)));
    watch.worktrees([webApp()]);
    expect([...watch.readings().keys()]).toEqual([WEB_APP]);
    expect(changes()).toBe(3);
  });

  it('discards the answer for a worktree that went while it was asked, and does not ask for one that went while it waited', async () => {
    const { watch, questions, asked } = watched();
    watch.worktrees([billing(), webApp()]);
    watch.worktrees([]);
    await questions[0]?.answer(list(pr(220)));
    expect(watch.readings().size).toBe(0);
    expect(asked()).toHaveLength(1);
  });
});

describe('the watch of the pull requests, its queue', () => {
  it('does not put again in the queue a worktree that already waits there', async () => {
    const { watch, questions, asked } = watched();
    watch.worktrees([billing(), webApp()]);
    watch.worktrees([billing(), webApp()]);
    watch.worktrees([billing(), webApp()]);
    await questions[0]?.answer(list());
    await questions[1]?.answer(list());
    await questions[2]?.answer(list());
    // The one being asked enters again, once; the one that waits does not.
    expect(asked()).toEqual([`${BILLING} @ ACME-101-late-fee`, `${WEB_APP} @ ACME-201-invoice-filters`, `${BILLING} @ ACME-101-late-fee`]);
  });

  it('puts a worktree whose question is on in the queue again, at the next reading of the Stories, and asks it after the answer', async () => {
    const { watch, questions, asked } = watched();
    watch.worktrees([billing(), webApp()]);
    watch.worktrees([billing(), webApp()]);
    expect(asked()).toEqual([`${BILLING} @ ACME-101-late-fee`]);
    await questions[0]?.answer(list(pr(220)));
    await questions[1]?.answer(list(pr(58)));
    expect(asked()).toEqual([`${BILLING} @ ACME-101-late-fee`, `${WEB_APP} @ ACME-201-invoice-filters`, `${BILLING} @ ACME-101-late-fee`]);
  });

  it('puts a worktree whose question is on in the queue again once only, however many readings of the Stories come before the answer', async () => {
    const { watch, questions, asked } = watched();
    watch.worktrees([billing()]);
    watch.worktrees([billing()]);
    watch.worktrees([billing()]);
    await questions[0]?.answer(list(pr(220)));
    await questions[1]?.answer(list(pr(220)));
    expect(asked()).toHaveLength(2);
  });

  it('puts again in the queue a worktree that is being asked, and asks it after the answer, behind the ones that waited before', async () => {
    const { watch, questions, asked } = watched();
    watch.worktrees([billing(), webApp()]);
    watch.worktrees([billing('ACME-101-rounding'), webApp()]);
    await questions[0]?.answer(list());
    await questions[1]?.answer(list());
    expect(asked()).toEqual([`${BILLING} @ ACME-101-late-fee`, `${WEB_APP} @ ACME-201-invoice-filters`, `${BILLING} @ ACME-101-rounding`]);
  });
});

describe('the watch of the pull requests, turned off', () => {
  it('asks nothing more, keeps no answer and tells nothing after it is disposed', async () => {
    const { watch, questions, asked, changes } = watched();
    watch.worktrees([billing(), webApp()]);
    watch.dispose();
    await questions[0]?.answer(list(pr(220)));
    watch.worktrees([billing(), webApp(), sharedTypes()]);
    expect(asked()).toHaveLength(1);
    expect(watch.readings().size).toBe(0);
    expect(changes()).toBe(0);
  });
});

/** A pull request of a branch in this state, with no checks. */
function prIn(number: number, state: 'open' | 'draft' | 'merged' | 'closed'): PullRequest {
  return { ...pr(number), state: state === 'merged' ? 'MERGED' : state === 'closed' ? 'CLOSED' : 'OPEN', isDraft: state === 'draft' };
}

const failure: PrListReading = { kind: 'failed', detail: 'HTTP 502: Bad Gateway' };

/** Answers every question that is held, in order, until none is left, with what `answer` gives for its path. */
async function answerAll(held: Pick<ReturnType<typeof heldGh>, 'questions'>, answer: (path: string) => PrListReading, from = 0): Promise<number> {
  let index = from;
  for (; index < held.questions.length; index++) {
    const question = held.questions[index];
    await question?.answer(answer(question.worktree));
  }
  return index;
}

describe('the watch of the pull requests, every 5 minutes', () => {
  it('asks again, every 5 minutes from when it was made, for each worktree whose pull request is open or a draft, and for none that is merged, closed or has none', async () => {
    const all = watched();
    const { watch, asked, clock } = all;
    const fourth = '/workspace/z-tickets/ACME-300/ACME-301/billing-api';
    const answers = new Map<string, PrListReading>([
      [BILLING, list(prIn(220, 'open'))],
      [WEB_APP, list(prIn(58, 'draft'))],
      [SHARED_TYPES, list(prIn(31, 'merged'))],
      [fourth, list(prIn(12, 'closed'))],
    ]);
    const fifth = '/workspace/z-tickets/ACME-300/ACME-302/web-app';
    watch.worktrees([billing(), webApp(), sharedTypes(), { path: fourth, branch: 'ACME-301-old' }, { path: fifth, branch: 'ACME-302-none' }]);
    let answered = await answerAll(all, (path) => answers.get(path) ?? list());
    expect(asked()).toHaveLength(5);

    await clock.advance(PR_REREAD_INTERVAL_MS - 1);
    expect(asked()).toHaveLength(5);
    await clock.advance(1);
    answered = await answerAll(all, (path) => answers.get(path) ?? list(), answered);
    expect(asked().slice(5)).toEqual([`${BILLING} @ ACME-101-late-fee`, `${WEB_APP} @ ACME-201-invoice-filters`]);

    await clock.advance(PR_REREAD_INTERVAL_MS);
    await answerAll(all, (path) => answers.get(path) ?? list(), answered);
    expect(asked().slice(7)).toEqual([`${BILLING} @ ACME-101-late-fee`, `${WEB_APP} @ ACME-201-invoice-filters`]);
  });

  it('stops asking for a pull request that was open and is merged at the reading of the cycle', async () => {
    const all = watched();
    const { watch, asked, clock } = all;
    watch.worktrees([billing()]);
    const answered = await answerAll(all, () => list(prIn(220, 'open')));
    await clock.advance(PR_REREAD_INTERVAL_MS);
    await answerAll(all, () => list(prIn(220, 'merged')), answered);
    await clock.advance(PR_REREAD_INTERVAL_MS);
    expect(asked()).toHaveLength(2);
  });

  it('asks again for a no access whose last good reading on the same branch was open or a draft, every 5 minutes while it fails, writing a line each time, and shows the data again when one goes well', async () => {
    const all = watched();
    const { watch, asked, clock, lines } = all;
    watch.worktrees([webApp()]);
    let answered = await answerAll(all, () => list(prIn(58, 'draft')));
    await clock.advance(PR_REREAD_INTERVAL_MS);
    answered = await answerAll(all, () => failure, answered);
    expect(watch.readings().get(WEB_APP)?.reading).toEqual(failure);
    await clock.advance(PR_REREAD_INTERVAL_MS);
    answered = await answerAll(all, () => failure, answered);
    expect(lines).toEqual([`${WEB_APP}: HTTP 502: Bad Gateway`, `${WEB_APP}: HTTP 502: Bad Gateway`]);
    await clock.advance(PR_REREAD_INTERVAL_MS);
    await answerAll(all, () => list(prIn(58, 'draft')), answered);
    expect(asked()).toHaveLength(4);
    expect(watch.readings().get(WEB_APP)?.reading).toEqual(list(prIn(58, 'draft')));
  });

  it('does not ask again for a no access that never went well on its branch', async () => {
    const all = watched();
    const { watch, asked, clock } = all;
    watch.worktrees([webApp()]);
    await answerAll(all, () => failure);
    await clock.advance(PR_REREAD_INTERVAL_MS);
    expect(asked()).toHaveLength(1);
  });

  it('does not ask again for a no access whose last good reading was merged, closed or no pull request', async () => {
    for (const before of [list(prIn(58, 'merged')), list(prIn(58, 'closed')), list()]) {
      const all = watched();
    const { watch, asked, clock } = all;
      // The worktree enters again while its question is on: the second question, for the same branch, fails.
      watch.worktrees([webApp()]);
      watch.worktrees([webApp()]);
      const answered = await answerAll(all, (path) => (asked().length === 1 && path === WEB_APP ? before : failure));
      expect(watch.readings().get(WEB_APP)?.reading).toEqual(failure);
      await clock.advance(PR_REREAD_INTERVAL_MS);
      expect(asked()).toHaveLength(answered);
    }
  });

  it('forgets that the pull request was open when the worktree goes to another branch, also when it comes back', async () => {
    const all = watched();
    const { watch, asked, clock } = all;
    watch.worktrees([webApp()]);
    let answered = await answerAll(all, () => list(prIn(58, 'draft')));
    // Back before the other branch is asked: no reading that went well on it says anything.
    watch.worktrees([webApp('ACME-201-other')]);
    watch.worktrees([webApp()]);
    answered = await answerAll(all, () => failure, answered);
    await clock.advance(PR_REREAD_INTERVAL_MS);
    expect(asked()).toHaveLength(answered);
  });

  it('cancels its clock when it is disposed, and asks nothing after', async () => {
    const all = watched();
    const { watch, asked, clock } = all;
    watch.worktrees([billing()]);
    await answerAll(all, () => list(prIn(220, 'open')));
    watch.dispose();
    expect(clock.pending()).toBe(0);
    await clock.advance(PR_REREAD_INTERVAL_MS);
    expect(asked()).toHaveLength(1);
  });
});

describe('the watch of the pull requests, at the Sync the user asked for', () => {
  it('asks again for every worktree it is handed, whatever the reading: open, draft, merged, closed, no pull request and no access', async () => {
    const all = watched();
    const { watch, asked } = all;
    const merged = '/workspace/z-tickets/ACME-300/ACME-301/billing-api';
    const closed = '/workspace/z-tickets/ACME-300/ACME-302/web-app';
    const noPr = '/workspace/z-tickets/ACME-300/ACME-303/shared-types';
    const answers = new Map<string, PrListReading>([
      [BILLING, list(prIn(220, 'open'))],
      [WEB_APP, list(prIn(58, 'draft'))],
      [SHARED_TYPES, failure],
      [merged, list(prIn(31, 'merged'))],
      [closed, list(prIn(12, 'closed'))],
      [noPr, list()],
    ]);
    const paths = [BILLING, WEB_APP, SHARED_TYPES, merged, closed, noPr];
    watch.worktrees([billing(), webApp(), sharedTypes(), { path: merged, branch: 'ACME-301-old' }, { path: closed, branch: 'ACME-302-gone' }, { path: noPr, branch: 'ACME-303-new' }]);
    const answered = await answerAll(all, (path) => answers.get(path) ?? list());
    watch.sync(paths);
    await answerAll(all, () => list(), answered);
    expect(asked().slice(answered)).toEqual([
      `${BILLING} @ ACME-101-late-fee`,
      `${WEB_APP} @ ACME-201-invoice-filters`,
      `${SHARED_TYPES} @ ACME-202-filter-types`,
      `${merged} @ ACME-301-old`,
      `${closed} @ ACME-302-gone`,
      `${noPr} @ ACME-303-new`,
    ]);
  });

  it('shows the pull request that a worktree with none has after the answer, and tells it', async () => {
    const all = watched();
    const { watch, changes } = all;
    watch.worktrees([sharedTypes()]);
    const answered = await answerAll(all, () => list());
    watch.sync([SHARED_TYPES]);
    await answerAll(all, () => list(prIn(31, 'open')), answered);
    expect(watch.readings().get(SHARED_TYPES)?.reading).toEqual(list(prIn(31, 'open')));
    expect(changes()).toBe(2);
  });

  it('does not put again in the queue a worktree that waits there, and puts again the one being asked, once', async () => {
    const { watch, questions, asked } = watched();
    watch.worktrees([billing(), webApp()]);
    watch.sync([BILLING, WEB_APP]);
    watch.sync([BILLING, WEB_APP]);
    await questions[0]?.answer(list());
    await questions[1]?.answer(list());
    await questions[2]?.answer(list());
    expect(asked()).toEqual([`${BILLING} @ ACME-101-late-fee`, `${WEB_APP} @ ACME-201-invoice-filters`, `${BILLING} @ ACME-101-late-fee`]);
  });

  it('asks nothing for a path that is not a worktree on a branch of the last reading of the Stories', async () => {
    const all = watched();
    const { watch, asked } = all;
    watch.worktrees([billing()]);
    const answered = await answerAll(all, () => list());
    watch.sync([WEB_APP]);
    await watch.idle();
    expect(asked()).toHaveLength(answered);
  });

  it('asks nothing after it is disposed', async () => {
    const all = watched();
    const { watch, asked } = all;
    watch.worktrees([billing()]);
    const answered = await answerAll(all, () => list());
    watch.dispose();
    watch.sync([BILLING]);
    expect(asked()).toHaveLength(answered);
  });
});
