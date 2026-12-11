/** The setting of the issue URL base (docs/reference/settings.md). */
export const ISSUE_URL_BASE_SETTING = 'ticketree.issueUrlBase';

/** The context key that says the issue URL base is valid, which is when `Open in Jira` shows in the menu of a Sub-task (DESIGN.md C14). */
export const ISSUE_URL_BASE_VALID_KEY = 'ticketree.issueUrlBaseValid';

/** The command of the item `Open in Jira` of the menu of a Sub-task; it takes the row (DESIGN.md C14). */
export const OPEN_IN_JIRA = { command: 'ticketree.openInJira', title: 'Open in Jira' } as const;

/** The command of the click on a row that opens an address outside VS Code, as the `issueLink` row does, and of the button `Open` of a `pr` row; it takes the row. It stays out of the command palette. */
export const OPEN_LINK = { command: 'ticketree.openLink', title: 'Open' } as const;

/**
 * Whether the text, without the spaces around it, is an address that opens in the browser: it starts with `http://` or `https://`, in any case, and has a host after that.
 * The one rule for the issue URL base and for the link of the doc.
 */
export function isHttpAddress(value: string): boolean {
  return /^https?:\/\/[^/?#\s]/i.test(value.trim());
}

/** What the setting of the issue URL base comes to: the base when it is valid, and the line for the output channel when it is set and not valid. */
export interface ResolvedIssueUrlBase {
  /** Without the spaces around it; undefined when it is empty or not valid, which is the same as not configured. */
  issueUrlBase: string | undefined;
  /** Says why a value that is set does not count; undefined for a valid or empty one. */
  outputLine: string | undefined;
}

/** Reads the value of `ticketree.issueUrlBase` as it is in the settings. A value that is not a text is taken as empty, so a bad settings.json cannot break the tree. */
export function resolveIssueUrlBase(raw: unknown): ResolvedIssueUrlBase {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (value === '') return { issueUrlBase: undefined, outputLine: undefined };
  if (isHttpAddress(value)) return { issueUrlBase: value, outputLine: undefined };
  return { issueUrlBase: undefined, outputLine: `${ISSUE_URL_BASE_SETTING} is not an http or https address: ${value}` };
}

/** The address of the issue: the base without the slashes at its end, one slash, and the whole key. */
export function issueAddress(issueUrlBase: string, key: string): string {
  return `${issueUrlBase.replace(/\/+$/, '')}/${key}`;
}
