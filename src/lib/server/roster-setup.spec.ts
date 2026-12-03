// Roster and Setup writes (contract 1.8): what each form sends to the Sheet, what a refusal says,
// what the audit log keeps (never an email or a full name), and who may reach the actions.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	runAddPerson,
	runAddSpecial,
	runPersonEdit,
	runSetupEdit,
	type RosterDeps
} from './roster-setup';
import { rosterActions, setupActions } from './roster-setup-route';

const SHEET = { SHEET_URL: 'https://script.example/exec', SHEET_SECRET: 'test-secret' };

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

function form(fields: Record<string, string>) {
	const f = new FormData();
	for (const [k, v] of Object.entries(fields)) f.set(k, v);
	return f;
}

/** A fake Apps Script: records each action payload and answers from `replies` in turn (the last repeats). */
function sheet(...replies: unknown[]) {
	const sent: Record<string, unknown>[] = [];
	let i = 0;
	const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
		const body = JSON.parse(String(init?.body)) as { payload: string };
		sent.push(JSON.parse(body.payload));
		const reply = replies[Math.min(i++, replies.length - 1)];
		return new Response(JSON.stringify(reply), { headers: { 'content-type': 'application/json' } });
	}) as unknown as typeof fetch;
	return { sent, fetcher };
}
const OK = { ok: true, version: 'v2' };

function deps(fetcher: typeof fetch, refresh = vi.fn(async () => undefined)): RosterDeps {
	return { env: SHEET, db, fetcher, refresh };
}

const audits = () =>
	db.raw.prepare(`SELECT who, action, detail FROM audit ORDER BY rowid`).all() as {
		who: string;
		action: string;
		detail: string;
	}[];

