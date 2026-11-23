/** What the page's actions send back (one shape for goal and decisions). */
export interface Answer {
	form?: string;
	id?: string;
	problem?: string;
	field?: string;
	message?: string;
}

export const STATUS_WORDS = {
	open: { label: 'Open', tone: 'neutral' },
	agreed: { label: 'Agreed', tone: 'info' },
	done: { label: 'Done', tone: 'ok' },
	dropped: { label: 'Dropped', tone: 'neutral' }
} as const;
export type StatusKey = keyof typeof STATUS_WORDS;
