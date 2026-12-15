// The print version of a sent order of service (docs/SERVICE-PAGE-PLAN.md section 4 "The email").
// No sign-in: the token names one send (`order1.`, order-link.ts). It draws the copy that was sent,
// never the working copy, works until 14 days after the service, is never cached or indexed (the
// hook's /go/ headers), has no links into the hub, and never writes.
import { env } from 'cloudflare:workers';
import { minutesOf } from '#lib/service-order-edit.js';
import { sentRows, totalLine } from '#lib/order-send.js';
import { todayIso } from '#lib/server/db.js';
import { verifyOrderToken } from '#lib/server/order-link.js';
import { aboutOf, printUntil } from '#lib/server/order-mail.js';
import { getOrderSend } from '#lib/server/order-sends.js';
import type { PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = async ({ params }) => {
	const id = await verifyOrderToken(env.LINK_SECRET, params.token);
	if (!id) return { state: 'expired' as const };
	const send = await getOrderSend(env.DB, id);
	if (!send || send.cancelledAt) return { state: 'expired' as const };
	const about = await aboutOf(env.DB, send.serviceId, send.service);
	if (!about || todayIso() > printUntil(about.date)) return { state: 'expired' as const };
	const startAt = minutesOf(about.time);
	return {
		state: 'ok' as const,
		about,
		rows: sentRows(send.items, startAt),
		total: totalLine(send.items, startAt),
		note: send.note
	};
};
