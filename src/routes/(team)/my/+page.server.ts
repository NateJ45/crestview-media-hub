// My Sundays: the get-ready card for the next Sunday with a job, everything coming up,
// and the whole team for the next service day. Also "I'll be there" and its undo, which
// live in D1 only (nothing goes to the Sheet, nobody is emailed), and "Can you cover?":
// a coordinator's in-app ask, answered Yes (fills the slot through the Sheet) or No.
// Below the lead: "Your year" (own numbers only) and open jobs you are trained for ("I can
// do this" stores an offer in D1; a coordinator puts you in). Learning is on /my/learn.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { confirm, unconfirm } from '#lib/server/confirmations.js';
import { requireRole } from '#lib/server/guards.js';
import { todayIso } from '#lib/server/db.js';
import { newsCard } from '#lib/server/announcements.js';
import { answerRequest, coverForPerson, myRequests } from '#lib/server/requests.js';
import { teamDeps } from '#lib/server/team-env.js';
import {
	currentTeamDay,
	loadMySundays,
	loadThisSunday,
	withFirstSunday
} from '#lib/server/team-sundays.js';
import { loadMyYear, nextLearningStep, orderArrived } from '#lib/server/my-dashboard.js';
import { offerSlot, openJobsFor, withdrawOffer } from '#lib/server/slot-offers.js';
import { arrivalsOn } from '#lib/arrivals.js';
import { hereState } from '#lib/server/arrivals.js';
import { feedLinks } from '#lib/server/calendar-feed.js';
import { firstRunFor } from '#lib/server/first-run.js';
import { newcomerFor } from '#lib/server/newcomer.js';
import type { FirstRunState } from '#lib/first-run.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, depends, url }) => {
	depends('rota:data');
	const today = todayIso();
	const rota = locals.rota!;
	// Once today's services are over, asks, open jobs and the team card start from tomorrow.
	const from = await currentTeamDay(env.DB, today);
	const [sundays, team, requests, cover, news, year, openJobs] = await Promise.all([
		loadMySundays(env.DB, rota, today),
		loadThisSunday(env.DB, rota, from),
		myRequests(env.DB, rota, from),
		coverForPerson(env.DB, rota, from),
		newsCard(env.DB, rota, locals.roles, today),
		loadMyYear(env.DB, rota, today),
		openJobsFor(env.DB, rota, from)
	]);
	const orderIn = await orderArrived(env.DB, sundays.next?.date ?? null);
	// The job path you are on, for the ring beside the ticket (your own row only).
	const path = await nextLearningStep(env.DB, rota).catch(() => null);
	// The personal calendar feed (null while LINK_SECRET is unset): calendar-feed.ts.
	const calendar = await feedLinks(env, env.DB, rota, url).catch(() => null);
	// "Get set up": remembered per person in D1 (first-run.ts).
	const firstRun: FirstRunState = await firstRunFor(env.DB, rota).catch(() => ({
		done: [],
		dismissed: true
	}));
	// The newcomer path (newcomer.ts): the welcome, your first day, showing someone.
	const newcomer = await newcomerFor(env.DB, rota, today).catch(() => ({
		welcome: null,
		plan: null,
		showing: [],
		howAsk: null
	}));
	// "I'm here" (ARRIVALS = on only): today's window and your own check-in, read only.
	const here = arrivalsOn(env) ? await hereState(env.DB, rota).catch(() => null) : null;
	return {
		here,
		newcomer,
		today,
		// A newcomer's planned first Sunday also shows in "Your next Sundays".
		sundays: withFirstSunday(sundays, newcomer.plan, today),
		team,
		requests,
		cover,
		news,
		year,
		path,
		openJobs,
		orderIn,
		calendar,
		firstRun
	};
};

export const actions: Actions = {
	// The person is always the signed-in one, never a form field.
	confirm: async ({ locals, request, url }) => {
		const { rota } = requireRole(locals, 'volunteer', url);
		const id = String((await request.formData()).get('id') ?? '');
		const r = await confirm(env.DB, rota, id, todayIso(), 'app');
		if (!r.ok) return fail(409, { id, message: r.message });
		return { id, confirmed: true, message: r.message };
	},
	unconfirm: async ({ locals, request, url }) => {
		const { rota } = requireRole(locals, 'volunteer', url);
		const id = String((await request.formData()).get('id') ?? '');
		const r = await unconfirm(env.DB, rota, id);
		return { id, confirmed: false, message: r.message };
	},
	answer: async ({ locals, request, url }) => {
		const { rota } = requireRole(locals, 'volunteer', url);
		const f = await request.formData();
		const request_ = String(f.get('request') ?? '');
		const answer = f.get('answer') === 'yes' ? 'yes' : 'no';
		const r = await answerRequest(teamDeps(), rota, request_, answer, todayIso());
		const data = { request: request_, answer, filled: !!r.filled, message: r.message };
		return r.ok ? data : fail(409, data);
	},
	// "I can do this": an offer in D1 only. Nothing goes to the Sheet, nobody is emailed.
	offer: async ({ locals, request, url }) => {
		const { rota } = requireRole(locals, 'volunteer', url);
		const f = await request.formData();
		const input = { serviceId: String(f.get('id') ?? ''), slot: String(f.get('slot') ?? '') };
		const r = await offerSlot(env.DB, rota, input, todayIso());
		const data = { offerKey: `${input.serviceId}:${input.slot}`, message: r.message };
		return r.ok ? data : fail(409, data);
	},
	withdrawOffer: async ({ locals, request, url }) => {
		const { rota } = requireRole(locals, 'volunteer', url);
		const f = await request.formData();
		const r = await withdrawOffer(env.DB, rota, String(f.get('offer') ?? ''));
		const data = { offerKey: String(f.get('key') ?? ''), message: r.message };
		return r.ok ? data : fail(409, data);
	}
};
