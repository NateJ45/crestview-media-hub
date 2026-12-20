// My details: the profile (picture, about me, what teammates see: D1 and R2 only, docs/REFERENCE.md
// "Profiles and team directory"), wishes (Roster K:R through setMyWishes) and away dates
// (a count only: they are pressed on the month on My Schedule). The person is always the viewer, never a form field.
import { heldWordsOn } from '#lib/service-words.js';
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { addDays, getMeta, listPeople, servicesInRange, todayIso } from '#lib/server/db.js';
import { FAV_JOBS, NEVER_WEEKS, saveWishes, wishesOf } from '#lib/server/team-actions.js';
import { finishedToday } from '#lib/service-day.js';
import { teamDeps } from '#lib/server/team-env.js';
import { hubSetWishes } from '#lib/server/away-dates.js';
import { markSheet } from '#lib/server/away-store.js';
import { jobsOf, jobWords } from '#lib/team.js';
import { TRAINING_INFO, TRAINING_JOBS } from '#lib/admin-info.js';
import { pathProgress } from '#lib/training-paths.js';
import { parseCoordinators } from '#lib/server/access.js';
import { markStep } from '#lib/server/first-run.js';
import { requireCan, requireNotActing } from '#lib/server/guards.js';
import {
	askForChild,
	childDevices,
	endLink,
	linksOfChild,
	linksOfGuardian,
	liveLinkOf,
	openAsksOf,
	signOutChildEverywhere
} from '#lib/server/guardians.js';
import { clearGuardianColumn } from '#lib/server/guardian-roster.js';
import { personKey } from '#lib/server/person-key.js';
import { ownMinorView, sharingIsLocked } from '#lib/server/minors.js';
import {
	AVATAR_PROBLEM_WORDS,
	dismissNudge,
	faceOf,
	getProfile,
	nameTaken,
	removePicture,
	saveDrawn,
	savePhoto,
	saveSharing,
	saveText,
	type AvatarFile
} from '#lib/server/profiles.js';
import { checkPhone, checkText, faceKey, PROFILE_LIMITS } from '#lib/profiles.js';
import { listTraining } from '#lib/server/db.js';
import { livePaths, progressFor, trainingRow } from '#lib/server/training-paths.js';
import type { Actions, PageServerLoad } from './$types';

/** How far ahead the away list goes. */
const AWAY_WEEKS = 16;

