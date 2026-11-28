/** What the extension reads from an issue file (`ticket.md`). A field it does not find is an empty string. */
export interface IssueFile {
  summary: string;
  status: string;
  key: string;
  type: string;
  parent: string;
  /** The date of the "Fetched from Jira on" line, as written. */
  fetchedOn: string;
}

// The format of each line is not fixed (skills write it), so a field is the first line that starts with
// its name, bold or not, followed by a colon: `Summary: x`, `**Summary:** x`, `**Summary**: x`.
function fieldPattern(name: string): RegExp {
  return new RegExp(`^\\s*(?:\\*\\*)?${name}(?:\\*\\*)?\\s*:(?:\\*\\*)?(.*)$`);
}

const FIELDS = {
  summary: fieldPattern('Summary'),
  status: fieldPattern('Status'),
  key: fieldPattern('Key'),
  type: fieldPattern('Type'),
  parent: fieldPattern('Parent'),
};

const FETCH_LINE = /^\s*Fetched from Jira on\s+(\S.*)$/;

/** Reads the fields of an issue file. Never throws: what is not found is left blank. */
export function readIssueFile(text: string): IssueFile {
  const file: IssueFile = { summary: '', status: '', key: '', type: '', parent: '', fetchedOn: '' };
  const found = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    for (const [field, pattern] of Object.entries(FIELDS)) {
      const match = found.has(field) ? null : pattern.exec(line);
      if (!match) continue;
      found.add(field);
      file[field as keyof typeof FIELDS] = (match[1] ?? '').trim();
    }
    if (!found.has('fetchedOn')) {
      const fetched = FETCH_LINE.exec(line);
      if (fetched) {
        found.add('fetchedOn');
        file.fetchedOn = (fetched[1] ?? '').trim();
      }
    }
  }
  return file;
}

/** The whole key and the Summary of the issue, as the tooltips show them; only the key when there is no issue file or no Summary. */
export function keyAndSummary(key: string, issue: IssueFile | undefined): string {
  return issue?.summary ? `${key} ${issue.summary}` : key;
}
