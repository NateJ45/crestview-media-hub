// One small change, saved the moment it is made (docs/DESIGN.md "Quick controls"): the post, the
// toast that says what happened, and Undo where putting it back is safe. For the controls that have
// no Save button of their own: QuickPick, QuickSelect, QuickEdit, a Switch. The action is always one
// that already exists and checks who may; nothing here decides that.
import { sendAction } from './enhance.js';
import { reloadPage } from '#lib/reload.js';
import { toast } from '#lib/toast.svelte.js';

export interface QuickSave {
	action: string;
	fields: Record<string, string>;
	/** What the toast says; left out, the action's own message. */
	said?: string;
	/** The fields that put it back. Left out when it cannot be: then no Undo is offered. */
	undo?: Record<string, string>;
	/**
	 * After a save, a refusal and an Undo (`undone`): show what it is now, and read again whatever
	 * the page's own data does not carry.
	 */
	after?: (undone: boolean) => void;
}

const NOT_SAVED = 'That did not save. Please try again.';

/** True once it is saved. A refusal is said in a toast, in the action's own words. */
export async function quickSave(s: QuickSave): Promise<boolean> {
	try {
		const message = await sendAction(s.action, s.fields, NOT_SAVED);
		const { undo } = s;
		toast.show({
			message: s.said || message || 'Saved.',
			tone: 'ok',
			undo: undo
				? async () => {
						await sendAction(s.action, undo);
						s.after?.(true);
						void reloadPage().catch(() => {});
					}
				: undefined
		});
		return true;
	} catch (e) {
		toast.show({ message: (e as Error).message, tone: 'error' });
		return false;
	} finally {
		s.after?.(false);
		// The write is in: the page's own data follows and never holds the control.
		void reloadPage().catch(() => {});
	}
}