/** The viewer's own profile, with what only they may see. */
async function myProfile(locals: App.Locals, people: Awaited<ReturnType<typeof listPeople>>) {
	const key = personKey(locals);
	const [p, meta, locked] = await Promise.all([
		getProfile(env.DB, key),
		getMeta(env.DB),
		sharingIsLocked(env.DB, key)
	]);
	const coordinator = parseCoordinators(meta?.setup?.coordinators).includes(faceKey(key));
	return {
		rota: key,
		displayName: p.displayName,
		bio: p.bio,
		does: p.does,
		fact: p.fact,
		// What others see: a hidden picture is not drawn, here either.
		face: faceOf(p),
		avatarKind: p.avatarKind,
		pictureHidden: p.pictureHidden,
		textHidden: p.textHidden,
		phone: p.phone,
		showEmail: p.showEmail && !locked,
		showPhone: p.showPhone && !locked,
		sharingLocked: locked,
		email: people.find((x) => x.rota === key)?.email ?? '',
		nudge: coordinator && !locked && !p.nudged && !p.showEmail && !p.showPhone
	};
}

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	// Off the rota (flow audit 2026-12-11): the directory's own profile only, keyed by personKey.
	// Wishes, away days, learning paths and the guardian card are the Roster's and stay out.
	if (!can(locals.roles, 'team.enter')) {
		requireCan(locals, 'team.directory', url);
		const profile = await myProfile(locals, []);
		return {
			onRota: false,
			profile,
			under18: null,
			guardian: null,
			actingDevices: null,
			learning: [],
			wishes: null,
			choices: { services: [], maxPerMonth: [], contact: [], never: [], fav: [] },
			others: [] as string[],
			away: [] as { id: string; date: string; note: string; away: boolean; jobs: string }[]
		};
	}
	requireCan(locals, 'team.enter', url);
	depends('rota:data');
	const rota = locals.rota!;
	const today = todayIso();
	// One step: the profile chains onto the people list it needs, and the under-18 view starts
	// beside everything else instead of after it.
	const peopleP = listPeople(env.DB);
	const [meta, people, rows, training, paths, marks, profile, under18, guardian] =
		await Promise.all([
			getMeta(env.DB),
			peopleP,
			servicesInRange(env.DB, today, addDays(today, AWAY_WEEKS * 7)),
			listTraining(env.DB),
			livePaths(env.DB),
			progressFor(env.DB, rota),
			can(locals.roles, 'team.directory') ? peopleP.then((ps) => myProfile(locals, ps)) : null,
			// Their own record only, with no guardian details; null for everyone 18 and over.
			ownMinorView(env.DB, rota),
			// "Add my child" (docs/GUARDIANS-PLAN.md): the viewer's own links and asks, never while a
			// guardian is looking at a child's hub, never for an under-18 (they get no data at all).
			guardianCardFor(locals)
		]);
	const me = people.find((p) => p.rota === rota);
	const row = me ? trainingRow(training, me) : undefined;
	// A line per job: what the Training tab says and how far along its learning path.
	const learning = TRAINING_JOBS.map((job) => {
		const { done, total } = pathProgress(
			paths.find((p) => p.job === job)?.steps ?? [],
			marks.filter((m) => m.job === job)
		);
		return {
			job,
			label: TRAINING_INFO[job].job,
			tone: TRAINING_INFO[job].tone,
			level: row?.[job] ?? '',
			done,
			total
		};
	});
	return {
		onRota: true,
		profile,
		under18,
		guardian,
		actingDevices: await actingDevices(locals),
		learning,
		wishes: me ? wishesOf(me) : null,
		choices: {
			services: meta?.choices?.services ?? [],
			maxPerMonth: meta?.choices?.maxPerMonth ?? [],
			contact: meta?.choices?.contact ?? [],
			never: [...NEVER_WEEKS],
			fav: [...FAV_JOBS]
		},
		others: people.filter((p) => p.rota !== rota && p.status === 'On rota').map((p) => p.rota),
		// "Mark away" is not offered for a service that is already over.
		away: rows
			.filter((s) => !finishedToday(new Date(), s, meta?.setup, rota))
			.map((s) => ({
				id: s.id,
				date: s.date,
				note: s.special ? s.note : '',
				away: s.away.includes(rota),
				jobs: heldWordsOn(jobsOf(s, rota), s)
			}))
	};
};

/** The guardian card's data: only for the person themselves (never while acting). */
async function guardianCardFor(locals: App.Locals) {
	if (locals.actor || !locals.rota) return null;
	const ref = { rota: locals.rota, email: locals.user?.email ?? '' };
	const [links, asks] = await Promise.all([linksOfGuardian(env.DB, ref), openAsksOf(env.DB, ref)]);
	const devices = await Promise.all(links.map((l) => childDevices(env.DB, l.child)));
	return {
		children: links.map((l, i) => ({ id: l.id, name: l.child, devices: devices[i] })),
		asks: asks.map((a) => ({ id: a.id, name: a.askedName }))
	};
}

/** While looking at a child's hub: that child's own devices (the viewer is already a live guardian
 *  of them, viewer.ts), with one link id to sign out through. Null outside acting. */
async function actingDevices(locals: App.Locals) {
	if (!locals.actor || !locals.rota) return null;
	const [link] = await linksOfChild(env.DB, locals.rota);
	if (!link) return null;
	return { id: link.id, devices: await childDevices(env.DB, locals.rota) };
}

/** Every profile action: the capability, then the viewer's own key. */
function own(locals: App.Locals, url: URL): string {
	requireCan(locals, 'team.directory', url);
	return personKey(locals);
}

const setUp = (person: string) => markStep(env.DB, person, 'profile');

