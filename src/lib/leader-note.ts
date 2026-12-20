// "Email my leader" on My Schedule (docs/REFERENCE.md "Email my leader"): what the form reads and
// the one limit both sides check. Pure, no bindings.

export const NOTE_MAX = 1000;

/** One date and team the person is on, with the leaders a note about it goes to. Never an address. */
export interface NoteAbout {
	/** `<date>|<team>` */
	key: string;
	date: string;
	/** "Sound, Traditional, 9:30 am" */
	what: string;
	leaders: { name: string; role: string }[];
}

export interface NoteForm {
	about: NoteAbout[];
	/** Why nothing can be sent just now, in words; '' when it can. */
	off: string;
	/** A linked child's first name is set when replies go to their parent or guardian. */
	guardian: boolean;
}

/** "Josh, AV leader, and Leslie, AV leader" */
export function toWords(leaders: NoteAbout['leaders']): string {
	const all = leaders.map((l) => `${l.name} (${l.role})`);
	return all.length < 2 ? (all[0] ?? '') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
}
