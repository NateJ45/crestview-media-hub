// The member list's grouping (chat parity package 4): Leaders, then Online, then Offline, each in
// name order and nothing else (never ranked), narrowed by a find field on first names. With no
// presence at all (the offline fallback list) the served groups stay as they came. Pure.
import type { Presence } from './chat.js';
import type { GameCard, RoleChip } from './chat-roles.js';

export interface MemberPerson {
	name: string;
	pid?: string;
	chip?: string;
	chips?: RoleChip[];
	tone?: string | null;
	status?: string;
	badges?: GameCard['badges'];
	presence?: Presence | null;
}
export interface MemberGroupOf {
	key: string;
	label: string;
	people: MemberPerson[];
}

const idOf = (p: MemberPerson) => p.pid || p.name;
const byName = (a: MemberPerson, b: MemberPerson) => a.name.localeCompare(b.name);
const live = (p: MemberPerson) => p.presence === 'online' || p.presence === 'idle';

export function groupMembers<G extends MemberGroupOf>(groups: G[], find = ''): MemberGroupOf[] {
	const needle = find.trim().toLowerCase();
	const keep = (p: MemberPerson) =>
		!needle || p.name.toLowerCase().split(/\s+/)[0].startsWith(needle);
	if (!groups.flatMap((g) => g.people).some((p) => p.presence)) {
		return groups
			.map((g) => ({ ...g, people: g.people.filter(keep).sort(byName) }))
			.filter((g) => g.people.length);
	}
	const seen = new Set<string>();
	const take = (list: MemberPerson[]) =>
		list.filter((p) => {
			if (seen.has(idOf(p)) || !keep(p)) return false;
			seen.add(idOf(p));
			return true;
		});
	const leaders = take(groups.filter((g) => g.key === 'leaders').flatMap((g) => g.people));
	const rest = take(groups.filter((g) => g.key !== 'leaders').flatMap((g) => g.people));
	return [
		{ key: 'leaders', label: 'Leaders', people: leaders.sort(byName) },
		{ key: 'online', label: 'Online', people: rest.filter(live).sort(byName) },
		{ key: 'offline', label: 'Offline', people: rest.filter((p) => !live(p)).sort(byName) }
	].filter((g) => g.people.length);
}