describe('runPersonEdit', () => {
	const base = {
		name: 'Pat',
		status: 'On rota',
		until: '',
		email: 'pat@example.org',
		services: 'Both',
		maxPerMonth: '3',
		expected_status: 'On rota',
		expected_until: '',
		expected_email: 'pat@example.org',
		expected_services: 'Both',
		expected_maxPerMonth: '3'
	};

	it('sends only the fields that changed, each with what the page showed as expected', async () => {
		const { sent, fetcher } = sheet(OK);
		const refresh = vi.fn(async () => undefined);
		const out = await runPersonEdit(
			form({ ...base, status: 'Not on rota', maxPerMonth: '2' }),
			'Sam',
			deps(fetcher, refresh)
		);
		expect(out).toMatchObject({ ok: true });
		expect(sent).toEqual([
			{
				action: 'setRosterField',
				by: 'Sam',
				name: 'Pat',
				field: 'status',
				value: 'Not on rota',
				expected: 'On rota'
			},
			{
				action: 'setRosterField',
				by: 'Sam',
				name: 'Pat',
				field: 'maxPerMonth',
				value: '2',
				expected: '3'
			}
		]);
		expect(refresh).toHaveBeenCalledOnce();
	});

	it('sends nothing when nothing changed', async () => {
		const { sent, fetcher } = sheet(OK);
		const out = await runPersonEdit(form(base), 'Sam', deps(fetcher));
		expect(out).toMatchObject({ ok: true, message: 'Nothing changed for Pat.' });
		expect(sent).toEqual([]);
	});

	it('a stale answer names the field, keeps what the Sheet holds, and stops there', async () => {
		const { sent, fetcher } = sheet({ ok: false, reason: 'stale', current: 'sam2@example.org' });
		const out = await runPersonEdit(
			form({ ...base, email: 'new@example.org', maxPerMonth: '2' }),
			'Sam',
			deps(fetcher)
		);
		expect(out).toMatchObject({
			ok: false,
			status: 409,
			field: 'email',
			current: 'sam2@example.org'
		});
		expect(sent).toHaveLength(1);
		expect((out as { message: string }).message).toContain('sam2@example.org');
	});

	it('an invalid answer shows the Sheet’s own words next to the field', async () => {
		const { fetcher } = sheet({
			ok: false,
			reason: 'invalid',
			message: 'that email is already on the Roster (Jess)'
		});
		const out = await runPersonEdit(
			form({ ...base, email: 'jess@example.org' }),
			'Sam',
			deps(fetcher)
		);
		expect(out).toMatchObject({ ok: false, status: 400, field: 'email' });
		expect((out as { message: string }).message).toContain('already on the Roster');
	});

	it('a Training tab with no room is told plainly', async () => {
		const { fetcher } = sheet({
			ok: false,
			reason: 'full',
			message: 'the Training tab has no free row for Old Hand'
		});
		const out = await runPersonEdit(
			form({ ...base, name: 'Old', status: 'On rota', expected_status: 'Not on rota' }),
			'Sam',
			deps(fetcher)
		);
		expect(out).toMatchObject({ ok: false, status: 409, field: 'status' });
	});

	it('never copies an email address into the audit log', async () => {
		const { fetcher } = sheet(OK);
		await runPersonEdit(
			form({ ...base, email: 'secret@example.org', status: 'Not on rota' }),
			'Sam',
			deps(fetcher)
		);
		const rows = audits();
		expect(rows.map((r) => r.action)).toEqual(['setRosterField', 'setRosterField']);
		expect(rows.every((r) => r.who === 'Sam')).toBe(true);
		expect(JSON.stringify(rows)).not.toContain('secret@example.org');
		expect(JSON.parse(rows[0].detail)).toEqual({
			name: 'Pat',
			field: 'status',
			value: 'Not on rota'
		});
	});

	it('refuses a status that is not one of the two, before the Sheet', async () => {
		const { sent, fetcher } = sheet(OK);
		const out = await runPersonEdit(form({ ...base, status: 'Retired' }), 'Sam', deps(fetcher));
		expect(out).toMatchObject({ ok: false, status: 400, field: 'status' });
		expect(sent).toEqual([]);
	});

	it('never sends a phone or notes field, even if the form carries one', async () => {
		const { sent, fetcher } = sheet(OK);
		await runPersonEdit(
			form({ ...base, phone: '513-555-0100', notes: 'x', expected_phone: '' }),
			'Sam',
			deps(fetcher)
		);
		expect(sent).toEqual([]);
	});

	it('a script that does not know the action yet says so', async () => {
		const { fetcher } = sheet({ ok: false, reason: 'unknown_action' });
		const out = await runPersonEdit(form({ ...base, maxPerMonth: '2' }), 'Sam', deps(fetcher));
		expect(out).toMatchObject({ ok: false });
		expect((out as { message: string }).message).toContain('has not been updated');
	});

	it('fixture mode (no Sheet) says nothing can be saved', async () => {
		const out = await runPersonEdit(form({ ...base, maxPerMonth: '2' }), 'Sam', {
			env: { SHEET_URL: undefined, SHEET_SECRET: 'x' } as never,
			db
		});
		expect(out).toMatchObject({ ok: false, status: 403 });
		expect((out as { message: string }).message).toContain('No rota Sheet is connected');
	});
});

describe('runAddPerson', () => {
	it('adds Not on rota by default and sends the answer’s rota name back', async () => {
		const { sent, fetcher } = sheet({ ok: true, version: 'v2', rota: 'Sam E' });
		const out = await runAddPerson(
			form({ name: 'Sam Example', email: 'sam@example.org', services: 'Both' }),
			'Jess',
			deps(fetcher)
		);
		expect(out).toMatchObject({ ok: true, rota: 'Sam E' });
		expect(sent[0]).toEqual({
			action: 'addRosterPerson',
			by: 'Jess',
			name: 'Sam Example',
			email: 'sam@example.org',
			services: 'Both',
			status: 'Not on rota'
		});
		expect((out as { message: string }).message).toContain('not on the rota yet');
	});

	it('puts them on the rota when the box is ticked', async () => {
		const { sent, fetcher } = sheet({ ok: true, version: 'v2', rota: 'Sam' });
		const out = await runAddPerson(
			form({
				name: 'Sam Example',
				email: 'sam@example.org',
				services: 'Traditional',
				onRota: 'on'
			}),
			'Jess',
			deps(fetcher)
		);
		expect(sent[0]).toMatchObject({ status: 'On rota', services: 'Traditional' });
		expect((out as { message: string }).message).toContain('Training row');
	});

	it('asks for a name and an email before the Sheet', async () => {
		const { sent, fetcher } = sheet(OK);
		expect(
			await runAddPerson(form({ name: '', email: 'a@example.org' }), 'Jess', deps(fetcher))
		).toMatchObject({
			ok: false,
			field: 'name'
		});
		expect(
			await runAddPerson(form({ name: 'Sam Example', email: '' }), 'Jess', deps(fetcher))
		).toMatchObject({
			ok: false,
			field: 'email'
		});
		expect(sent).toEqual([]);
	});

	it('a duplicate is shown next to the name, and a full Roster is plain', async () => {
		const dup = sheet({
			ok: false,
			reason: 'invalid',
			message: 'Sam Example is already on the Roster'
		});
		const a = await runAddPerson(
			form({ name: 'Sam Example', email: 'x@example.org' }),
			'Jess',
			deps(dup.fetcher)
		);
		expect(a).toMatchObject({ ok: false, status: 400, field: 'name' });
		expect((a as { message: string }).message).toContain('already on the Roster');
		const full = sheet({ ok: false, reason: 'full', message: 'the Roster has no free row' });
		const b = await runAddPerson(
			form({ name: 'Sam Example', email: 'x@example.org' }),
			'Jess',
			deps(full.fetcher)
		);
		expect(b).toMatchObject({ ok: false, status: 409 });
	});

	it('keeps the full name and the email out of the audit log', async () => {
		const { fetcher } = sheet({ ok: true, version: 'v2', rota: 'Sam' });
		await runAddPerson(
			form({ name: 'Sam Example', email: 'sam@example.org' }),
			'Jess',
			deps(fetcher)
		);
		expect(JSON.stringify(audits())).not.toMatch(/sam@example|Sam Example/);
		expect(audits()[0]).toMatchObject({ who: 'Jess', action: 'addRosterPerson' });
	});
});

