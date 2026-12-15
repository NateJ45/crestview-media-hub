import { describe, expect, it } from 'vitest';
import { LEADER_TEAMS } from '#lib/capabilities.js';
import { audienceTeam, type Audience } from '#lib/announcements.js';
import { catalog, setCatalog, type Catalog } from '#lib/catalog.js';
import { jobTeam, jobWordTeam, onTeamRota } from '#lib/rota-teams.js';
import { NO_TEAM, slotTeam } from '#lib/slots.js';
import { TEAM_IDS } from '#lib/teams.js';
import {
	UnknownTeamError,
	byDesk,
	deskOf,
	deskOrNull,
	isDesk,
	seatTeamOf
} from '#lib/team-pick.js';
import { eventDesk } from './server/creative-desk';
import { replyTeamOf } from './server/reply-to';
import { runJob } from './server/roster-setup';

// An unknown team is refused, never read as AV (docs/TEAMS-AS-DATA-AUDIT.md, slice 3). Who may do
// what is pinned separately in capabilities.matrix.spec.ts and is not touched here.

describe('deskOf', () => {
	it('keeps every team on the desk it has always had', () => {
		expect(deskOf('av')).toBe('av');
		expect(deskOf('creative')).toBe('creative');
		// Worship and Youth social have no desk of their own: AV's, said out loud.
		expect(deskOf('worship')).toBe('av');
		expect(deskOf('youth')).toBe('av');
		expect(TEAM_IDS.map((t) => deskOf(t))).toEqual(['av', 'creative', 'av', 'av']);
	});

	it('refuses a key that is no team', () => {
		for (const v of ['', 'x', 'AV', 'Creative', 'media', null, undefined, 3])
			expect(() => deskOf(v), String(v)).toThrow(UnknownTeamError);
		expect(deskOrNull('x')).toBeNull();
		expect(deskOrNull('creative')).toBe('creative');
	});
});

describe('byDesk', () => {
	it('answers for every desk there is', () => {
		const words = { av: 'AV', creative: 'Creative' } satisfies Record<'av' | 'creative', string>;
		expect(LEADER_TEAMS.map((t) => byDesk(t, words))).toEqual(['AV', 'Creative']);
	});
});

describe('the callers that used to read an unknown team as AV', () => {
	it('eventDesk, replyTeamOf and onTeamRota keep their answers for real teams', () => {
		expect(eventDesk('creative')).toBe('creative');
		expect(eventDesk('worship')).toBe('av');
		expect(replyTeamOf('youth')).toBe('av');
		expect(replyTeamOf('worship')).toBe('worship');
		const p = { status: 'On rota', creativeRota: false };
		expect(onTeamRota(p, 'av')).toBe(true);
		expect(onTeamRota(p, 'creative')).toBe(false);
	});

	it('eventDesk refuses an unknown team', () => {
		expect(() => eventDesk('media')).toThrow(UnknownTeamError);
	});

	it('audienceTeam refuses a value that is no audience', () => {
		expect(audienceTeam('Photo')).toBe('creative');
		expect(audienceTeam('Sound')).toBe('av');
		expect(audienceTeam('all')).toBeNull();
		expect(() => audienceTeam('nobody' as Audience)).toThrow(UnknownTeamError);
	});

	it('a job on another team answers with that team, never AV; a job the catalogue lacks is nobody’s', () => {
		setCatalog({
			...catalog(),
			jobs: [
				{ key: 'x1', team: 'media', name: 'X', hue: '', icon: 'mic' },
				{ key: 'x2', team: 'creative', name: 'Y', hue: '', icon: 'mic' }
			]
		} as unknown as Catalog);
		try {
			expect(jobTeam('x1')).toBe('media');
			expect(isDesk(jobTeam('x1'))).toBe(false);
			expect(jobTeam('x2')).toBe('creative');
			expect(slotTeam('day:x2:1')).toBe('creative');
			expect(slotTeam('day:x1:1')).toBe('media');
			expect(() => seatTeamOf('Not a key')).toThrow(UnknownTeamError);
			expect(jobTeam('no-such-job')).toBe(NO_TEAM);
			expect(slotTeam('day:no-such-job:1')).toBe(NO_TEAM);
			expect(isDesk(NO_TEAM)).toBe(false);
			// Free words are still AV's; an added job's key is not a word.
			expect(jobWordTeam('Standby')).toBe('av');
			expect(jobWordTeam('f0ee995a-c430-4669-991e-186f6e7482d4')).toBe(NO_TEAM);
			expect(slotTeam('not a seat')).toBe('av');
		} finally {
			setCatalog(null);
		}
	});

	it('the job list refuses a team that has none, before anything is read or written', async () => {
		for (const team of ['', 'media', 'youth', 'AV']) {
			const form = new FormData();
			form.set('op', 'add');
			form.set('team', team);
			form.set('name', 'Lights');
			const out = await runJob(form, 'Sam', {} as never);
			expect(out, team).toMatchObject({
				ok: false,
				status: 400,
				message: 'That team has no job list.'
			});
		}
	});
});
