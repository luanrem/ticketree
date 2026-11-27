import { describe, expect, it } from 'vitest';
import { readPlanTicketRepo } from './plan-ticket.ts';

const MARKER = '**Repo:**';

describe('readPlanTicketRepo', () => {
  it('reads the repo from the marker line, without the backticks', () => {
    expect(readPlanTicketRepo('# 01: Calculate\n\n**Repo:** `billing-api`\n\n**Sub-task:** `ACME-101`\n', MARKER)).toBe('billing-api');
  });

  it('reads the repo from a marker line that has no backticks', () => {
    expect(readPlanTicketRepo('**Repo:** billing-api\n', MARKER)).toBe('billing-api');
  });

  it('leaves the repo blank when the plan ticket has no marker line', () => {
    expect(readPlanTicketRepo('# 01: Calculate\n\n**Sub-task:** `ACME-101`\n', MARKER)).toBe('');
  });

  it('leaves the repo blank for an empty plan ticket', () => {
    expect(readPlanTicketRepo('', MARKER)).toBe('');
  });

  it('leaves the repo blank when the marker line says nothing', () => {
    expect(readPlanTicketRepo('**Repo:**\n**Repo:**   \n**Repo:** ``\n', MARKER)).toBe('');
  });

  it('reads the first marker line when there are two', () => {
    expect(readPlanTicketRepo('**Repo:** `web-app`\n**Repo:** `billing-api`\n', MARKER)).toBe('web-app');
  });

  it('reads the line of a marker that is configured differently', () => {
    expect(readPlanTicketRepo('**Repo:** `billing-api`\nRepository: `web-app`\n', 'Repository:')).toBe('web-app');
  });

  it('does not read a line that only has the marker in the middle', () => {
    expect(readPlanTicketRepo('Do not forget **Repo:** `billing-api`\n', MARKER)).toBe('');
  });

  it('reads a marker line with leading spaces and Windows line ends', () => {
    expect(readPlanTicketRepo('# 01\r\n  **Repo:**   `billing-api`  \r\n', MARKER)).toBe('billing-api');
  });

  it('keeps only what is inside the backticks when text follows them', () => {
    expect(readPlanTicketRepo('**Repo:** `billing-api` (main)\n', MARKER)).toBe('billing-api');
  });

  it('does not throw on a backtick that is never closed or on text that is not a plan ticket', () => {
    expect(readPlanTicketRepo('**Repo:** `billing-api\n', MARKER)).toBe('billing-api');
    expect(readPlanTicketRepo('\u0000 not a plan ticket �', MARKER)).toBe('');
  });

  it('reads nothing when the marker is blank', () => {
    expect(readPlanTicketRepo('**Repo:** `billing-api`\n', '')).toBe('');
  });
});
