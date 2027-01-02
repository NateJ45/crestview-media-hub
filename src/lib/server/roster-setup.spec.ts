// Roster and Setup writes (contract 1.8): what each form does in the hub, what a refusal says,
// what the audit log keeps (never an email or a full name), and who may reach the actions. The hub
// answers from `av_people` and `av_setup` (seeded from the placeholder fixture); nothing is faked.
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
import { seedRota } from './rota-seed.testutil';

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	db = memoryD1();
	await seedRota(db);
});

function form(fields: Record<string, string>) {
	const f = new FormData();
	for (const [k, v] of Object.entries(fields)) f.set(k, v);
	return f;
}

function deps(refresh = vi.fn(async () => undefined)): RosterDeps {
	return { env: { DB: db }, db, refresh };
}

const audits = () =>
	db.raw
		.prepare(`SELECT who, action, detail FROM audit WHERE action <> 'sync' ORDER BY rowid`)
		.all() as {
		who: string;
		action: string;
		detail: string;
	}[];

const person = (rota: string) =>
	db.raw
		.prepare(
			`SELECT rota, full, status, email, services, max_per_month AS maxPerMonth
			 FROM av_people WHERE rota = ? AND archived_at IS NULL`
		)
		.get(rota) as
		{ rota: string; full: string; status: string; email: string; maxPerMonth: string } | undefined;
const trainingRows = (full: string) =>
	(
		db.raw.prepare(`SELECT count(*) AS n FROM av_training WHERE name = ?`).get(full) as {
			n: number;
		}
	).n;
const setup = (key: string) =>
	(db.raw.prepare(`SELECT value FROM av_setup WHERE key = ?`).get(key) as { value: string }).value;
const specialRows = (date: string) =>
	db.raw
		.prepare(`SELECT service_id, note FROM av_sundays WHERE date = ? ORDER BY service_id`)
		.all(date) as { service_id: string; note: string }[];

describe('runPersonEdit', () => {
	const base = {
		name: 'Pat',
		status: 'On rota',
		until: '',
		email: 'pat@example.com',
		services: 'Traditional',
		maxPerMonth: '3',
		expected_status: 'On rota',
		expected_until: '',
		expected_email: 'pat@example.com',
		expected_services: 'Traditional',
		expected_maxPerMonth: '3'
	};

	it('writes only the fields that changed, each against what the page showed as expected', async () => {
		const refresh = vi.fn(async () => undefined);
		const out = await runPersonEdit(
			form({ ...base, status: 'Not on rota', maxPerMonth: '2' }),
			'Sam',
			deps(refresh)
		);
		expect(out).toMatchObject({ ok: true });
		expect(person('Pat')).toMatchObject({
			status: 'Not on rota',
			maxPerMonth: '2',
			email: 'pat@example.com'
		});
		expect(audits().map((a) => a.action)).toEqual(['setRosterField', 'setRosterField']);
		expect(refresh).toHaveBeenCalledOnce();
	});

	it('writes nothing when nothing changed', async () => {
		const out = await runPersonEdit(form(base), 'Sam', deps());
		expect(out).toMatchObject({ ok: true, message: 'Nothing changed for Pat.' });
		expect(audits()).toEqual([]);
	});

	it('a stale answer names the field, keeps what the hub holds, and stops there', async () => {
		const out = await runPersonEdit(
			form({
				...base,
				email: 'new@example.org',
				expected_email: 'was@example.org',
				maxPerMonth: '2'
			}),
			'Sam',
			deps()
		);
		expect(out).toMatchObject({
			ok: false,
			status: 409,
			field: 'email',
			current: 'pat@example.com'
		});
		expect((out as { message: string }).message).toContain('pat@example.com');
		// Stopped at the refusal: neither the email nor the later field changed.
		expect(person('Pat')).toMatchObject({ email: 'pat@example.com', maxPerMonth: '3' });
		expect(audits().map((a) => a.action)).toEqual(['setRosterField:refused']);
	});

	it('an invalid answer shows the hub’s own words next to the field', async () => {
		const out = await runPersonEdit(form({ ...base, email: 'sam@example.com' }), 'Sam', deps());
		expect(out).toMatchObject({ ok: false, status: 400, field: 'email' });
		expect((out as { message: string }).message).toContain('already has that email');
		expect(person('Pat')!.email).toBe('pat@example.com');
	});

	it('a person who is not on the Roster is told plainly', async () => {
		const out = await runPersonEdit(
			form({ ...base, name: 'Nobody', status: 'Not on rota', expected_status: 'On rota' }),
			'Sam',
			deps()
		);
		expect(out).toMatchObject({ ok: false, status: 404, field: 'status' });
	});

	it('never copies an email address into the audit log', async () => {
		await runPersonEdit(
			form({ ...base, email: 'secret@example.org', status: 'Not on rota' }),
			'Sam',
			deps()
		);
		expect(person('Pat')!.email).toBe('secret@example.org');
		const rows = audits();
		expect(rows.map((r) => r.action)).toEqual(['setRosterField', 'setRosterField']);
		expect(rows.every((r) => r.who === 'Sam')).toBe(true);
		expect(JSON.stringify(rows)).not.toContain('secret@example.org');
		expect(JSON.parse(rows[0].detail)).toEqual({
			name: 'Pat',
			field: 'status',
			value: 'Not on rota'
		});
		// The hub's history keeps no email either.
		const hist = db.raw
			.prepare(`SELECT old_value, new_value FROM av_history WHERE field = 'email'`)
			.all() as { old_value: string | null; new_value: string | null }[];
		expect(hist).toEqual([{ old_value: null, new_value: null }]);
	});

	it('refuses a status that is not one of the two, before it is written', async () => {
		const out = await runPersonEdit(form({ ...base, status: 'Retired' }), 'Sam', deps());
		expect(out).toMatchObject({ ok: false, status: 400, field: 'status' });
		expect(person('Pat')!.status).toBe('On rota');
		expect(audits()).toEqual([]);
	});

	it('never writes a phone or notes field, even if the form carries one', async () => {
		await runPersonEdit(
			form({ ...base, phone: '513-555-0100', notes: 'x', expected_phone: '' }),
			'Sam',
			deps()
		);
		expect(audits()).toEqual([]);
	});

	it('putting someone on the rota gives them a Training row', async () => {
		await runPersonEdit(form({ ...base, name: 'Pat', status: 'Not on rota' }), 'Sam', deps());
		const out = await runPersonEdit(
			form({ ...base, status: 'On rota', expected_status: 'Not on rota' }),
			'Sam',
			deps()
		);
		expect(out).toMatchObject({ ok: true });
		expect(person('Pat')!.status).toBe('On rota');
		expect(trainingRows('Pat Example')).toBeGreaterThan(0);
	});
});

