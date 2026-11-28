/** An error notice (DESIGN.md C11) with its button, and the line that goes to the output channel with the detail. */
export interface Warning {
  text: string;
  button: string;
  outputLine: string;
}

/** The button of every error notice: it opens the output channel `Ticketree`. */
export const SHOW_OUTPUT = 'Show output';
