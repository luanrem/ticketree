/**
 * The repo a plan ticket names: the text after the marker line (`**Repo:** \`billing-api\``), without the backticks.
 * Skills write the file, so a plan ticket with no marker line, or nothing after it, gives an empty string and nothing throws.
 */
export function readPlanTicketRepo(text: string, marker: string): string {
  if (marker === '') return '';
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith(marker)) continue;
    const rest = trimmed.slice(marker.length).trim();
    // What a skill writes after the repo, like a branch in parentheses, is not part of its name.
    return rest.startsWith('`') ? (rest.slice(1).split('`')[0] ?? '').trim() : rest;
  }
  return '';
}