describe('runSetupEdit', () => {
	const base = {
		service1Name: 'Traditional',
		service1Before: '9:30',
		service1After: '11:00',
		service2Name: 'Contemporary',
		service2Before: '11:00',
		service2After: '9:30',
		swapDate: '2026-11-29',
		expected_service1Name: 'Traditional',
		expected_service1Before: '9:30',
		expected_service1After: '11:00',
		expected_service2Name: 'Contemporary',
		expected_service2Before: '11:00',
		expected_service2After: '9:30',
		expected_swapDate: '2026-11-29'
	};

	it('sends only the changed values, each with expected', async () => {
		const { sent, fetcher } = sheet(OK);
		const out = await runSetupEdit(
			form({ ...base, service1After: '11:30', swapDate: '2026-12-06' }),
			'Jess',
			deps(fetcher)
		);
		expect(out).toMatchObject({ ok: true });
		expect(sent).toEqual([
			{
				action: 'setSetupValue',
				by: 'Jess',
				key: 'service1After',
				value: '11:30',
				expected: '11:00'
			},
			{
				action: 'setSetupValue',
				by: 'Jess',
				key: 'swapDate',
				value: '2026-12-06',
				expected: '2026-11-29'
			}
		]);
	});

	it('never sends a coordinators or recipients key, even if the form carries one', async () => {
		const { sent, fetcher } = sheet(OK);
		await runSetupEdit(
			form({
				...base,
				coordinators: 'Pat',
				expected_coordinators: 'Jess',
				extraRecipients: 'x@example.org'
			}),
			'Jess',
			deps(fetcher)
		);
		expect(sent).toEqual([]);
	});

	it('stops at a refusal and names the key', async () => {
		const { sent, fetcher } = sheet({
			ok: false,
			reason: 'invalid',
			message: 'a time such as 9:30 or 11:00 am'
		});
		const out = await runSetupEdit(
			form({ ...base, service1After: 'noon', swapDate: '2026-12-06' }),
			'Jess',
			deps(fetcher)
		);
		expect(out).toMatchObject({ ok: false, status: 400, field: 'service1After' });
		expect(sent).toHaveLength(1);
	});

	it('a stale swap date shows what the Sheet holds', async () => {
		const { fetcher } = sheet({ ok: false, reason: 'stale', current: '2026-12-13' });
		const out = await runSetupEdit(
			form({ ...base, swapDate: '2026-12-06' }),
			'Jess',
			deps(fetcher)
		);
		expect(out).toMatchObject({ ok: false, status: 409, field: 'swapDate', current: '2026-12-13' });
	});
});

