import { describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import {
	atLeast,
	cleanEmail,
	guard,
	isEligible,
	parseCoordinators,
	parseEmails,
	roleFor,
	safeNext
} from './access';
import { requireRole } from './guards';
import { teamHref } from '../team-hint';

describe('isEligible', () => {
	it('lets in only On rota people with an email', () => {
		expect(isEligible({ status: 'On rota', email: 'sam@example.com' })).toBe(true);
		expect(isEligible({ status: ' on rota ', email: 'sam@example.com' })).toBe(true);
		expect(isEligible({ status: 'Paused', email: 'drew@example.com' })).toBe(false);
		expect(isEligible({ status: 'Left', email: 'x@example.com' })).toBe(false);
		expect(isEligible({ status: 'On rota', email: '  ' })).toBe(false);
		expect(isEligible(null)).toBe(false);
	});
});

describe('roles', () => {
	it('reads Setup C10 in plain English', () => {
		expect(parseCoordinators('Nathan, Josh and Leslie')).toEqual(['nathan', 'josh', 'leslie']);
		expect(parseCoordinators('Sam & Pat')).toEqual(['sam', 'pat']);
		expect(parseCoordinators('')).toEqual([]);
		expect(parseCoordinators(undefined)).toEqual([]);
	});

	it('does not split names that contain "and"', () => {
		expect(parseCoordinators('Andy and Sandra')).toEqual(['andy', 'sandra']);
	});

	it('reads ADMIN_EMAILS with commas or spaces', () => {
		expect(parseEmails('A@example.com, b@example.com\nc@example.com')).toEqual([
			'a@example.com',
			'b@example.com',
			'c@example.com'
		]);
	});

	it('maps people to roles from data', () => {
		const sam = { rota: 'Sam', email: 'sam@example.com' };
		const pat = { rota: 'Pat', email: 'Pat@Example.com' };
		const lee = { rota: 'Lee', email: 'lee@example.com' };
		expect(roleFor(sam, 'Sam and Jordan', '')).toBe('coordinator');
		expect(roleFor(pat, 'Sam and Jordan', 'pat@example.com')).toBe('admin');
		expect(roleFor(lee, 'Sam and Jordan', 'pat@example.com')).toBe('volunteer');
		expect(roleFor(lee, undefined, undefined)).toBe('volunteer');
	});

	it('ranks admin above leader above volunteer', () => {
		expect(atLeast('admin', 'coordinator')).toBe(true);
		expect(atLeast('coordinator', 'coordinator')).toBe(true);
		expect(atLeast('volunteer', 'coordinator')).toBe(false);
		expect(atLeast(null, 'volunteer')).toBe(false);
	});
});

describe('form input', () => {
	it('cleans emails and refuses junk', () => {
		expect(cleanEmail('  Sam@Example.com ')).toBe('sam@example.com');
		expect(cleanEmail('sam')).toBeNull();
		expect(cleanEmail('sam@example')).toBeNull();
		expect(cleanEmail(42)).toBeNull();
	});

	it('only follows same-site next paths', () => {
		expect(safeNext('/admin')).toBe('/admin');
		expect(safeNext('https://evil.example')).toBe('/my');
		expect(safeNext('//evil.example')).toBe('/my');
		expect(safeNext('/\\evil.example')).toBe('/my');
		expect(safeNext('/\t/evil.example')).toBe('/my');
		expect(safeNext('/\n/evil.example')).toBe('/my');
		expect(safeNext('/my/\\evil')).toBe('/my');
		expect(safeNext('/api/auth/sign-out')).toBe('/my');
		expect(safeNext(null)).toBe('/my');
	});
});

describe('guards', () => {
	const url = new URL('https://hub.example/admin?tab=slots');

	it('sends signed-out people to sign in, keeping where they were going', () => {
		expect(guard({ role: null }, 'volunteer', url)).toEqual({
			ok: false,
			status: 303,
			location: '/sign-in?next=%2Fadmin%3Ftab%3Dslots'
		});
	});

	it('lets volunteers into the team area but not the admin area', () => {
		expect(guard({ role: 'volunteer' }, 'volunteer', url)).toEqual({ ok: true });
		expect(guard({ role: 'volunteer' }, 'coordinator', url)).toEqual({ ok: false, status: 403 });
		expect(guard({ role: 'coordinator' }, 'coordinator', url)).toEqual({ ok: true });
		expect(guard({ role: 'admin' }, 'coordinator', url)).toEqual({ ok: true });
	});

	it('requireRole throws a redirect or a 403 the way the layouts need', () => {
		const locals = (role: App.Locals['role']): App.Locals => ({
			roles: role ? [role] : [],
			user: role ? { id: 'u1', email: 'sam@example.com', name: 'Sam' } : null,
			rota: role ? 'Sam' : null,
			role,
			shared: false,
			onRota: role === 'volunteer'
		});
		try {
			requireRole(locals(null), 'volunteer', url);
			expect.unreachable();
		} catch (e) {
			expect(isRedirect(e) && e.location).toBe('/sign-in?next=%2Fadmin%3Ftab%3Dslots');
		}
		try {
			requireRole(locals('volunteer'), 'coordinator', url);
			expect.unreachable();
		} catch (e) {
			expect(isHttpError(e) && e.status).toBe(403);
		}
		expect(requireRole(locals('coordinator'), 'coordinator', url).rota).toBe('Sam');
	});
});

describe('teamHref', () => {
	it('points the team links at the team area only with the hint cookie', () => {
		expect(teamHref('a=1; cv_team=1')).toBe('/my');
		expect(teamHref('cv_team=0')).toBe('/sign-in');
		expect(teamHref('')).toBe('/sign-in');
	});
});
