/** An error notice (DESIGN.md C11) with its button, and the line that goes to the output channel with the detail. */
export interface Warning {
  text: string;
  button: string;
  outputLine: string;
  /** More lines for the output channel, written in order after `outputLine`: the whole error of git, for example. A notice with only the one line leaves it out. */
  moreOutputLines?: readonly string[];
}

/** The button of every error notice: it opens the output channel `Ticketree`. */
export const SHOW_OUTPUT = 'Show output';

/** A notice (DESIGN.md C11) that tells something and asks nothing: `window.showInformationMessage`, with no button and no detail for the output channel. */
export interface Notice {
  text: string;
}
