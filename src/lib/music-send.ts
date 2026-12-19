// "Send the music" as it is sent (docs/FEATURE-RULES.md "Music files"). Pure, so the email, the
// review sheet and the specs draw the same songs.
import { MUSIC_LABELS, musicWords, type MusicView, type ServiceMusic } from './music.js';
import type { MailOff, StopReason } from './order-send.js';
import { songKeyOf, type ServiceItem } from './service-order.js';

export interface SentFile {
	id: string;
	/** What the button says: "Chord chart, key of G". */
	words: string;
	/** A web link's address; '' for a file, which opens in the hub after sign-in. */
	url: string;
}
export interface SentSong {
	title: string;
	key: string;
	who: string;
	/** The order's one-line note for the worship team. */
	note: string;
	files: SentFile[];
}

const fileOf = (m: MusicView): SentFile => ({
	id: m.id,
	words: m.label === 'other' && !m.part ? m.name || MUSIC_LABELS.other : musicWords(m),
	url: m.url
});

/**
 * Every song of the order people can see, in order, with its key, note and music; any other item
 * that has music; and what belongs to the whole service, last.
 */
export function sentSongs(
	items: readonly ServiceItem[],
	music: ServiceMusic,
	setlistKeys: ReadonlyMap<number, string> = new Map()
): SentSong[] {
	const out: SentSong[] = [];
	for (const i of items) {
		const files = music.items[i.id] ?? [];
		if (i.archived || (i.kind !== 'song' && !files.length)) continue;
		out.push({
			title: i.title.trim(),
			key: i.kind === 'song' ? songKeyOf(i, setlistKeys) : '',
			who: i.who,
			note: (i.notes.worship ?? '').trim(),
			files: files.map(fileOf)
		});
	}
	if (music.whole.length)
		out.push({
			title: 'For the whole service',
			key: '',
			who: '',
			note: '',
			files: music.whole.map(fileOf)
		});
	return out;
}

export const fileCount = (songs: readonly SentSong[]) =>
	songs.reduce((n, s) => n + s.files.length, 0);

/** What a reader would notice: the same music is sent once. */
export const musicSig = (songs: readonly SentSong[]): string => JSON.stringify(songs);

// ---------- the review sheet ----------

export const MUSIC_GROUPS = ['band', 'choir', 'leaders', 'team'] as const;
export type MusicGroup = (typeof MUSIC_GROUPS)[number];
export const MUSIC_GROUP_WORDS: Record<MusicGroup, string> = {
	band: 'In the band that day',
	choir: 'The choir',
	leaders: 'Worship leaders',
	team: 'Others on the worship team'
};

export interface MusicPerson {
	key: string;
	name: string;
	group: MusicGroup;
	reachable: boolean;
	/** Their copy goes to a parent or guardian only. */
	guardian: boolean;
}

/** What can be sent for one service, and who would get it. */
export interface MusicReview {
	people: MusicPerson[];
	songs: SentSong[];
	preview: { subject: string; preheader: string; html: string };
	on: boolean;
	off: MailOff;
	test: boolean;
	left: number;
	sig: string;
	/** Changes to the order that are not on the page yet, so they are not in this email. */
	unshown: boolean;
	/** Why it cannot go as it is, in words; '' when it can. */
	wait: string;
}

/** The latest press as the page shows it. */
export interface MusicSendView {
	id: string;
	at: string;
	recipients: number;
	state: 'waiting' | 'sending' | 'sent' | 'stopped';
	reason: string | null;
	test: boolean;
	/** The music is not the same as what was sent. */
	changed: boolean;
}

export const MUSIC_OFF_WORDS: Record<'sender' | 'switch', string> = {
	sender:
		'Email is not set up in the hub, so the music cannot be sent. Nothing will go to anyone. Everyone who plays or sings can still open it on this page.',
	switch:
		'Sending the music is not switched on yet, so nothing will go to anyone. The person who runs the hub turns it on. Until then, everyone who plays or sings can open it on this page.'
};

export const MUSIC_STOP_WORDS: Record<StopReason, string> = {
	late: 'it was not picked up within 30 minutes',
	past: 'the service has passed',
	changed: 'the music changed after Send was pressed',
	'switched-off': 'sending the music was switched off',
	'test-off': 'it was pressed in test mode, and test mode is now off'
};

export const WAIT_SHOW =
	'Show the order on the page first. Until then, nobody but a leader can open its music.';
export const WAIT_EMPTY =
	'There is no music on this service yet. Add a file or a link to a song first.';
