import { SET_TITLE } from './titles.ts';
import { UPDATE_STORY } from './update-picker.ts';

/** The command of the button `ellipsis` "More…" of the row `story`; it takes the row, whose label is the title of the picker (DESIGN.md C4 and C14). */
export const STORY_MORE = { command: 'ticketree.storyMore', title: 'More…' } as const;

/** An item of the picker of "More…": what it shows, and the command of the menu of the Story that choosing it runs with the row. */
export interface StoryMoreItem {
  label: string;
  command: string;
}

/** The items of the picker of "More…", in order: the ones of the context menu of the row `story`, which the features that come after this one only add to (DESIGN.md C14). */
export const STORY_MORE_ITEMS: readonly StoryMoreItem[] = [
  { label: UPDATE_STORY.title, command: UPDATE_STORY.command },
  { label: SET_TITLE.title, command: SET_TITLE.command },
];
