// The service page's "Your part" (docs/SERVICE-PAGE-PLAN.md section 2 "Header"): what the signed-in
// person holds on one date and the answers they can give about it. Types and the small pure words
// only; the reads are `src/lib/server/service-page/your-part.ts`, the writes `own-actions.ts`.

/** One job on the rota (AV or Creative), with the words the sheet shows. */
export interface OwnJob {
	job: string;
	service: string;
	time: string | null;
	arrive: string | null;
	room: string;
	tone: string | null;
}

/** The person's rota row for the date: the jobs and the answer to "I'll be there". */
export interface OwnRota {
	/** The service row's id: what the confirm and "can't make it" actions post. */
	id: string;
	jobs: OwnJob[];
	confirmed: boolean;
	/** A stored yes that no longer counts because the jobs changed: "Say it again?". */
	lapsed: boolean;
	/** The person marked themselves away: no answer is asked. */
	away: boolean;
}

export interface OwnSong {
	id: number;
	title: string;
	songKey: string;
	/** The person's own key for the song ('' = none given). */
	myKey: string;
}

/** A band seat on the date, with the person's own answers about it. */
export interface OwnSeat {
	serviceKey: string;
	/** "Contemporary", "Traditional" or a special service's own name. */
	name: string;
	position: string;
	callTime: string;
	confirmed: boolean;
	declined: boolean;
	learned: boolean;
	rehearsal: { words: string; note: string; answer: '' | 'yes' | 'no' } | null;
	songs: OwnSong[];
}

export interface OwnHere {
	/** The window for "I'm here" is open and the person is on today's rota. */
	checkedInAt: string | null;
	opensWords: string;
}

export interface YourPart {
	date: string;
	/** The date is today. */
	today: boolean;
	/** The date has gone: nothing can be answered. */
	past: boolean;
	/** A guardian looking at a child's hub: shown, never answered for them. */
	acting: boolean;
	rota: OwnRota[];
	seats: OwnSeat[];
	/** The person's answer to "Can you sing?" for the date; null when they are not on the choir. */
	choir: { answer: '' | 'yes' | 'no' } | null;
	here: OwnHere | null;
}

/** May the sheet ask anything: not a gone date, and not on a child's behalf. */
export const mayAnswer = (p: Pick<YourPart, 'past' | 'acting'>): boolean => !p.past && !p.acting;

/** Words for the person's answer on one rota row. */
export function rotaAnswerWords(r: Pick<OwnRota, 'confirmed' | 'lapsed' | 'away'>): string {
	if (r.away) return 'You are marked away';
	if (r.confirmed) return "You've said you'll be there";
	return r.lapsed ? 'Your jobs changed: say it again?' : 'Not answered yet';
}

/** Words for the person's answer on one band seat. */
export function seatAnswerWords(s: Pick<OwnSeat, 'confirmed' | 'declined'>): string {
	if (s.declined) return "You've said you can't make it";
	return s.confirmed ? "You've said you'll be there" : 'Not answered yet';
}
