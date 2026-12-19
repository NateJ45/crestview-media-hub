// The Pastor role (docs/REFERENCE.md "Accounts", Pastor): reads every team, writes nothing but chat
// and their own settings. Every capability that names `pastor` must be a read one, the hook's rule
// refuses every other write from a pastor-only person, a leader page lets a pastor read but never
// act, and chat and events open every team.
import { describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import {
	CAPABILITIES,
	can,
	isPastorOnly,
	mayLead,
	mayView,
	pastorMayWrite,
	viewTeamsOf,
	type AnyRole,
	type Capability
} from './access';
import { requireLead } from './guards';
import { readableTeams } from '#lib/events.js';
import { chatTeamsOf } from '#lib/chat.js';

// Every capability a pastor holds. Adding pastor to any other row (a write) fails here on purpose.
const PASTOR_READS: readonly Capability[] = [
	'admin.enter',
	'worship.enter',
	'worship.read',
	'worship.desk',
	'rota.read',
	'services.read',
	'service.read',
	'enquiries.read',
	'report.read',
	'health.read',
	'stream.read',
	'staff.overview',
	'guides.read',
	'band.read',
	'music.read',
	'shoots.read',
	'prep.read',
	'loop.view',
	'brand.read',
	'galleries.read',
	'social.read',
	'reviews.read',
	'events.read',
	'events.view.all',
	'minors.read',
	'notices.read',
	'team.directory',
	'library.read',
	'live.follow',
	'booth.status',
	'gear.read',
	'tours.use',
	'chat.read',
	'chat.post',
	'chat.react',
	'chat.voice',
	// Team news (flow audit 2026-12-11): a read.
	'news.read',
	// The one write (flow audit round 2): the preacher's OK on a sermon clip.
	'clips.approve'
];

const pastor: AnyRole[] = ['guest', 'pastor'];
const locals = (roles: AnyRole[]): App.Locals => ({
	user: { id: 'u-sam', email: 'sam@example.org', name: 'Sam' },
	rota: 'Sam Example',
	role: roles.includes('volunteer') ? 'volunteer' : 'guest',
	roles,
	shared: false,
	onRota: roles.includes('volunteer')
});
const url = new URL('https://hub.example/admin/creative');
async function outcome(p: () => unknown): Promise<number | string> {
	try {
		await p();
		return 'ok';
	} catch (e) {
		if (isRedirect(e)) return `redirect ${e.location}`;
		if (isHttpError(e)) return e.status;
		throw e;
	}
}

describe('the Pastor role', () => {
	it('holds the read capabilities and the clip OK, no other write', () => {
		const held = (Object.keys(CAPABILITIES) as Capability[]).filter((c) => can(pastor, c));
		expect(held.sort()).toEqual([...PASTOR_READS].sort());
	});

	it('is pastor-only without Sundays, a lead or an editor', () => {
		expect(isPastorOnly(pastor)).toBe(true);
		expect(isPastorOnly(['guest', 'pastor', 'viewer'])).toBe(true);
		expect(isPastorOnly(['volunteer', 'pastor'])).toBe(false);
		expect(isPastorOnly(['guest', 'pastor', 'worship:lead'])).toBe(false);
		expect(isPastorOnly(['guest', 'pastor', 'worshipLead'])).toBe(false);
		expect(isPastorOnly(['coordinator', 'pastor'])).toBe(false);
		expect(isPastorOnly(['guest', 'viewer'])).toBe(false);
	});

	it('may write only their own chat, settings and marks', () => {
		for (const p of [
			'/my/chat/r/team:av',
			'/my/chat/me',
			'/my/settings',
			'/tours/mark',
			'/push/subscribe',
			'/sign-out'
		])
			expect(pastorMayWrite(p)).toBe(true);
		for (const p of [
			'/admin',
			'/admin/creative',
			'/worship-team/band',
			'/my/shoots',
			'/my/social',
			'/my/chatter',
			'/admin/people/roles'
		])
			expect(pastorMayWrite(p)).toBe(false);
	});

	it('sees every leader desk but leads none', () => {
		expect(viewTeamsOf(pastor)).toEqual(['av', 'creative']);
		expect(mayView(pastor, 'worship')).toBe(true);
		expect(mayLead(pastor, 'creative')).toBe(false);
		expect(mayView([...pastor, 'acting'], 'av')).toBe(false);
	});

	it("opens a team's leader page to read, never its actions", async () => {
		expect(await outcome(() => requireLead(locals(pastor), 'creative', url, 'rota.read'))).toBe(
			'ok'
		);
		expect(await outcome(() => requireLead(locals(pastor), 'av', url, 'health.read'))).toBe('ok');
		// No capability or a write one: leaders only, even for a pastor who also volunteers.
		expect(await outcome(() => requireLead(locals(pastor), 'creative', url))).toBe(404);
		expect(await outcome(() => requireLead(locals(['volunteer', 'pastor']), 'creative', url))).toBe(
			404
		);
		expect(await outcome(() => requireLead(locals(pastor), 'av', url, 'rota.edit'))).toBe(404);
	});

	it("reads every team's events and chat rooms", () => {
		expect(readableTeams(pastor, false)).toEqual(['av', 'creative', 'worship']);
		expect(readableTeams(pastor, true)).toContain('youth');
		expect(chatTeamsOf(pastor, false).sort()).toEqual(['av', 'creative', 'worship']);
		expect(chatTeamsOf(pastor, true)).toContain('youth');
	});
});
