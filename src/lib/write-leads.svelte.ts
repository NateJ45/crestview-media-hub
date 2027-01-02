// The note behind a "Who can" line (docs/DESIGN.md "Who can"): what it is about and who it is for.
// `ui/WhoCan.svelte` opens it, and so may anything that looks pressable and is not for this reader (a
// "1 needed", a name in a schedule): `writeToLeads({ can: 'on', team, about })`. There is one sheet
// (`frame/WriteLeads.svelte`), over whatever panel it was opened from. It is put on the page the first
// time somebody reaches for it, so the frame does not carry it and no other page pays for it.
import { mount } from 'svelte';
import { toast } from '#lib/toast.svelte.js';
import type { WhoCanWhat } from '#lib/who-can.js';

export interface LeadNote {
	/** The thing they may not do: a key of WHO_CAN. */
	can: WhoCanWhat;
	/** The team it is about. */
	team: string;
	/** What was on screen, in a few words: the note starts with it ("Camera, Sunday, January 10"). */
	about: string;
	/** The page it is about (its path), when a leader has to open it to put it right: a guide. */
	link: string;
	/** What it was opened from: the sheet grows out of it. */
	from: HTMLElement | null;
}

class WriteLeads {
	note = $state.raw<LeadNote | null>(null);
}
export const writeLeads = new WriteLeads();

let sheet: Promise<unknown> | null = null;
/** Fetches the sheet and puts it on the page, closed: once, as soon as somebody reaches for a button
 *  that opens it. A download that failed is tried again at the next press. */
export function writeSheet(): Promise<unknown> {
	sheet ??= import('#lib/components/frame/WriteLeads.svelte').then((m) =>
		mount(m.default, { target: document.body })
	);
	sheet.catch(() => (sheet = null));
	return sheet;
}

export function writeToLeads(note: Pick<LeadNote, 'can'> & Partial<LeadNote>): void {
	writeLeads.note = { team: 'av', about: '', link: '', from: null, ...note };
	writeSheet().catch(() => {
		writeLeads.note = null;
		toast.show({ message: 'This did not open. Check your connection.', tone: 'error' });
	});
}
