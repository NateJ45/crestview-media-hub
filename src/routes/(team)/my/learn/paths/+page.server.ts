// My jobs (docs/ACADEMY-PLAN.md phase 4): one page per job, with its path (you tick the guide
// and video steps; a coordinator signs off the Sunday steps), its practice, its guides and its
// "Something's wrong" cards. "Already know this job? Tell us" is the training form (it was
// /my/training), behind FORMS_IN_APP. Only your own row: progress is keyed by personKey (a
// guest in by a grant is guest:<id>, never a Roster name), and the training form is for people
// on the rota only (locals.rota, never a guest's typed name).
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { TRAINING_JOBS } from '#lib/admin-info.js';
import { parseWiki } from '#lib/editor/index.js';
import { listPeople, listTraining, todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { jobGuide } from '#lib/server/academy.js';
import { jobPaths } from '#lib/server/people-profile.js';
import { aheadJobs } from '#lib/server/my-dashboard.js';
import {
	isTrainingJob,
	livePaths,
	progressFor,
	tickSelf,
	trainingRow
} from '#lib/server/training-paths.js';
import { firstJob, waitingForSignOff } from '#lib/training-paths.js';
import { inCreativeWorkspace } from '#lib/server/nav-team.js';
import { jobTeam, onTeamRota } from '#lib/rota-teams.js';
import { listPages } from '#lib/server/wiki.js';
import { liveCourses, passedCourses } from '#lib/server/courses.js';
import { loadPanicDeck } from '#lib/server/panic-cards.js';
import {
	formsInApp,
	TRAINING_JOBS as FORM_JOBS,
	TRAINING_LEVELS,
	resultMessage,
	sendForm,
	trainingDefaults,
	trainingPayload
} from '#lib/server/forms.js';
import { formsDeps, requireFormsOn } from '#lib/server/forms-route.js';
import {
	CREATIVE_FORM_JOBS,
	creativeTraining,
	creativeTrainingDefaults,
	formsStayInHub,
	storeCreativeForm
} from '#lib/server/creative-forms.js';
import { can } from '#lib/capabilities.js';
import { personKey } from '#lib/server/person-key.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'guides.read', url);
	depends('rota:data');
	const key = personKey(locals);
	// A guest's name is only what an admin typed: never match it to a Roster row.
	const rota = locals.role === 'guest' ? null : locals.rota;
	const formsOn = formsInApp(env) && !!rota;
	const [people, training, paths, marks, pages, deck, coming, passed, live] = await Promise.all([
		listPeople(env.DB),
		listTraining(env.DB),
		livePaths(env.DB),
		progressFor(env.DB, key),
		listPages(env.DB),
		// The cards only (title and job); they open on the one help page.
		can(locals.roles, 'gear.read') ? loadPanicDeck(env.DB).catch(() => null) : null,
		// The jobs on their next dates, for the job My jobs opens on and the day a Sunday step names.
		rota ? aheadJobs(env.DB, rota, todayIso()) : [],
		passedCourses(env.DB, key),
		liveCourses(env.DB)
	]);
	const me = rota ? people.find((p) => p.rota === rota) : undefined;
	const row = me ? trainingRow(training, me) : undefined;
	const levels = Object.fromEntries(TRAINING_JOBS.map((j) => [j, row?.[j] ?? '']));
	// A guide step nobody has linked yet opens the job's own guide, so no step only names a thing. A
	// course that is not published has no page to open: its step says so instead (PathSteps).
	const open = new Set(live.map((c) => c.slug));
	const list = jobPaths(paths, marks, levels, passed).map((p) => {
		const own = p.steps.some((s) => s.kind === 'guide' && !s.ref) ? jobGuide(p.job, pages) : '';
		const ref = (s: (typeof p.steps)[number]) =>
			s.kind === 'guide' ? s.ref || own : s.kind === 'course' && !open.has(s.ref) ? '' : s.ref;
		return { ...p, steps: p.steps.map((s) => ({ ...s, ref: ref(s) })) };
	});
	// Start on the job asked for, else one you are learning, else one you have begun, else your
	// first job. The workspace's own jobs are looked at first (Photo and Video in Creative).
	const asked = url.searchParams.get('job');
	const creative = await inCreativeWorkspace(
		env.DB,
		{ roles: locals.roles, person: key },
		'/my/learn/paths'
	);
	const pick =
		(isTrainingJob(asked) && asked) ||
		firstJob(
			list,
			creative,
			creative || me?.creativeRota === true,
			coming.map((a) => a.job)
		);
	// Jobs where the leaders' queue already lists you for a sign-off (the same test as
	// `signOffsWaiting`): only there may the path say they "have been told". Nothing is sent.
	// Each job on its own team's rota (a Creative-only person is told about Photo and Video).
	const told = me
		? paths
				.filter((p) => onTeamRota(me, jobTeam(p.job)))
				.filter((p) =>
					waitingForSignOff(
						p.steps,
						marks.filter((m) => m.job === p.job),
						row?.[p.job],
						passed
					)
				)
				.map((p) => p.job)
		: [];
	return {
		paths: list,
		told,
		job: pick,
		// The days they are on each job soon, for its Sunday steps.
		ahead: coming,
		intros: Object.fromEntries(paths.map((p) => [p.job, parseWiki(p.body)])),
		guides: pages
			.filter((p) => p.area !== 'course' && !p.archivedAt)
			.map((p) => ({ slug: p.slug, title: p.title, jobs: p.jobs })),
		panic: (deck?.cards ?? []).map((c) => ({ slug: c.slug, title: c.title, job: c.job })),
		// "Already know this job? Tell us": the training form, only while it is switched on.
		// Creative-only while the hub keeps the Creative rota: Photo and Video, kept for the
		// Creative leads (creative-forms.ts), never the Sheet.
		tell: formsOn
			? formsStayInHub(me)
				? {
						jobs: [...CREATIVE_FORM_JOBS],
						levels: [...TRAINING_LEVELS],
						defaults: creativeTrainingDefaults(me, training),
						hub: true
					}
				: {
						jobs: [...FORM_JOBS],
						levels: [...TRAINING_LEVELS],
						defaults: trainingDefaults(me, training),
						hub: false
					}
			: null,
		courses: live.map((c) => ({ slug: c.slug, title: c.title }))
	};
};

