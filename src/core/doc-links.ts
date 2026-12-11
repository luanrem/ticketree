import { firstLineOf } from './first-line.ts';
import { isHttpAddress } from './issue-link.ts';
import { parseIssueKey } from './issue-key.ts';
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

/** The command of the button `Set doc link…` of the row Doc, and of the click on that row with no link; it takes the row (DESIGN.md C4). */
export const SET_DOC_LINK = { command: 'ticketree.setDocLink', title: 'Set doc link…' } as const;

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
    // Kept without the spaces around it, as `Set doc link…` saves it, so a file edited by hand shows and opens the same address.
    read.set(key, { url: url.trim(), name });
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

/** What a box of `Set doc link…` shows (DESIGN.md C12). */
export interface DocLinkBox {
  title: string;
  prompt: string;
  /** Undefined for no placeholder. */
  placeHolder?: string;
  value: string;
}

/** The two boxes of `Set doc link…` for the Story with this whole key, filled with the link it has: the address first, then the name. */
export function docLinkBoxes(storyKey: string, current: DocLink | undefined): { address: DocLinkBox; name: DocLinkBox } {
  const title = `Set doc link of ${parseIssueKey(storyKey)?.shortKey ?? storyKey}`;
  return {
    address: { title, prompt: 'Enter the address of the doc.', placeHolder: 'https://docs.example/late-fees', value: current?.url ?? '' },
    name: { title, prompt: 'Enter a name for the link, or leave it blank to use the host.', value: current?.name ?? '' },
  };
}

/** Why the box of the address refuses this text, or undefined when it takes it. A blank address is taken: it removes the link. */
export function docLinkAddressError(value: string): string | undefined {
  return value.trim() === '' || isHttpAddress(value) ? undefined : 'Enter an http or https address.';
}

/** What the address taken by the first box comes to: removing the link when it is blank, or else asking the name for it, kept without the spaces around it. */
export function addressAnswer(text: string): { kind: 'remove' } | { kind: 'askName'; url: string } {
  const url = text.trim();
  return url === '' ? { kind: 'remove' } : { kind: 'askName', url };
}

/** The link with the name as it was typed, without the spaces around it; `""` when it was left blank, so the host is worked out each time it shows. */
export function namedDocLink(url: string, name: string): DocLink {
  return { url, name: name.trim() };
}

/** The links with the one of this Story set, changed, or removed with undefined. The others stay, those of Stories whose folder is gone too. */
export function withDocLink(links: DocLinks, storyKey: string, link: DocLink | undefined): Map<string, DocLink> {
  const next = new Map(links);
  if (link === undefined) next.delete(storyKey);
  else next.set(storyKey, link);
  return next;
}

/** The doc links of the file in the state folder: a file that is not there is no links; one that cannot be read gives the read notice. */
export type DocLinksFile = { kind: 'readable'; links: Map<string, DocLink> } | { kind: 'unreadable'; warning: Warning };

function linksPath(storiesRoot: string): string {
  return `${storiesRoot}/${stateDir}/${LINKS_FILE}`;
}

/** Reads the doc links from the state folder (`storiesRoot/.ticketree`). It never writes: a file that cannot be read stays as it was. */
export async function readDocLinks(disk: DiskPort, storiesRoot: string): Promise<DocLinksFile> {
  const path = linksPath(storiesRoot);
  const reading = await disk.tryReadText(path);
  if (reading.kind === 'missing') return { kind: 'readable', links: new Map() };
  const file: DocLinksReading = reading.kind === 'text' ? parseDocLinks(reading.text) : { kind: 'unreadable', detail: reading.detail };
  if (file.kind === 'readable') return file;
  return { kind: 'unreadable', warning: { text: 'Could not read the doc links.', button: SHOW_OUTPUT, outputLine: `${path}: ${file.detail}` } };
}

/**
 * Sets the link of the Story in the file of the state folder, or removes it with undefined, and hands back the notice when that fails. The file is read again first, so a change
 * by hand since the last reading is kept. A file that cannot be read gives the read notice and is never written; the folder and the file are only created for a link to save.
 */
export async function saveDocLink(disk: DiskPort, storiesRoot: string, storyKey: string, link: DocLink | undefined): Promise<Warning | undefined> {
  const reading = await readDocLinks(disk, storiesRoot);
  if (reading.kind === 'unreadable') return reading.warning;
  // Removing a link the file does not have changes nothing, so a missing file is not created for it.
  if (link === undefined && !reading.links.has(storyKey)) return undefined;
  const path = linksPath(storiesRoot);
  return disk.writeText(path, formatDocLinks(withDocLink(reading.links, storyKey, link))).then(
    () => undefined,
    (error: unknown): Warning => ({ text: 'Could not save the doc link.', button: SHOW_OUTPUT, outputLine: `${path}: ${firstLineOf(error)}` }),
  );
}
