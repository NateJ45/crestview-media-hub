// Public hub content. Static for now; "this Sunday" and the news items move to
// the synced rota and the Sheet's Hub tab later (see TEAM-SITE-PLAN.md).
// Placeholder names (Pat and so on) stand in for real volunteers.

export type JobKey = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';

/** The AV team crews Sunday services; the Creative team shoots services and events. */
export type TeamKey = 'av' | 'creative';

export const jobs: { key: JobKey; name: string; team: TeamKey }[] = [
	{ key: 'sound', name: 'Sound', team: 'av' },
	{ key: 'pp', name: 'ProPresenter', team: 'av' },
	{ key: 'stream', name: 'Stream', team: 'av' },
	{ key: 'cam', name: 'Camera', team: 'av' },
	{ key: 'photo', name: 'Photo', team: 'creative' },
	{ key: 'video', name: 'Video', team: 'creative' }
];

export const teamNames: Record<TeamKey, string> = { av: 'AV team', creative: 'Creative team' };

export function jobsByTeam(team: TeamKey) {
	return jobs.filter((j) => j.team === team);
}

export type Service = {
	name: 'Contemporary' | 'Traditional';
	time: string;
	room: string;
	/** Streamed by the booth team (Stream and Camera jobs on the rota). */
	streamed: boolean;
};

/**
 * Both services go out on Subsplash Live, one live media item per service each
 * Sunday. liveEmbedUrl is the src of Subsplash's "Upcoming Live Stream" web
 * embed (Media > Embeds): `*next-live` always plays the current stream or shows
 * a countdown to the next one, so it never needs changing week to week. Set it
 * to null to show the "Open the live stream" panel instead. The church website
 * also links YouTube.
 */
export const subsplash = {
	liveUrl: 'https://subsplash.com/u/crestviewpresbyterianchu/live',
	mediaUrl: 'https://subsplash.com/u/crestviewpresbyterianchu/media'
};
export const youtubeChannelUrl = 'https://www.youtube.com/@CPCWestchester';
export const liveEmbedUrl: string | null =
	'https://subsplash.com/u/crestviewpresbyterianchu/media/embed/d/*next-live';
export const livestreamUrl: string | null = '/watch';

/** The This Sunday card. Live pages read it from the rota (root +layout.server.ts); this copy is the fallback. */
export type SundayCard = {
	title: string;
	date: string;
	isoDate: string;
	services: Service[];
	sermonPassage: string | null;
};

export const thisSunday: SundayCard = {
	title: 'This Sunday',
	date: 'November 29',
	isoDate: '2026-11-29',
	// From Nov 29, 2026 the earlier service (Contemporary) comes first.
	services: [
		{ name: 'Contemporary', time: '9:00', room: 'Middle Sanctuary', streamed: false },
		{ name: 'Traditional', time: '11:00', room: 'Main Sanctuary', streamed: true }
	] satisfies Service[],
	sermonPassage: null as string | null
};

// Translation: NRSV (Nathan, 2026-11-21; NIV is the alternative). The NRSV may be
// quoted up to 500 verses without asking, as long as this notice appears with
// the quotation. Keep the notice if the verse source changes.
export const verse = {
	text: 'This is the day that the LORD has made; let us rejoice and be glad in it.',
	reference: 'Psalm 118:24, NRSV',
	notice:
		'Scripture quotations are from the New Revised Standard Version Bible, copyright © 1989 National Council of the Churches of Christ in the United States of America. Used by permission. All rights reserved worldwide.'
};

/**
 * The Dock: the sections of the one landing page. `section` is the block id on home
 * ('' = the top). The other pages wait in the Menu (`morePages`), so the two never repeat.
 */
export const dockItems = [
	{ href: '/#jobs', label: 'Jobs', icon: 'jobs', section: 'jobs' },
	{ href: '/#path', label: 'Path', icon: 'route', section: 'path' },
	{ href: '/#sunday', label: 'Sunday', icon: 'calendar', section: 'sunday' },
	{ href: '/#join', label: 'Join', icon: 'plus', section: 'join' }
] as const;

/** The few pages beyond home, listed in the Menu. */
export const morePages = [
	{ href: '/creative', label: 'Creative team', blurb: 'Photo and video' },
	{ href: '/watch', label: 'Watch live', blurb: 'The service, as it goes out' },
	{ href: '/learn', label: 'Learn the jobs', blurb: 'One short video per job' }
] as const;

/**
 * A calendar file with one event per service. Times are local to the church
 * (America/New_York); each event is blocked out for an hour.
 */
export function sundayCalendar(day: { isoDate: string; services: Service[] }): string {
	const ymd = day.isoDate.replaceAll('-', '');
	const stamp = (time: string, addHours = 0) => {
		const [h, m] = time.split(':').map(Number);
		return `${ymd}T${String(h + addHours).padStart(2, '0')}${String(m).padStart(2, '0')}00`;
	};
	const events = day.services.map((s) =>
		[
			'BEGIN:VEVENT',
			`UID:${ymd}-${s.name.toLowerCase()}@crestview-media-hub`,
			`DTSTAMP:${ymd}T000000Z`,
			`DTSTART;TZID=America/New_York:${stamp(s.time)}`,
			`DTEND;TZID=America/New_York:${stamp(s.time, 1)}`,
			`SUMMARY:Crestview ${s.name} service`,
			`LOCATION:${s.room}, Crestview Presbyterian Church`,
			'END:VEVENT'
		].join('\r\n')
	);
	return [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//Crestview Media Team//Hub//EN',
		...events,
		'END:VCALENDAR',
		''
	].join('\r\n');
}

/** The service people at home can watch, if any. */
export function streamedService(services: Service[]): Service | undefined {
	return services.find((s) => s.streamed);
}