describe('runAddPerson', () => {
	it('adds Not on rota by default and sends the hub’s rota name back', async () => {
		const out = await runAddPerson(
			form({ name: 'Dana Newcomer', email: 'dana@example.org', services: 'Both' }),
			'Jess',
			deps()
		);
		expect(out).toMatchObject({ ok: true, rota: 'Dana' });
		expect(person('Dana')).toMatchObject({
			full: 'Dana Newcomer',
			status: 'Not on rota',
			email: 'dana@example.org'
		});
		expect((out as { message: string }).message).toBe(
			'Dana is added. They are not on the schedule yet.'
		);
	});

	it('puts them on the rota when the box is ticked', async () => {
		const out = await runAddPerson(
			form({
				name: 'Dana Newcomer',
				email: 'dana@example.org',
				services: 'Traditional',
				onRota: 'on'
			}),
			'Jess',
			deps()
		);
		expect(person('Dana')).toMatchObject({ status: 'On rota', services: 'Traditional' });
		expect(trainingRows('Dana Newcomer')).toBeGreaterThan(0);
		expect((out as { message: string }).message).toBe('Dana is added.');
	});

	it('an AV leader says what they can do in the same press, on the schedule or not', async () => {
		const marks = () =>
			Object.fromEntries(
				(
					db.raw
						.prepare(`SELECT job, value FROM av_training WHERE name = 'Dana Newcomer'`)
						.all() as { job: string; value: string }[]
				).map((r) => [r.job, r.value])
			);
		const out = await runAddPerson(
			form({
				name: 'Dana  Newcomer',
				email: 'dana@example.org',
				level_sound: 'Trained',
				level_camera: 'Training',
				level_stream: 'Not trained',
				// Another team's job, and a level nobody has: neither is written.
				level_photo: 'Trained',
				level_pro: 'Expert'
			}),
			'Jess',
			deps(),
			true
		);
		expect(out).toMatchObject({ ok: true, rota: 'Dana' });
		expect(marks()).toMatchObject({
			sound: 'Trained',
			camera: 'Training',
			stream: 'Not trained',
			pro: 'Not trained'
		});
		expect((out as { message: string }).message).toMatch(
			/^Dana is added: (trained on Sound, learning Camera|learning Camera, trained on Sound)\. They are not/
		);
		expect(person('Dana')).toMatchObject({ full: 'Dana Newcomer', status: 'Not on rota' });
	});

	it('the band form gives nobody a level, whatever it posts', async () => {
		await runAddPerson(
			form({ name: 'Dana Newcomer', email: 'dana@example.org', level_sound: 'Trained' }),
			'Jess',
			deps()
		);
		expect(trainingRows('Dana Newcomer')).toBe(0);
	});

	it('asks for a name and an email before anything is written', async () => {
		expect(
			await runAddPerson(form({ name: '', email: 'a@example.org' }), 'Jess', deps())
		).toMatchObject({ ok: false, field: 'name' });
		expect(
			await runAddPerson(form({ name: 'Dana Newcomer', email: '' }), 'Jess', deps())
		).toMatchObject({ ok: false, field: 'email' });
		expect(audits()).toEqual([]);
	});

	it('a duplicate name or email is shown next to the field and nothing is added', async () => {
		const a = await runAddPerson(
			form({ name: 'Sam Example', email: 'x@example.org' }),
			'Jess',
			deps()
		);
		expect(a).toMatchObject({ ok: false, status: 400, field: 'name' });
		expect((a as { message: string }).message).toContain('already on the Roster');
		const b = await runAddPerson(
			form({ name: 'Dana Newcomer', email: 'sam@example.com' }),
			'Jess',
			deps()
		);
		expect(b).toMatchObject({
			ok: false,
			status: 400,
			field: 'email',
			message: 'Someone else already has that email.'
		});
		expect(person('Dana')).toBeUndefined();
	});

	it('tells an AV leader who it is, beside the box it is about', async () => {
		const mail = await runAddPerson(
			form({ name: 'Dana Newcomer', email: 'Sam@Example.com' }),
			'Jess',
			deps(),
			true
		);
		expect(mail).toMatchObject({
			ok: false,
			field: 'email',
			person: { rota: 'Sam' }
		});
		expect((mail as { message: string }).message).toMatch(
			/^Sam \S+ already has that email address\.$/
		);
		const name = await runAddPerson(
			form({ name: 'sam  example', email: 'new@example.org' }),
			'Jess',
			deps(),
			true
		);
		expect(name).toMatchObject({ ok: false, field: 'name', person: { rota: 'Sam' } });
		expect(audits()).toEqual([]);
	});

	it('keeps the full name and the email out of the audit log', async () => {
		await runAddPerson(form({ name: 'Dana Newcomer', email: 'dana@example.org' }), 'Jess', deps());
		expect(JSON.stringify(audits())).not.toMatch(/dana@example|Dana Newcomer/);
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
		service2After: '9:00',
		swapDate: '2026-11-29',
		expected_service1Name: 'Traditional',
		expected_service1Before: '9:30',
		expected_service1After: '11:00',
		expected_service2Name: 'Contemporary',
		expected_service2Before: '11:00',
		expected_service2After: '9:00',
		expected_swapDate: '2026-11-29'
	};

	it('writes only the changed values, each against expected', async () => {
		const out = await runSetupEdit(
			form({ ...base, service1After: '11:30', swapDate: '2026-12-06' }),
			'Jess',
			deps()
		);
		expect(out).toMatchObject({ ok: true });
		expect(setup('service1After')).toBe('11:30');
		expect(setup('swapDate')).toBe('2026-12-06');
		expect(setup('service1Before')).toBe('9:30');
		expect(audits().map((a) => a.action)).toEqual(['setSetupValue', 'setSetupValue']);
	});

	it('never writes a leaders or recipients key, even if the form carries one', async () => {
		await runSetupEdit(
			form({
				...base,
				coordinators: 'Pat',
				expected_coordinators: 'Jess',
				extraRecipients: 'x@example.org'
			}),
			'Jess',
			deps()
		);
		expect(audits()).toEqual([]);
	});

	it('stops at a refusal and names the key', async () => {
		const out = await runSetupEdit(
			form({ ...base, service1After: 'noon', swapDate: '2026-12-06' }),
			'Jess',
			deps()
		);
		expect(out).toMatchObject({ ok: false, status: 400, field: 'service1After' });
		expect(setup('service1After')).toBe('11:00');
		expect(setup('swapDate')).toBe('2026-11-29');
	});

	it('a stale swap date shows what the hub holds and keeps it', async () => {
		const out = await runSetupEdit(
			form({ ...base, swapDate: '2026-12-06', expected_swapDate: '2026-12-13' }),
			'Jess',
			deps()
		);
		expect(out).toMatchObject({ ok: false, status: 409, field: 'swapDate', current: '2026-11-29' });
		expect(setup('swapDate')).toBe('2026-11-29');
	});
});

describe('runAddSpecial', () => {
	it('adds the day, name and time as a Schedule row for the chosen service', async () => {
		const out = await runAddSpecial(
			form({ date: '2027-12-23', name: 'Prayer night', times: '7 pm', type: 'cont' }),
			'Jess',
			deps()
		);
		expect(out).toMatchObject({ ok: true });
		expect(specialRows('2027-12-23')).toEqual([
			{ service_id: '2027-12-23', note: 'Prayer night, 7 pm' }
		]);
		expect(audits()[0]).toMatchObject({ who: 'Jess', action: 'addSpecialService' });
	});

	it('leaves times out when blank, and checks the day and name first', async () => {
		await runAddSpecial(
			form({ date: '2027-12-23', name: 'Prayer night', times: '' }),
			'Jess',
			deps()
		);
		expect(specialRows('2027-12-23')).toEqual([{ service_id: '2027-12-23', note: 'Prayer night' }]);
		expect(await runAddSpecial(form({ date: 'soon', name: 'X Y' }), 'Jess', deps())).toMatchObject({
			ok: false,
			field: 'date'
		});
		expect(
			await runAddSpecial(form({ date: '2027-12-23', name: '' }), 'Jess', deps())
		).toMatchObject({ ok: false, field: 'name' });
		expect(audits()).toHaveLength(1);
	});

	it('the hub’s refusal reaches the form, and a repeat adds nothing', async () => {
		// A Sunday special needs a time (2027-12-26 is a Sunday).
		const out = await runAddSpecial(
			form({ date: '2027-12-26', name: 'Evening', times: '' }),
			'Jess',
			deps()
		);
		expect(out).toMatchObject({ ok: false, status: 400 });
		expect((out as { message: string }).message).toContain('needs a time');
		expect(specialRows('2027-12-26')).toEqual([]);
		// A day already gone is refused too.
		expect(
			await runAddSpecial(form({ date: '2020-12-24', name: 'Old', times: '6 pm' }), 'Jess', deps())
		).toMatchObject({ ok: false, status: 400 });
	});
});

describe('the route actions: who may reach the hub', () => {
	const url = new URL('https://hub.example/admin/roster');
	const locals = (
		role: App.Locals['role'],
		roles?: App.Locals['roles'],
		rota: string | null = 'Sam'
	) =>
		({ user: role ? { id: 'u', email: 'e', name: rota } : null, rota, role, roles }) as App.Locals;
	const req = (name = 'Dana Newcomer', email = 'dana@example.org') =>
		new Request(url, { method: 'POST', body: form({ name, email }) });

	it('a leader or admin adds someone, and `by` is their own rota name', async () => {
		const adds: [App.Locals['role'], string, string][] = [
			['coordinator', 'Dana Newcomer', 'dana@example.org'],
			['admin', 'Erin Newcomer', 'erin@example.org']
		];
		for (const [role, name, email] of adds) {
			const out = await rosterActions(() => deps()).add({
				request: req(name, email),
				locals: locals(role),
				url
			});
			expect(out).toMatchObject({ ok: true });
		}
		expect(person('Dana')).toBeDefined();
		expect(person('Erin')).toBeDefined();
		expect(audits().map((a) => a.who)).toEqual(['Sam', 'Sam']);
	});

	it('editors, church staff, worship roles, volunteers and the signed out never reach the hub', async () => {
		const roster = rosterActions(() => deps());
		const setupA = setupActions(() => deps());
		const others: [App.Locals['role'], App.Locals['roles']][] = [
			['guest', ['editor']],
			['guest', ['viewer']],
			['guest', ['worship']],
			['volunteer', ['volunteer']]
		];
		const all = [
			roster.add,
			roster.person,
			setupA.setup,
			setupA.special,
			setupA.service,
			setupA.place
		];
		for (const [role, roles] of others) {
			for (const act of all) {
				await expect(
					act({ request: req(), locals: locals(role, roles), url })
				).rejects.toMatchObject({ status: 403 });
			}
		}
		// A worship leader keeps the shared parts, never the Roster or the times.
		for (const act of [roster.add, roster.person, setupA.setup])
			await expect(
				act({ request: req(), locals: locals('guest', ['worshipLead']), url })
			).rejects.toMatchObject({ status: 403 });
		await expect(
			roster.add({ request: req(), locals: locals(null, undefined, null), url })
		).rejects.toMatchObject({ status: 303 });
		expect(person('Dana')).toBeUndefined();
		expect(audits()).toEqual([]);
	});

	it('a refusal comes back as a form failure with the field and the current value', async () => {
		const out = (await rosterActions(() => deps()).person({
			request: new Request(url, {
				method: 'POST',
				body: form({ name: 'Pat', email: 'new@example.org', expected_email: 'was@example.org' })
			}),
			locals: locals('coordinator'),
			url
		})) as { status: number; data: Record<string, unknown> };
		expect(out.status).toBe(409);
		expect(out.data).toMatchObject({ ok: false, field: 'email', current: 'pat@example.com' });
		expect(out.data).not.toHaveProperty('status');
	});
});
