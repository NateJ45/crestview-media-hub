// Gear stickers (gear.manage). The QR code is drawn here on the server and holds only the
// hub's address for the item (PUBLIC_ORIGIN + /g/<id>): nothing about the item itself.
import { env } from 'cloudflare:workers';
import { gearPath } from '#lib/gear.js';
import { qrSvg } from '#lib/qr.js';
import { requireCan } from '#lib/server/guards.js';
import { listGear } from '#lib/server/gear.js';
import { publicOrigin } from '#lib/server/origin.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'gear.manage', url);
	const origin = publicOrigin(env, url);
	return {
		stickers: (await listGear(env.DB)).map((g) => {
			const address = `${origin}${gearPath(g.id)}`;
			return { id: g.id, name: g.name, room: g.room, url: address, ...qrSvg(address) };
		})
	};
};