async function avatarFile(v: FormDataEntryValue | null, max: number): Promise<AvatarFile | null> {
	if (!(v instanceof File) || v.size === 0) return null;
	// Too large: do not even read it (checkAvatarFile says why).
	if (v.size > max) return { mime: v.type, bytes: new Uint8Array(max + 1) };
	return { mime: v.type, bytes: new Uint8Array(await v.arrayBuffer()) };
}

export const actions: Actions = {
	// "Add my child": stores an ask for a leader. Nothing else: no Roster row, no email, no Sheet write.
	addChild: async ({ locals, url, request }) => {
		requireCan(locals, 'team.enter', url);
		requireNotActing(locals);
		const f = await request.formData();
		const r = await askForChild(env.DB, locals.rota!, {
			first: f.get('first'),
			last: f.get('last'),
			jobs: f.get('jobs')
		});
		if (!r.ok) return fail(400, { form: 'addChild', message: r.message });
		return { form: 'addChild', message: 'Asked. A leader will say yes from their list.' };
	},
	// "Sign out everywhere" for a linked child: only that child's sessions. The guardian must hold the
	// link (their own, or the child they are looking at); a stranger's id is a plain 404.
	signOutChild: async ({ locals, url, request }) => {
		requireCan(locals, 'team.enter', url);
		const id = Number((await request.formData()).get('id'));
		const link = Number.isInteger(id) ? await liveLinkOf(env.DB, id) : null;
		let mine = false;
		if (link && locals.actor) mine = link.child.toLowerCase() === (locals.rota ?? '').toLowerCase();
		else if (link && locals.rota) {
			const ref = { rota: locals.rota, email: locals.user?.email ?? '' };
			mine = (await linksOfGuardian(env.DB, ref)).some((l) => l.id === link.id);
		}
		if (!link || !mine)
			return fail(404, { form: 'signOutChild', message: 'That link is already ended.' });
		await signOutChildEverywhere(env.DB, link, locals.actor?.key ?? locals.rota!);
		return { form: 'signOutChild', message: 'Signed out everywhere.' };
	},
	// A guardian ends their own link (the leaders can too, on the child's page). Ended, never deleted.
	endChild: async ({ locals, url, request }) => {
		requireCan(locals, 'team.enter', url);
		requireNotActing(locals);
		const id = Number((await request.formData()).get('id'));
		const rota = locals.rota!;
		const done = Number.isInteger(id)
			? await endLink(env.DB, id, rota, { rota, email: locals.user?.email ?? '' })
			: ({ ok: false } as const);
		if (!done.ok) return fail(404, { form: 'endChild', message: 'That link is already ended.' });
		// The Roster's Guardian column goes back to blank when no one else is left on it.
		await clearGuardianColumn(env, env.DB, done.link, rota).catch(() => {});
		return { form: 'endChild', message: 'The link is ended.' };
	},
	about: async ({ locals, url, request }) => {
		const person = own(locals, url);
		const f = await request.formData();
		const check = checkText({
			displayName: f.get('displayName'),
			bio: f.get('bio'),
			does: f.get('does'),
			fact: f.get('fact')
		});
		if (!check.ok)
			return fail(400, {
				form: 'about',
				errors: check.errors,
				message: Object.values(check.errors)[0]
			});
		if (nameTaken(await listPeople(env.DB), person, check.value.displayName)) {
			const errors = { displayName: 'That is someone else on the rota. Pick another.' };
			return fail(400, { form: 'about', errors, message: errors.displayName });
		}
		await saveText(env.DB, person, check.value);
		await setUp(person);
		return { form: 'about', message: 'Saved. Your team can see it now.' };
	},
	sharing: async ({ locals, url, request }) => {
		const person = own(locals, url);
		const f = await request.formData();
		const refuse = (message: string) => fail(400, { form: 'sharing', message });
		const phone = checkPhone(f.get('phone'));
		if (!phone.ok) return refuse(phone.message);
		const showPhone = f.has('showPhone');
		if (showPhone && !phone.value) return refuse('Add your number before switching it on.');
		await saveSharing(env.DB, person, {
			showEmail: f.has('showEmail'),
			showPhone,
			phone: phone.value
		});
		return { form: 'sharing', message: 'Saved.' };
	},
	// The one Save on the Profile view: the words and the sharing switches together. Both are
	// checked first, so a problem in either saves nothing and says which field to fix.
	profile: async ({ locals, url, request }) => {
		const person = own(locals, url);
		const f = await request.formData();
		const check = checkText({
			displayName: f.get('displayName'),
			bio: f.get('bio'),
			does: f.get('does'),
			fact: f.get('fact')
		});
		if (!check.ok)
			return fail(400, {
				form: 'about',
				errors: check.errors,
				message: Object.values(check.errors)[0]
			});
		if (nameTaken(await listPeople(env.DB), person, check.value.displayName)) {
			const errors = { displayName: 'That is someone else on the rota. Pick another.' };
			return fail(400, { form: 'about', errors, message: errors.displayName });
		}
		const phone = checkPhone(f.get('phone'));
		if (!phone.ok) return fail(400, { form: 'sharing', message: phone.message });
		const showPhone = f.has('showPhone');
		if (showPhone && !phone.value)
			return fail(400, { form: 'sharing', message: 'Add your number before switching it on.' });
		await saveText(env.DB, person, check.value);
		await saveSharing(env.DB, person, {
			showEmail: f.has('showEmail'),
			showPhone,
			phone: phone.value
		});
		await setUp(person);
		return { form: 'profile', message: 'Saved. Your team can see it now.' };
	},
	nudge: async ({ locals, url }) => {
		await dismissNudge(env.DB, own(locals, url));
		return { form: 'nudge' };
	},
	photo: async ({ locals, url, request }) => {
		const person = own(locals, url);
		const f = await request.formData();
		const r = await savePhoto(env.DB, env.MEDIA, person, {
			big: await avatarFile(f.get('big'), PROFILE_LIMITS.bigBytes),
			small: await avatarFile(f.get('small'), PROFILE_LIMITS.smallBytes)
		});
		if (!r.ok) return fail(400, { form: 'photo', message: AVATAR_PROBLEM_WORDS[r.problem] });
		await setUp(person);
		return { form: 'photo', message: 'Your picture is saved.' };
	},
	drawn: async ({ locals, url, request }) => {
		const person = own(locals, url);
		const f = await request.formData();
		const ok = await saveDrawn(env.DB, env.MEDIA, person, {
			kind: f.get('kind'),
			emblem: f.get('emblem'),
			tone: f.get('tone')
		});
		if (!ok) return fail(400, { form: 'drawn', message: 'Pick one of the shapes and colours.' });
		await setUp(person);
		return { form: 'drawn', message: 'Your picture is saved.' };
	},
	removePicture: async ({ locals, url }) => {
		await removePicture(env.DB, env.MEDIA, own(locals, url));
		return { form: 'drawn', message: 'Removed. Your initial shows again.' };
	},
	wishes: async ({ locals, url, request }) => {
		requireCan(locals, 'team.enter', url);
		const f = await request.formData();
		const never = NEVER_WEEKS.filter((w) => f.getAll('never').includes(w));
		const r = await saveWishes(teamDeps(), locals.rota!, {
			services: String(f.get('services') ?? ''),
			maxPerMonth: String(f.get('maxPerMonth') ?? ''),
			best: String(f.get('best') ?? ''),
			never: [...never],
			notRunning: f.get('notRunning') === 'Yes',
			with: String(f.get('with') ?? ''),
			notWith: String(f.get('notWith') ?? ''),
			fav: String(f.get('fav') ?? '')
		});
		if (!r.ok) return fail(409, { form: 'wishes', message: r.message, current: r.current ?? null });
		// The hub's own "never these weeks" rows follow the Roster's: both are read together
		// (`withHubWishes`), so a week taken off here must come off there too.
		const ids = await hubSetWishes(env.DB, locals.rota!, [...never], locals.rota!, 'self');
		await markSheet(env.DB, ids, 'sent');
		return { form: 'wishes', message: r.message };
	}
};
