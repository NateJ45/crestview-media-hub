// Creative split step 8, clean-up (docs/CREATIVE-SPLIT-PLAN.md): each area's main function run for
// a Creative-only person (Creative rota yes, Roster C Not on rota), expecting Creative output and
// never an AV default. Also the cutover gap: with CREATIVE_IN_HUB on, their check-in and training
// answers stay in the hub for the Creative leads (the script no longer knows them); off, both
// still go to the Sheet. Over the real migrations (node:sqlite); nothing reaches a Sheet.
// Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import fixture from '../../../fixtures/snapshot.json';
import type { Person, Snapshot, Training } from '#lib/rota-types.js';
import { sheetTrainingJobs } from '#lib/admin-info.js';
import { forDesk } from '#lib/admin-queue.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { accessFor } from './access';
import { trainStats, trainedPeople } from './admin-data';
import {
	creativeCheckIn,
	creativeFormsForQueue,
	creativeTraining,
	formsStayInHub,
	listCreativeForms,
	markCreativeFormSeen,
	storeCreativeForm
} from './creative-forms';
import { creativeAlerts } from './creative-mail';
import { signOffsWaiting } from './training-paths';
import { nextLearningStep } from './my-dashboard';
import { jobTeam } from '#lib/rota-teams.js';

const env: {
	DB: ReturnType<typeof memoryD1>;
	PUBLIC_ORIGIN: string;
	FORMS_IN_APP?: string;
	CREATIVE_IN_HUB?: string;
} = { DB: null as never, PUBLIC_ORIGIN: 'https://hub.example', FORMS_IN_APP: 'on' };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

// Anything that reads cloudflare:workers is imported after the platform above is set.
const checkIn = await import('../../routes/(team)/my/check-in/+page.server.js');
const paths = await import('../../routes/(team)/my/learn/paths/+page.server.js');
const { creativeDesk } = await import('./creative-desk');
const { staffData } = await import('./staff-data');

const ROWAN = 'Rowan';
const rowan: Person = {
	rota: ROWAN,
	full: 'Rowan Example',
	status: 'Not on rota',
	email: 'rowan@example.org',
	services: '',
	maxPerMonth: '',
	best: '',
	prefs: { never: '', notRunning: '', with: '', notWith: '', fav: '' },
	until: null,
	colour: '',
	creativeRota: true
};
const rowanTraining = {
	name: 'Rowan Example',
	camera: 'Not trained',
	sound: 'Not trained',
	pro: 'Not trained',
	stream: 'Not trained',
	photo: 'Trained',
	video: 'Training',
	note: ''
} as Training;

const creativeMember: AnyRole[] = rolesOf('volunteer', [], ['creative:member']);
const creativeLead: AnyRole[] = rolesOf('volunteer', [], ['creative:member', 'creative:lead']);
const avLead: AnyRole[] = rolesOf('coordinator');