describe('runAddSpecial', () => {
	it('sends the day, name, times and which service', async () => {
		const { sent, fetcher } = sheet(OK);
		const out = await runAddSpecial(
			form({ date: '2026-12-23', name: 'Prayer night', times: '7 pm', service: '1' }),
			'Jess',
			deps(fetcher)
		);
		expect(out).toMatchObject({ ok: true });
		expect(sent[0]).toEqual({
			action: 'addSpecialService',
			by: 'Jess',
			date: '2026-12-23',
			name: 'Prayer night',
			times: '7 pm',
			service: 1
		});
	});

	it('leaves times out when blank, and checks the day and name first', async () => {
		const { sent, fetcher } = sheet(OK);
		await runAddSpecial(
			form({ date: '2026-12-23', name: 'Prayer night', times: '' }),
			'Jess',
			deps(fetcher)
		);
		expect(sent[0]).not.toHaveProperty('times');
		expect(
			await runAddSpecial(form({ date: 'soon', name: 'X Y' }), 'Jess', deps(fetcher))
		).toMatchObject({
			ok: false,
			field: 'date'
		});
		expect(
			await runAddSpecial(form({ date: '2026-12-23', name: '' }), 'Jess', deps(fetcher))
		).toMatchObject({
			ok: false,
			field: 'name'
		});
		expect(sent).toHaveLength(1);
	});

	it('the script’s refusal reaches the form', async () => {
		const { fetcher } = sheet({
			ok: false,
			reason: 'invalid',
			message: '2026-12-27 has no Sunday row yet'
		});
		const out = await runAddSpecial(
			form({ date: '2026-12-27', name: 'Evening', times: '6 pm' }),
			'Jess',
			deps(fetcher)
		);
		expect(out).toMatchObject({ ok: false, status: 400 });
		expect((out as { message: string }).message).toContain('no Sunday row');
	});
});

describe('the route actions: who may reach the Sheet', () => {
	const url = new URL('https://hub.example/admin/roster');
	const locals = (
		role: App.Locals['role'],
		roles?: App.Locals['roles'],
		rota: string | null = 'Sam'
	) =>
		({ user: role ? { id: 'u', email: 'e', name: rota } : null, rota, role, roles }) as App.Locals;
	const req = () =>
		new Request(url, {
			method: 'POST',
			body: form({ name: 'Sam Example', email: 'sam@example.org' })
		});

	it('a coordinator or admin adds someone, and `by` is their own rota name', async () => {
		for (const role of ['coordinator', 'admin'] as const) {
			const { sent, fetcher } = sheet({ ok: true, version: 'v2', rota: 'Sam' });
			const out = await rosterActions(() => deps(fetcher)).add({
				request: req(),
				locals: locals(role),
				url
			});
			expect(out).toMatchObject({ ok: true });
			expect(sent[0]).toMatchObject({ by: 'Sam' });
		}
	});

	it('editors, church staff, worship roles, volunteers and the signed out never reach the Sheet', async () => {
		const { sent, fetcher } = sheet(OK);
		const roster = rosterActions(() => deps(fetcher));
		const setup = setupActions(() => deps(fetcher));
		const others: [App.Locals['role'], App.Locals['roles']][] = [
			['guest', ['editor']],
			['guest', ['viewer']],
			['guest', ['worship']],
			['guest', ['worshipLead']],
			['volunteer', ['volunteer']]
		];
		for (const [role, roles] of others) {
			for (const act of [roster.add, roster.person, setup.setup, setup.special]) {
				await expect(
					act({ request: req(), locals: locals(role, roles), url })
				).rejects.toMatchObject({ status: 403 });
			}
		}
		await expect(
			roster.add({ request: req(), locals: locals(null, undefined, null), url })
		).rejects.toMatchObject({ status: 303 });
		expect(sent).toEqual([]);
	});

	it('a refusal comes back as a form failure with the field and the current value', async () => {
		const { fetcher } = sheet({ ok: false, reason: 'stale', current: 'old@example.org' });
		const out = (await rosterActions(() => deps(fetcher)).person({
			request: new Request(url, {
				method: 'POST',
				body: form({ name: 'Pat', email: 'new@example.org', expected_email: 'was@example.org' })
			}),
			locals: locals('coordinator'),
			url
		})) as { status: number; data: Record<string, unknown> };
		expect(out.status).toBe(409);
		expect(out.data).toMatchObject({ ok: false, field: 'email', current: 'old@example.org' });
		expect(out.data).not.toHaveProperty('status');
	});
});
