/** A confirmation (DESIGN.md C13) as plain data: the question, one fact per line of the detail, and the main button, which has the verb of the question. The button to cancel is VS Code's. */
export interface Confirmation {
  title: string;
  detail: string;
  button: string;
}
