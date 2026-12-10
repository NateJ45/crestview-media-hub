// Which team's leaders a reply goes to: the kind, an event's team and a reader's own team.
import { describe, expect, it } from 'vitest';
import { readerTeam, replyTeamOf, teamOfTag } from './reply-to';

const reader = (o: { jobs?: string[]; creative?: boolean; worship?: boolean } = {}) => ({
	seesAll: false,
	jobs: new Set(o.jobs ?? []),
	services: new Set<string>(),
	worship: !!o.worship,
	creative: o.creative
});

describe('reply-to team', () => {
	it('maps each kind to its team, sign-in to none', () => {
		expect(teamOfTag('sign-in')).toBeNull();
		expect(teamOfTag(undefined)).toBeNull();
		for (const t of ['band-week', 'band-alert', 'choir-monthly'])
			expect(teamOfTag(t)).toBe('worship');
		for (const t of ['shoot-week', 'shoot-tomorrow', 'creative-alert', 'kit-due'])
			expect(teamOfTag(t)).toBe('creative');
		for (const t of ['friday', 'week', 'rota', 'swap', 'leader-alert', 'away-ask', 'enquiry'])
			expect(teamOfTag(t)).toBe('av');
	});

	it('an event of Youth social goes to AV, the others to their own team', () => {
		expect(replyTeamOf('creative')).toBe('creative');
		expect(replyTeamOf('worship')).toBe('worship');
		expect(replyTeamOf('youth')).toBe('av');
	});

	it("a post for everyone goes to the reader's own team", () => {
		expect(readerTeam(reader({ jobs: ['Sound'], creative: true }))).toBe('av');
		expect(readerTeam(reader({ creative: true }))).toBe('creative');
		expect(readerTeam(reader({ worship: true }))).toBe('worship');
		expect(readerTeam(reader())).toBe('av');
	});
});
