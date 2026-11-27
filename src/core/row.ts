/** The kinds of row (`contextValue`) of DESIGN.md C4 that the tree has so far. */
export type RowKind = 'story' | 'subtask' | 'branch' | 'otherFolders' | 'otherFolder';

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
  /** Undefined for no tooltip. */
  tooltip: string | undefined;
  /** `none` is a row with no arrow. */
  initialState: 'none' | 'collapsed' | 'expanded';
  children: Row[];
}