export const actions: Actions = {
	tick: async ({ locals, url, request }) => {
		requireCan(locals, 'guides.read', url);
		const f = await request.formData();
		const job = String(f.get('job') ?? '');
		if (!isTrainingJob(job)) return fail(400, { message: 'That job is not one we train for.' });
		const r = await tickSelf(
			env.DB,
			personKey(locals),
			job,
			String(f.get('step') ?? ''),
			f.get('done') === '1'
		);
		if (!r.ok) return fail(r.status, { message: r.message });
		return { ok: true, message: r.message };
	},
	// The training form (was /my/training): the Sheet's trainingUpdate action, the person is
	// always locals.rota. Off (404) unless FORMS_IN_APP is on.
	training: async ({ locals, url, request }) => {
		requireCan(locals, 'guides.read', url);
		requireFormsOn();
		if (locals.role === 'guest' || !locals.rota)
			return fail(403, { message: 'Only people on the team can send this.' });
		const f = await request.formData();
		const text = (k: string) => String(f.get(k) ?? '');
		const rota = locals.rota;
		const me = (await listPeople(env.DB)).find((p) => p.rota === rota);
		if (formsStayInHub(me)) {
			const mine = { jobs: { photo: text('photo'), video: text('video') }, note: text('note') };
			const r = await storeCreativeForm(env.DB, rota, 'training', creativeTraining(mine));
			if (r.state === 'ok') return { trainingSent: true as const };
			return fail(r.state === 'invalid' ? 400 : 409, {
				trainingState: r.state,
				message: resultMessage(r),
				values: mine
			});
		}
		const values = {
			jobs: {
				camera: text('camera'),
				sound: text('sound'),
				pro: text('pro'),
				stream: text('stream')
			},
			note: text('note')
		};
		const r = await sendForm(formsDeps(), rota, trainingPayload(rota, values));
		if (r.state === 'ok') return { trainingSent: true as const };
		return fail(r.state === 'invalid' ? 400 : 409, {
			trainingState: r.state,
			message: resultMessage(r),
			values
		});
	}
};
