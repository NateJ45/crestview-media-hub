// The usual order of service, one fixed template per service (booth piece C, 2026-11-22).
// Not weekly data: the rota Sheet has no order of service, and a stale weekly order is worse
// than none, so this is "how it usually goes" and says so. Each item has a kind (the coloured
// label bar, like a ProPresenter group) and, where a job does something there, a short cue.
// Generic on purpose (no hymn numbers, no names). This is the code default only: coordinators,
// editors and the worship leader edit the live copy (kind `order`, #lib/order-doc.ts), which
// readers get through getUsualOrders. The "Being checked" mark is a hub setting now;
// orderChecked is only its default.
import type { JobTone, ServiceName } from '#lib/team.js';

export const orderChecked = false;

export type ItemKind = 'song' | 'read' | 'word' | 'talk' | 'media';

/** The label bar's word for each kind, in the order the key lists them. */
export const KINDS: { key: ItemKind; label: string }[] = [
	{ key: 'song', label: 'Music' },
	{ key: 'read', label: 'Reading' },
	{ key: 'word', label: 'Sermon' },
	{ key: 'talk', label: 'Spoken' },
	{ key: 'media', label: 'Media' }
];

export const kindLabel = (k: ItemKind) => KINDS.find((x) => x.key === k)!.label;

export type Cues = Partial<Record<JobTone, string>>;

export interface OrderItem {
	/** Permanent id (#lib/order-doc.ts): the code order uses positions ("0", "1"...); edited items keep theirs. */
	id?: string;
	title: string;
	kind: ItemKind;
	cues: Cues;
	/** This week's order only (#lib/worship.ts): what is sung or read, notes under the heading. */
	detail?: string;
	/** This week's order only: who leads it, as the order of worship says. */
	who?: string;
	/** A hub order only (#lib/service-order.ts): the song's key, read live from the setlist when it is on it. */
	key?: string;
	/** A hub order only: one line per team, `av`, `worship`, `creative`. */
	notes?: Partial<Record<'av' | 'worship' | 'creative', string>>;
	/** This week's order only: where, from the blocking chart. */
	where?: string;
	/** This week's order only: seconds, when a Planning Center plan gives a length. */
	length?: number;
	/**
	 * This week's order only: the planner's own words under this item, cut from her document as
	 * written (#lib/worship-words.ts; the stored text's shape, drawn by DocText). Absent = none.
	 */
	words?: string;
	/** This week's order only: the blocking chart's row for this item, cell by cell as written. */
	chart?: { label: string; value: string }[];
}

export interface OrderSection {
	title: string;
	items: OrderItem[];
}

export interface ServiceOrder {
	service: ServiceName;
	/** Jobs this service has, in the order the cue picker shows them. */
	jobs: JobTone[];
	sections: OrderSection[];
}

const it = (title: string, kind: ItemKind, cues: Cues = {}): OrderItem => ({ title, kind, cues });

