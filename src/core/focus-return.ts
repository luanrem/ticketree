/**
 * Tells when the window gets the focus back (DESIGN.md C4, `Create PR`): only the pass from without focus to with focus counts. A notice of the window state that only changes the
 * activity, with the window already focused, is not a return. The thin layer hands it the focus of each state the window announces; it decides nothing.
 */
export interface FocusReturn {
  /** Takes the focus of the state just announced, keeps it, and says whether it is a return: the window was without the focus and now has it. */
  returned(focused: boolean): boolean;
}

/** A `FocusReturn` that starts from the focus the window has when it is created. */
export function createFocusReturn(focused: boolean): FocusReturn {
  let last = focused;
  return {
    returned(now) {
      const before = last;
      last = now;
      return now && !before;
    },
  };
}
