// Slice 7: readers take the team list from the `teams` table, so a made-up team `x` shows up in
// pickers and lists, a retired one `y` leaves the pickers but stays on past rows, and a table that
// is empty changes nothing.
import { afterEach, describe, expect, it } from 'vitest';
import { setTeamNames } from '#lib/team-names.js';
import {
	TEAM_IDS,
	TEAM_LABELS,
	activeTeamIds,
	isBuiltInTeam,
	isTeamId,
	knownTeamIds
} from '#lib/teams.js';
import { deskOf, deskOrNull, UnknownTeamError } from '#lib/team-pick.js';
import { eventTeams, manageableTeams, readableTeams } from '#lib/events.js';
import { emptyTeams } from '#lib/server/access-screen.js';
import { roomLabel } from '#lib/chat.js';

const rows = [
	...TEAM_IDS.map((key) => ({ key, name: key, workspaceName: '' })),
	{ key: 'x', name: 'Welcome', workspaceName: '' },
	{ key: 'y', name: 'Old team', workspaceName: '', retired: true }
];

afterEach(() => setTeamNames(null));

describe('the team list readers use', () => {
	it('is the four teams when the table is empty or unreadable', () => {
		setTeamNames(null);
		expect(knownTeamIds()).toEqual([...TEAM_IDS]);
		expect(activeTeamIds()).toEqual([...TEAM_IDS]);
		expect(isTeamId('x')).toBe(false);
	});

	it('shows a new team in lists and pickers, and a retired one only in lists', () => {
		setTeamNames(rows);
		expect(knownTeamIds()).toContain('x');
		expect(knownTeamIds()).toContain('y');
		expect(activeTeamIds()).toContain('x');
		expect(activeTeamIds()).not.toContain('y');
		expect(isTeamId('y')).toBe(true);
		expect(isTeamId('nope')).toBe(false);
		expect(TEAM_LABELS.x).toBe('Welcome');
		expect(emptyTeams().x.place).toBe('none');
		expect(emptyTeams().y.place).toBe('none');
	});

	it('events: a retired team cannot start new events but its past ones still read', () => {
		setTeamNames(rows);
		expect(manageableTeams(['admin'], true)).toContain('x');
		expect(manageableTeams(['admin'], true)).not.toContain('y');
		expect(readableTeams(['admin'], true)).toContain('y');
		expect(eventTeams({ team: 'y', roles: [] })).toEqual(['y']);
	});

	it('a team that is not built in never reads as AV', () => {
		setTeamNames(rows);
		expect(isBuiltInTeam('x')).toBe(false);
		expect(() => deskOf('x')).toThrow(UnknownTeamError);
		expect(deskOrNull('x')).toBeNull();
		expect(deskOf('creative')).toBe('creative');
	});

	it('names the room of a new team, and drops its words when the team goes', () => {
		setTeamNames(rows);
		expect(roomLabel({ kind: 'team', team: 'x', title: '' })).toBe('Welcome team');
		setTeamNames(null);
		expect(TEAM_LABELS.x).toBeUndefined();
	});
});
