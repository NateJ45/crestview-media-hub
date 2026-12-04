// A refusal on an admin-only capability says so (`adminOnly`), so the error pages can word it
// "For the hub's admins" to a leader; any other refusal keeps the plain words (M18).
import { describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import { rolesOf } from '#lib/capabilities.js';
import { requireCan } from './guards';

const leader = (): App.Locals => ({
	user: { id: 'u1', email: 'sam@example.org', name: 'Sam Leader' },
	rota: 'Sam Leader',
	role: 'coordinator',
	roles: rolesOf('coordinator'),
	shared: false,
	onRota: true
});
const url = new URL('https://hub.example/admin/people/roles');

function refusal(fn: () => unknown) {
	try {
		fn();
	} catch (e) {
		if (isHttpError(e)) return e;
		throw e;
	}
	throw new Error('not refused');
}

describe('requireCan refusals', () => {
	it('marks an admin-only capability for a leader', () => {
		const e = refusal(() => requireCan(leader(), 'roles.manage', url));
		expect(e.status).toBe(403);
		expect(e.body).toMatchObject({ adminOnly: true });
		expect(e.body.message).toMatch(/admins/);
	});

	it('leaves a refusal on a capability leaders can hold unmarked', () => {
		const volunteer = { ...leader(), role: 'volunteer' as const, roles: rolesOf('volunteer') };
		const e = refusal(() => requireCan(volunteer, 'rota.edit', url));
		expect(e.status).toBe(403);
		expect((e.body as { adminOnly?: boolean }).adminOnly).toBeUndefined();
	});

	it('lets an admin through', () => {
		const admin = { ...leader(), role: 'admin' as const, roles: rolesOf('admin') };
		expect(() => requireCan(admin, 'roles.manage', url)).not.toThrow();
	});
});
