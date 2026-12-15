// One item: what it is, its guides, its open faults, and "Report a fault". The person on a
// report is always `locals.rota`. A fault goes to the hub's list only: nothing to the Sheet,
// no email.
import { isFirstService } from '#lib/catalog.js';
import { dayServices } from '#lib/day-services.js';
import { getMeta, servicesInRange, todayIso } from '#lib/server/db.js';
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { isKitJob } from '#lib/kit.js';
import { openLoanFor } from '#lib/server/gear-loans.js';
import { isKitLeader, mayOpenGear, mayTakeKit } from '#lib/server/kit-access.js';
import { can } from '#lib/capabilities.js';
import { libraryForGear, seesPrivate } from '#lib/server/library.js';
import { openFaultsFor, reportFault } from '#lib/server/faults.js';
import { queuePush } from '#lib/server/push-run.js';
import { gearPhotos, getGear } from '#lib/server/gear.js';
import { mapsForGear } from '#lib/server/gear-maps.js';
import { portsFor } from '#lib/server/gear-ports.js';
import { impactForGear } from '#lib/server/gear-impact.js';
import { listUpkeep } from '#lib/server/gear-upkeep.js';
import { loadPanicDeck } from '#lib/server/panic-cards.js';
import { listPages } from '#lib/server/wiki.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params }) => {
	const item = await getGear(env.DB, params.id);
	// AV people see every item; a Creative person sees photo and video kit (the kit bag).
	if (!item || !mayOpenGear(locals.roles, item.job)) {
		requireCan(locals, 'gear.read', url);
		error(404, 'That item is not on the list any more. Ask a leader.');
	}
	const loan = isKitJob(item.job)
		? await openLoanFor(env.DB, item.id, mayTakeKit(locals.roles) ? (locals.rota ?? '') : '')
		: null;
	const day = todayIso();
	const [faults, pages, deck, photos, maps, impact, upkeep, ports, todayServices] =
		await Promise.all([
			openFaultsFor(env.DB, item.id),
			listPages(env.DB),
			loadPanicDeck(env.DB),
			gearPhotos(env.DB, [item]),
			mapsForGear(env.DB, item.id),
			impactForGear(env.DB, item.id),
			// Upkeep is the booths' own: a Creative-only reader gets none.
			can(locals.roles, 'gear.read') ? listUpkeep(env.DB) : [],
			portsFor(env.DB, item.id),
			// Today's services, so a fault reported on the day picks its service by itself.
			Promise.all([servicesInRange(env.DB, day, day), getMeta(env.DB)]).then(([rows, meta]) =>
				// A fault is stored against the first two only, so an added service is not offered.
				dayServices(rows, meta?.setup).filter((s) => s.special || isFirstService(s.name))
			)
		]);
	const titles = new Map(pages.map((p) => [p.slug, p.title]));
	// Help cards: the ones that name this item. With none, the cards for the same job (or, for
	// an any-job item, in the same room), so the page a panicking volunteer lands on from a
	// sticker is never a dead end.
	const linked = deck.cards.filter((c) => c.gear.some((g) => g.id === item.id));
	const near = linked.length
		? []
		: deck.cards.filter(
				(c) =>
					(item.job && c.job === item.job) ||
					(!item.job && item.room && c.gear.some((g) => g.room === item.room))
			);
	const shownCards = linked.length ? linked : near;
	// Guides: the ones linked to it, else the ones its help cards point at.
	const own = item.guides.flatMap((slug) => {
		const title = titles.get(slug);
		return title ? [{ slug, title }] : [];
	});
	const viaCards = new Map<string, string>();
	for (const c of shownCards)
		for (const t of c.tries)
			if (t.guide && !viaCards.has(t.guide.slug)) viaCards.set(t.guide.slug, t.guide.title);
	return {
		item,
		todayServices,
		/** The kit bag panel: only for photo and video kit. */
		kit: isKitJob(item.job)
			? {
					loan,
					today: todayIso(),
					canTake: mayTakeKit(locals.roles),
					leader: isKitLeader(locals.roles)
				}
			: null,
		canReport: can(locals.roles, 'faults.report'),
		today: todayIso(),
		/** This item's upkeep jobs, soonest first. */
		upkeep: upkeep
			.filter((u) => u.gearId === item.id)
			.sort((a, b) => a.nextDue.localeCompare(b.nextDue))
			.map((u) => ({
				id: u.id,
				what: u.what,
				everyN: u.everyN,
				everyUnit: u.everyUnit,
				nextDue: u.nextDue
			})),
		faults,
		/** Its sockets, for the Ports card (names and kinds, never anything private). */
		ports,
		photo: photos[item.photo] ?? null,
		/** The booth maps this item is on, for "Show on the map". */
		maps,
		/** "If this is out": what loses signal, one line per map. Names of equipment only. */
		impact: impact.map((i) => ({ mapId: i.mapId, mapName: i.mapName, line: i.line })),
		/** True when the cards and guides below are for its job or room, not linked to it. */
		nearby: { cards: !linked.length && near.length > 0, guides: !own.length && viaCards.size > 0 },
		// Its manual and papers, so a sticker leads to the manual in two taps.
		documents: can(locals.roles, 'library.read')
			? await libraryForGear(env.DB, item.id, { priv: seesPrivate(locals.roles) })
			: [],
		guides: own.length ? own : [...viaCards].map(([slug, title]) => ({ slug, title })),
		cards: shownCards.map((c) => ({ slug: c.slug, title: c.title }))
	};
};

export const actions: Actions = {
	// Layout loads do not guard form actions, so check here too.
	report: async ({ request, locals, url, params }) => {
		const { rota } = requireCan(locals, 'faults.report', url);
		const item = await getGear(env.DB, params.id);
		if (!item) return fail(404, { message: 'That item is not on the list any more.' });
		const f = await request.formData();
		const field = (k: string) => String(f.get(k) ?? '');
		const r = await reportFault(env.DB, rota, {
			gearId: item.id,
			what: field('what'),
			happenedAt: field('happenedAt'),
			service: field('service'),
			stopping: field('stopping')
		});
		if (r.ok && field('stopping') === 'yes') queuePush();
		if (r.ok) return { message: "Reported. It is on the leaders' list." };
		if (r.reason === 'limited')
			return fail(429, {
				message: 'That is a lot of reports in a short time. Tell a leader in person.'
			});
		return fail(400, { problems: r.problems });
	}
};
