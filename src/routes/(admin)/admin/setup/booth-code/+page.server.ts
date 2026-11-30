// The printable booth QR code for "I'm here" (coordinators: rota.read). The code is drawn on
// the server and holds only the address of /my/here: scanning it needs a sign-in and records
// nothing by itself. A plain 404 unless ARRIVALS is "on".
import { env } from 'cloudflare:workers';
import { requireArrivalsOn } from '#lib/server/arrivals.js';
import { requireCan } from '#lib/server/guards.js';
import { publicOrigin } from '#lib/server/origin.js';
import { qrSvg } from '#lib/qr.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireArrivalsOn(env);
	requireCan(locals, 'rota.read', url);
	const address = `${publicOrigin(env, url)}/my/here?from=qr`;
	return { address, ...qrSvg(address) };
};
