// Kit bag: the words and small rules shared by the server and the pages (docs/REFERENCE.md "Gear, faults
// and panic cards", docs/CREATIVE-TOOLS-PLAN.md part 3). Pure, no bindings. Photo and video gear
// only: AV gear is never loaned here. Overdue is a neutral word, never red, never a nag.
import type { GearJob } from './gear.js';

/** The jobs whose gear can be taken out. */
export const KIT_JOBS: readonly GearJob[] = ['photo', 'video'];
export const isKitJob = (job: string): boolean => KIT_JOBS.includes(job as GearJob);

/** How long an item goes out for when nothing says otherwise (a day after a shoot, else a week). */
export const DEFAULT_LOAN_DAYS = 7;
export const MAX_LOAN_DAYS = 60;
export const MAX_KIT_PER_TAKE = 12;

export interface KitLoan {
	id: string;
	gearId: string;
	/** First name only on anything a volunteer reads. */
	who: string;
	/** True when the signed-in person holds it (the full rota name never leaves the server). */
	mine: boolean;
	shootId: string;
	takenAt: string;
	dueOn: string;
	note: string;
}

export const addDays = (iso: string, n: number): string => {
	const d = new Date(`${iso}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
};

const DAY_WORDS = new Intl.DateTimeFormat('en-US', {
	weekday: 'short',
	day: 'numeric',
	month: 'short',
	timeZone: 'UTC'
});
/** "Tue, Dec 9" (DESIGN.md "Dates"). */
export const dayWords = (iso: string): string => DAY_WORDS.format(new Date(`${iso}T00:00:00Z`));

/** "In the cupboard" or "With Sam, back by Tue, Dec 9" (and "was due back" once it has passed). */
export function loanWords(loan: KitLoan | null | undefined, today: string): string {
	if (!loan) return 'In the cupboard';
	const who = loan.mine ? 'You have it' : `With ${loan.who}`;
	return loan.dueOn < today
		? `${who}, due back ${dayWords(loan.dueOn)}`
		: `${who}, back by ${dayWords(loan.dueOn)}`;
}

export const isPastDue = (loan: Pick<KitLoan, 'dueOn'>, today: string): boolean =>
	loan.dueOn < today;

/** The due date a person may type: today to MAX_LOAN_DAYS ahead, else the default. */
export function cleanDueOn(raw: string, today: string): string {
	const v = raw.trim();
	if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`)))
		return addDays(today, DEFAULT_LOAN_DAYS);
	if (v < today) return addDays(today, DEFAULT_LOAN_DAYS);
	return v > addDays(today, MAX_LOAN_DAYS) ? addDays(today, MAX_LOAN_DAYS) : v;
}

export const cleanKitNote = (s: string): string => s.replace(/\s+/g, ' ').trim().slice(0, 140);

export const TAKE_WORDS: Record<string, string> = {
	missing: 'That item is not on the list any more.',
	not_kit: 'Only photo and video kit can be taken out here.',
	taken: 'Someone has just taken that one. It shows who now.',
	none: 'Pick at least one item.'
};
