// The booth TV (`/booth`, docs/REFERENCE.md "Booth TV", DESIGN.md "Booth TV"): the pure part. A wall
// screen in the booth, signed in, that shows the run of service, the church clock, who is on
// by first name and job, and the booth lamps. This file cuts the day's team down to what a TV
// in a room may show: first names and jobs only, never contacts, away dates, confirmations,
// standby, learning or "you". Tested in booth-tv.spec.ts.
import { firstName } from '#lib/recap.js';
import type { JobTone } from '#lib/team.js';

/** The part of This Sunday's team data (`loadThisSunday`) the TV reads. */
interface TeamDay {
	date: string | null;
	rows: {
		groups: {
			title: string;
			time: string | null;
			room: string;
			members: { name: string; role: string; tone: JobTone; needed: boolean }[];
		}[];
	}[];
}

export interface TvCrewMember {
	/** "Sound", "Camera"... */
	role: string;
	tone: JobTone;
	/** First name; '' while the job is still needed. */
	first: string;
}

export interface TvService {
	/** "Contemporary", "Traditional", or a special service's note. */
	title: string;
	time: string | null;
	room: string;
	crew: TvCrewMember[];
}

export interface TvCrew {
	/** The service day shown (today, or the next one once today is packed down). */
	date: string | null;
	services: TvService[];
}

/** The day's team as the TV shows it: first names and jobs, nothing else. */
export function tvCrew(team: TeamDay): TvCrew {
	const services = team.rows.flatMap((row) =>
		row.groups.map((g) => ({
			title: g.title,
			time: g.time,
			room: g.room,
			crew: g.members.map((m) => ({
				role: m.role,
				tone: m.tone,
				first: m.needed ? '' : firstName(m.name)
			}))
		}))
	);
	return { date: team.date, services };
}

/** "Sunday, December 6" for the header, from an ISO date (no time zone shift). */
export function tvDate(iso: string | null): string {
	if (!iso) return '';
	const [y, m, d] = iso.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
		weekday: 'long',
		month: 'long',
		day: 'numeric',
		timeZone: 'UTC'
	});
}

/** How often the TV reloads the crew and lamps while nothing is live (the run polls itself). */
export const TV_REFRESH_MS = 5 * 60_000;
