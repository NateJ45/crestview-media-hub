// The note behind a "Who can" line (docs/DESIGN.md "Who can"): what it is about and who it is for.
// `ui/WhoCan.svelte` opens it, and so may anything that looks pressable and is not for this reader (a
// "1 needed", a name in a schedule): `writeToLeads({ can: 'on', team, about })`. The frame draws the one
// sheet (`frame/FramePanels.svelte`), over whatever panel it was opened from.
import type { WhoCanWhat } from '#lib/who-can.js';

export interface LeadNote {
	/** The thing they may not do: a key of WHO_CAN. */
	can: WhoCanWhat;
	/** The team it is about. */
	team: string;
	/** What was on screen, in a few words: the note starts with it ("Camera, Sunday, January 10"). */
	about: string;
	/** What it was opened from: the sheet grows out of it. */
	from: HTMLElement | null;
}

class WriteLeads {
	note = $state.raw<LeadNote | null>(null);
}
export const writeLeads = new WriteLeads();

/** The sheet's own code, fetched once: as soon as somebody reaches for a button that opens it. */
let code: Promise<typeof import('#lib/components/frame/WriteLeads.svelte')> | null = null;
export const writeSheet = () => {
	code ??= import('#lib/components/frame/WriteLeads.svelte');
	// A download that failed is tried again at the next press.
	code.catch(() => (code = null));
	return code;
};

export function writeToLeads(note: Pick<LeadNote, 'can'> & Partial<LeadNote>): void {
	writeLeads.note = { team: 'av', about: '', from: null, ...note };
}
