// An order of service on paper (docs/REFERENCE.md "Service page"): the list the service page shows
// this person, one sheet a service. A leader whose own copy is ahead of the page prints that copy,
// and the sheet says so. Reads only. `?service=` is picked in the page, never here.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { ACTING_ROLE } from '#lib/capabilities.js';
import { linesOf, orderTotal, viewWords } from '#lib/order-rows.js';
import { orderFromItems } from '#lib/service-order.js';
import { isServiceDate } from '#lib/service-page.js';
import { childDay } from '#lib/server/child-day.js';
import { servicesInRange, todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { orderPart } from '#lib/server/service-page/order.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const acting = locals.roles.includes(ACTING_ROLE);
	const { rota } = requireCan(locals, acting ? 'team.enter' : 'service.read', url);
	if (!isServiceDate(params.date)) error(404, 'Not found');
	const today = todayIso();
	if (acting && (await childDay(env.DB, rota, params.date, today)) !== params.date)
		error(404, 'Not found');
	const part = await orderPart(
		env.DB,
		{ roles: locals.roles, rota: rota ?? '', person: personKey(locals), acting },
		{
			date: params.date,
			today,
			rows: await servicesInRange(env.DB, params.date, params.date),
			team: null
		}
	);
	const sheets = (part?.views ?? []).flatMap((v) => {
		const own = part?.editor?.services.find((s) => s.key === v.key);
		const draft = own?.order && (!own.order.sharedAt || own.order.changedSinceShared);
		const order =
			own?.order && draft
				? orderFromItems(
						own.service,
						[],
						own.order.items,
						new Map(own.setlist.map((s) => [s.id, s.songKey]))
					)
				: v.order;
		const rows = linesOf(order, v.startAt);
		return rows.length
			? [
					{
						key: v.key,
						words: viewWords(v),
						about: { title: v.title, date: params.date, time: v.time },
						rows: rows.map(({ words: _w, chart: _c, cues: _q, ...r }) => r),
						total: orderTotal(order, v.startAt),
						note: draft
							? 'A draft: the team does not see this on the page yet.'
							: v.from === 'usual'
								? "The usual order, not this week's."
								: ''
					}
				]
			: [];
	});
	return { date: params.date, sheets };
};