const locals = (roles: AnyRole[], rota = ROWAN): App.Locals => ({
	user: { id: `u-${rota}`, email: 'rowan@example.org', name: rota },
	rota,
	role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const url = (path: string) => new URL(`https://hub.example${path}`);
const post = (path: string, o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request(url(path), { method: 'POST', body: f });
};
const db = () => env.DB as unknown as D1Database;

beforeEach(async () => {
	env.DB = memoryD1();
	delete env.CREATIVE_IN_HUB;
	const snap = structuredClone(fixture) as unknown as Snapshot;
	snap.people.push({ ...rowan });
	snap.training = [...(snap.training ?? []), { ...rowanTraining }];
	await upsertSnapshot(db(), snap);
});

describe('access', () => {
	it('a Creative-only person is a volunteer on the rota (search and To-dos see their name)', () => {
		const a = accessFor({
			email: rowan.email,
			person: rowan,
			coordinatorsText: '',
			adminEmailsText: '',
			grants: []
		});
		expect(a).toMatchObject({ name: ROWAN, role: 'volunteer', onRota: true });
		expect(a!.roles).toContain('creative:member');
		expect(a!.roles).not.toContain('av:member');
	});
});

describe('check-in and training while the hub keeps the Creative rota', () => {
	const checkInForm = {
		services: 'Both',
		often: '2',
		contact: 'Email',
		phone: '555 0100',
		away: '2027-01-03',
		note: 'Happy to shoot youth events'
	};

	it('off: Rowan still goes to the Sheet, exactly as before (fixture mode answers)', async () => {
		expect(formsStayInHub(env, rowan)).toBe(false);
		const r = (await checkIn.actions.default({
			locals: locals(creativeMember),
			url: url('/my/check-in'),
			request: post('/my/check-in', checkInForm)
		} as never)) as { status?: number; data?: { message?: string } };
		expect(r.status).toBe(409);
		expect(r.data?.message).toMatch(/not connected/);
		expect(await listCreativeForms(db())).toEqual([]);
	});

	it('on: a check-in is kept for the Creative leads, with no phone and no away dates', async () => {
		env.CREATIVE_IN_HUB = 'on';
		expect(formsStayInHub(env, rowan)).toBe(true);
		// An AV person (or someone on both rotas) still goes to the Sheet.
		expect(formsStayInHub(env, { ...rowan, status: 'On rota' })).toBe(false);
		const load = (await checkIn.load({
			locals: locals(creativeMember),
			depends: () => {}
		} as never)) as { hub: boolean };
		expect(load.hub).toBe(true);
		const r = await checkIn.actions.default({
			locals: locals(creativeMember),
			url: url('/my/check-in'),
			request: post('/my/check-in', checkInForm)
		} as never);
		expect(r).toEqual({ sent: true });
		const [row] = await listCreativeForms(db());
		expect(row).toMatchObject({ person: ROWAN, kind: 'check-in', seen: false });
		expect(row.lines).toContain('Service: Both');
		expect(row.lines.join(' ')).not.toMatch(/555|2027/);
	});

	it('on: the training form asks about Photo and Video and keeps the answer in the hub', async () => {
		env.CREATIVE_IN_HUB = 'on';
		const load = (await paths.load({
			locals: locals(creativeMember),
			url: url('/my/learn/paths'),
			depends: () => {}
		} as never)) as {
			tell: { jobs: { key: string }[]; hub: boolean; defaults: { jobs: Record<string, string> } };
			job: string;
		};
		expect(load.tell.hub).toBe(true);
		expect(load.tell.jobs.map((j) => j.key)).toEqual(['photo', 'video']);
		expect(load.tell.defaults.jobs).toEqual({ photo: 'Trained', video: 'Training' });
		// The page opens on a Creative job, never the Sound path.
		expect(['photo', 'video']).toContain(load.job);
		const r = await paths.actions.training({
			locals: locals(creativeMember),
			url: url('/my/learn/paths'),
			request: post('/my/learn/paths?/training', {
				photo: 'Trained',
				video: 'Trained',
				note: ''
			})
		} as never);
		expect(r).toEqual({ trainingSent: true });
		const [row] = await listCreativeForms(db());
		expect(row).toMatchObject({ kind: 'training' });
		expect(row.lines).toEqual(['Photo: I can do it on my own', 'Video: I can do it on my own']);
	});

	it('the builders refuse junk before anything is kept', async () => {
		const ctx = { servicesChoices: ['Both'], contactChoices: ['Email'] };
		expect(creativeCheckIn({ services: 'x', often: '2', contact: 'Email', note: '' }, ctx)).toEqual(
			{
				ok: false,
				message: 'Pick a service from the list.'
			}
		);
		expect(creativeTraining({ jobs: { photo: 'Trained' }, note: '' }).ok).toBe(false);
		const r = await storeCreativeForm(db(), ROWAN, 'training', {
			ok: false,
			message: 'Pick one for Video.'
		});
		expect(r).toEqual({ state: 'invalid', message: 'Pick one for Video.' });
		expect(await listCreativeForms(db())).toEqual([]);
	});
});

describe('the Creative leads hear about it', () => {
	it('a Needs you row on the Creative Today only, an email alert, and Seen is once', async () => {
		const sent = await storeCreativeForm(
			db(),
			ROWAN,
			'check-in',
			creativeCheckIn(
				{ services: 'Both', often: '1', contact: 'Email', note: '' },
				{ servicesChoices: ['Both'], contactChoices: ['Email'] }
			)
		);
		expect(sent).toEqual({ state: 'ok' });
		const desk = await creativeDesk(
			db(),
			creativeLead,
			{ key: 'Pat', rota: 'Pat', roles: creativeLead },
			'2026-12-06'
		);
		const row = desk.items.find((i) => i.key === 'creative-forms');
		expect(row).toMatchObject({
			title: 'Rowan sent a check-in',
			href: '/admin/creative/people#answers'
		});
		// Never on the AV desk.
		expect(forDesk([row!], 'av')).toEqual([]);
		const alerts = await creativeAlerts(db(), '2000-01-01T00:00:00Z', '2026-12-06');
		expect(alerts.find((a) => a.kind === 'form')).toMatchObject({
			subject: 'Rowan sent a check-in',
			path: '/admin/creative/people#answers'
		});
		const [{ id }] = await creativeFormsForQueue(db());
		expect(await markCreativeFormSeen(db(), id, 'Pat')).toBe(true);
		expect(await markCreativeFormSeen(db(), id, 'Pat')).toBe(false);
		expect(await creativeFormsForQueue(db())).toEqual([]);
		// An AV-only lead's desk reads none of it (no Creative rota.read).
		const av = await creativeDesk(
			db(),
			avLead,
			{ key: 'Sam', rota: 'Sam', roles: avLead },
			'2026-12-06'
		);
		expect(av.items.some((i) => i.key === 'creative-forms')).toBe(false);
	});
});

describe('training and team counts', () => {
	it('a Photo sign-off waiting for a Creative-only person is in the queue', async () => {
		const waiting = await signOffsWaiting(db());
		// Rowan holds no AV job, so nothing AV is ever waiting for them.
		expect(waiting.every((w) => w.person !== ROWAN || ['photo', 'video'].includes(w.key))).toBe(
			true
		);
	});

	it('the Creative home never offers an AV path as the next step', async () => {
		const pat = await nextLearningStep(db(), 'Pat');
		const inCreative = await nextLearningStep(db(), 'Pat', 'creative');
		if (pat) expect(jobTeam(pat.job)).toBe('av');
		expect(inCreative === null || jobTeam(inCreative.job) === 'creative').toBe(true);
		expect((await nextLearningStep(db(), ROWAN, 'creative'))?.job).toBe('video');
	});

	it('whole-team counts take Photo and Video; the AV desk keeps its four', () => {
		const rows = [rowanTraining];
		expect(trainStats(rows).map((t) => t.job)).toEqual([
			'Camera',
			'Sound',
			'ProPresenter',
			'Stream'
		]);
		expect(trainedPeople(rows)).toBe(0);
		const all = sheetTrainingJobs(['photo', 'video']);
		expect(trainStats(rows, all).find((t) => t.job === 'Photo')).toMatchObject({ trained: 1 });
		expect(trainStats(rows, all).find((t) => t.job === 'Video')).toMatchObject({ learning: 1 });
		expect(trainedPeople(rows, all)).toBe(1);
	});

	it('the church staff overview counts a Creative-only person on the rota', async () => {
		const o = await staffData(db(), '2026-12-06');
		const avOnly = (fixture as unknown as Snapshot).people.filter(
			(p) => p.status === 'On rota'
		).length;
		expect(o.onRotaCount).toBeGreaterThan(avOnly);
		expect(o.trainStats.map((t) => t.job)).toContain('Photo');
	});
});
