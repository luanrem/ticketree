import { firstLineOf } from './first-line.ts';
import { isHttpAddress } from './issue-link.ts';
import type { DiskPort } from './ports.ts';
import { stateDir } from './stories.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/** The doc link of a Story: its address, and the name as it was typed, which is `""` when it was left blank. */
export interface DocLink {
  url: string;
  name: string;
}

/** The doc links read, by the whole key of the Story. */
export type DocLinks = ReadonlyMap<string, DocLink>;

/** The file of the doc links, inside the state folder. */
const LINKS_FILE = 'doc-links.json';
const LINKS_FILE_VERSION = 1;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** What the text of the file of the doc links says: its links, or why it cannot be read (one line). */
export type DocLinksReading = { kind: 'readable'; links: Map<string, DocLink> } | { kind: 'unreadable'; detail: string };

/** Reads the text of the file of the doc links. A file the extension does not understand is unreadable, never partly read. */
export function parseDocLinks(text: string): DocLinksReading {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return { kind: 'unreadable', detail: `not valid JSON: ${firstLineOf(error)}` };
  }
  if (!isObject(data)) return { kind: 'unreadable', detail: 'not a JSON object' };
  const { version, links } = data;
  if (version !== LINKS_FILE_VERSION) return { kind: 'unreadable', detail: `unknown version ${JSON.stringify(version) ?? 'missing'}` };
  if (!isObject(links)) return { kind: 'unreadable', detail: '"links" is not an object' };
  const read = new Map<string, DocLink>();
  for (const [key, link] of Object.entries(links)) {
    if (!isObject(link)) return { kind: 'unreadable', detail: `the link of ${key} is not an object` };
    const { url, name } = link;
    if (typeof url !== 'string') return { kind: 'unreadable', detail: `the url of ${key} is not text` };
    if (typeof name !== 'string') return { kind: 'unreadable', detail: `the name of ${key} is not text` };
    // The same rule as the box that takes the address: a link that would not open is not read.
    if (!isHttpAddress(url)) return { kind: 'unreadable', detail: `the url of ${key} is not an http or https address` };
    read.set(key, { url, name });
  }
  return { kind: 'readable', links: read };
}

/** The text of the file of the doc links. */
export function formatDocLinks(links: DocLinks): string {
  return `${JSON.stringify({ version: LINKS_FILE_VERSION, links: Object.fromEntries(links) }, null, 2)}\n`;
}

/** The description of the row Doc: `not set` with no link, the name, and with the name in blank the host of the address. */
export function docLinkDescription(link: DocLink | undefined): string {
  if (link === undefined) return 'not set';
  if (link.name.trim() !== '') return link.name;
  // The host is worked out each time, so a new address shows its own host; an address the URL parser refuses shows whole.
  try {
    return new URL(link.url.trim()).hostname;
  } catch {
    return link.url;
  }
}

/** The doc links of the file in the state folder: a file that is not there is no links; one that cannot be read gives the read notice. */
export type DocLinksFile = { kind: 'readable'; links: Map<string, DocLink> } | { kind: 'unreadable'; warning: Warning };

/** Reads the doc links from the state folder (`storiesRoot/.ticketree`). It never writes: a file that cannot be read stays as it was. */
export async function readDocLinks(disk: DiskPort, storiesRoot: string): Promise<DocLinksFile> {
  const path = `${storiesRoot}/${stateDir}/${LINKS_FILE}`;
  const reading = await disk.tryReadText(path);
  if (reading.kind === 'missing') return { kind: 'readable', links: new Map() };
  const file: DocLinksReading = reading.kind === 'text' ? parseDocLinks(reading.text) : { kind: 'unreadable', detail: reading.detail };
  if (file.kind === 'readable') return file;
  return { kind: 'unreadable', warning: { text: 'Could not read the doc links.', button: SHOW_OUTPUT, outputLine: `${path}: ${file.detail}` } };
}
