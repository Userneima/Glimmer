import type { Editor } from '@tiptap/core';

/** Set on the notice sent when the editor switches to another diary. */
export const DOCUMENT_SWAP = 'documentSwap';

export const editLinkEvent = 'glimmer:edit-link';
/** Opens the address field for the selection, from the menu button or the shortcut. */
export const editLink = (editor: Editor) => editor.view.dom.dispatchEvent(new CustomEvent(editLinkEvent));
