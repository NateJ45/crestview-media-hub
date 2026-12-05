// Coordinator thanks (docs/REFERENCE.md "Thanks"): the reasons, their small XP and the limits. Pure.
export const THANKS_REASONS = [
	{ id: 'stepped-in', label: 'Stepped in at short notice', icon: 'plus', xp: 20 },
	{ id: 'calm', label: 'Calm under pressure', icon: 'target', xp: 15 },
	{ id: 'taught', label: 'Helped someone learn', icon: 'book', xp: 15 },
	{ id: 'great', label: 'Great service', icon: 'medal', xp: 10 },
	{ id: 'backstage', label: 'Behind the scenes', icon: 'layers', xp: 10 }
] as const;

export type ThanksReason = (typeof THANKS_REASONS)[number]['id'];

export const isThanksReason = (v: unknown): v is ThanksReason =>
	THANKS_REASONS.some((r) => r.id === v);

export const reasonInfo = (id: string) =>
	THANKS_REASONS.find((r) => r.id === id) ?? THANKS_REASONS[3];

export const THANKS_NOTE_MAX = 200;
/** People one coordinator can thank in one church day (a team send counts each person). */
export const THANKS_PER_DAY = 60;

export interface Thanks {
	id: string;
	to: string;
	from: string;
	reason: ThanksReason;
	note: string;
	/** yyyy-MM-dd, or '' when it is not about one Sunday. */
	sunday: string;
	createdAt: string;
	seenAt: string | null;
}

export const cleanNote = (v: unknown): string =>
	String(v ?? '')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, THANKS_NOTE_MAX);