export const ORDERS: Record<ServiceName, ServiceOrder> = {
	Traditional: {
		service: 'Traditional',
		jobs: ['sound', 'pp', 'cam', 'stream'],
		sections: [
			{
				title: 'Gathering',
				items: [
					it('Prelude', 'song', {
						sound: 'Organ and choir mics as set',
						pp: 'Welcome slide up',
						cam: 'Wide shot of the sanctuary',
						stream: 'Go live as the prelude starts'
					}),
					it('Welcome and announcements', 'talk', {
						sound: 'Lectern mic on',
						pp: 'Announcement slides, one at a time',
						cam: 'Lectern'
					}),
					it('Call to worship', 'talk', {
						sound: 'Lectern mic on',
						pp: 'Call to worship words',
						cam: 'Lectern'
					}),
					it('Opening hymn', 'song', {
						sound: 'Choir mics up, lectern down',
						pp: 'Hymn words, verse by verse',
						cam: 'Choir, then wide'
					}),
					it('Prayer of confession', 'talk', {
						sound: 'Lectern mic on',
						pp: 'Prayer words',
						cam: 'Lectern'
					}),
					it('Assurance and the peace', 'talk', { pp: 'Blank screen while people greet' })
				]
			},
			{
				title: 'The Word',
				items: [
					it('First reading', 'read', {
						sound: 'Lectern mic on',
						pp: 'Reading reference on screen',
						cam: 'Reader at the lectern'
					}),
					it('Anthem', 'song', {
						sound: 'Choir mics up',
						pp: 'Blank screen',
						cam: 'Choir'
					}),
					it('Second reading', 'read', {
						sound: 'Lectern mic on',
						pp: 'Reading reference on screen',
						cam: 'Reader at the lectern'
					}),
					it('Sermon', 'word', {
						sound: 'Pulpit mic on, keep an ear on the level',
						pp: 'Sermon title, then blank',
						cam: 'Pulpit, steady',
						stream: 'Watch the stream sound for the whole sermon'
					})
				]
			},
			{
				title: 'Response',
				items: [
					it('Hymn of response', 'song', {
						sound: 'Choir mics up, pulpit down',
						pp: 'Hymn words, verse by verse',
						cam: 'Wide'
					}),
					it('Affirmation of faith', 'talk', { pp: 'Words of the creed', cam: 'Wide' }),
					it("Prayers of the people and the Lord's Prayer", 'talk', {
						sound: 'Lectern mic on',
						pp: "The Lord's Prayer words when it starts",
						cam: 'Lectern'
					}),
					it('Offering and Doxology', 'song', {
						sound: 'Choir mics up',
						pp: 'Doxology words',
						cam: 'Choir, then the table'
					})
				]
			},
			{
				title: 'Sending',
				items: [
					it('Closing hymn', 'song', {
						sound: 'Choir mics up',
						pp: 'Hymn words, verse by verse',
						cam: 'Wide'
					}),
					it('Benediction', 'talk', {
						sound: 'Pulpit mic on',
						pp: 'Blank screen',
						cam: 'Pulpit'
					}),
					it('Postlude', 'song', {
						pp: 'Closing slide up',
						cam: 'Wide shot',
						stream: 'End the stream when the postlude finishes'
					})
				]
			}
		]
	},
	Contemporary: {
		service: 'Contemporary',
		jobs: ['sound', 'pp'],
		sections: [
			{
				title: 'Gathering',
				items: [
					it('Countdown', 'talk', {
						sound: 'Walk-in music at a low level',
						pp: 'Countdown video on the screens'
					}),
					it('Opening songs', 'song', {
						sound: 'Band and singers up, walk-in music off',
						pp: 'Song words, line by line with the band'
					}),
					it('Welcome and prayer', 'talk', {
						sound: 'Handheld mic on, band down',
						pp: 'Welcome slide, then blank'
					})
				]
			},
			{
				title: 'The Word',
				items: [
					it('Reading', 'read', {
						sound: 'Handheld mic on',
						pp: 'Reading words on screen'
					}),
					it('Message', 'word', {
						sound: 'Speaker mic on, keep an ear on the level',
						pp: 'Message title, then any points as they come'
					})
				]
			},
			{
				title: 'Response',
				items: [
					it('Song of response', 'song', {
						sound: 'Band and singers up, speaker mic down',
						pp: 'Song words'
					}),
					it('Prayers and offering', 'talk', {
						sound: 'Handheld mic on',
						pp: 'Giving slide'
					})
				]
			},
			{
				title: 'Sending',
				items: [
					it('Closing song', 'song', { sound: 'Band and singers up', pp: 'Song words' }),
					it('Blessing', 'talk', {
						sound: 'Handheld mic on, then walk-out music',
						pp: 'Closing slide'
					})
				]
			}
		]
	}
};

export type NumberedItem = OrderItem & { n: number; section: string };

/** Every item of a service in order, numbered from 1 (the playlist and the tiles share it). */
export function numbered(order: ServiceOrder): NumberedItem[] {
	let n = 0;
	return order.sections.flatMap((s) => s.items.map((i) => ({ ...i, n: ++n, section: s.title })));
}

/** Which service to show first: the one you serve next, else Traditional. */
export function firstService(served: ServiceName[]): ServiceName {
	return served[0] ?? 'Traditional';
}

/** Which job's cues to show first in a service: yours if you have one there, else its first. */
export function firstJob(order: ServiceOrder, mine: JobTone[]): JobTone {
	return mine.find((j) => order.jobs.includes(j)) ?? order.jobs[0];
}
