/** The kinds of row (`contextValue`) of DESIGN.md C4 that the tree has so far. */
export type RowKind = 'story' | 'subtask' | 'branch' | 'otherFolders' | 'otherFolder' | 'referenceAlert' | 'referenceGroup' | 'referenceRepo';

/** A row of the tree as plain data, with the fields of DESIGN.md C3 and C4. The thin layer only converts it. */
export interface Row {
  /** Does not change between readings, so VS Code keeps open what the user opened. */
  id: string;
  kind: RowKind;
  label: string;
  /** Ranges of the label drawn highlighted, as `[start, end)`. */
  highlights: [number, number][];
  description: string;
  /** A codicon id. */
  icon: string;
  /** A theme colour id; undefined for the default colour. */
  iconColor: string | undefined;
  /** A theme colour id for the whole label, given by a file decoration at the address of the row (DESIGN.md principle 6); undefined for the default colour. */
  labelColor: string | undefined;
  /** Undefined for no tooltip. */
  tooltip: string | undefined;
  /** `none` is a row with no arrow. */
  initialState: 'none' | 'collapsed' | 'expanded';
  children: Row[];
}

/** The scheme of the addresses of the rows, which only the decoration of the label uses (docs/reference/settings.md). */
export const ROW_SCHEME = 'ticketree';

/** The address that stands for a row, as a file decoration provider is asked about it: the id of the row, so it does not change between readings. */
export function rowAddress(row: Row): { scheme: string; path: string } {
  return { scheme: ROW_SCHEME, path: `/${row.id}` };
}

/** The colour of the label of the row that has this address, at any depth; undefined when no row has it or the row has no colour. */
export function labelColorAt(rows: Row[], address: { scheme: string; path: string }): string | undefined {
  for (const row of rows) {
    const own = rowAddress(row);
    if (own.scheme === address.scheme && own.path === address.path) return row.labelColor;
    const inside = labelColorAt(row.children, address);
    if (inside !== undefined) return inside;
  }
  return undefined;
}
