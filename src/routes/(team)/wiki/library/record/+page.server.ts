// Record of changes for a room (?room=) or one piece of gear (?gear=<id>). Faults carry who
// reported them only for faults.manage.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { can } from '#lib/capabilities.js';
import { listFaults } from '#lib/server/faults.js';
import { listGear } from '#lib/server/gear.js';
import { listLibrary, seesPrivate } from '#lib/server/library.js';
import { LIBRARY_ROOMS } from '#lib/library.js';
import { recordEntries } from '#lib/library-record.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'library.read', url);
	const [docs, gear, faults] = await Promise.all([
		listLibrary(env.DB, { priv: seesPrivate(locals.roles) }),
		listGear(env.DB),
		can(locals.roles, 'gear.read') ? listFaults(env.DB) : []
	]);
	const item = gear.find((g) => g.id === url.searchParams.get('gear')) ?? null;
	const rooms = [...new Set([...LIBRARY_ROOMS, ...gear.map((g) => g.room).filter(Boolean)])];
	const room = item ? '' : (rooms.find((r) => r === url.searchParams.get('room')) ?? rooms[0]);

	const about = new Set(item ? [item.id] : gear.filter((g) => g.room === room).map((g) => g.id));
	const picked = docs.filter(
		(d) => (!item && d.room === room) || d.gear.some((id) => about.has(id))
	);
	const names = can(locals.roles, 'faults.manage');
	const mine = faults
		.filter((f) => f.gearId && about.has(f.gearId))
		.map((f) => ({
			id: f.id,
			gearId: f.gearId,
			gearName: f.gearName,
			what: f.what,
			happenedAt: f.happenedAt,
			state: f.state,
			...(names ? { person: f.person } : {})
		}));
	return {
		rooms,
		room,
		item: item ? { id: item.id, name: item.name } : null,
		gear: gear.map((g) => ({ id: g.id, name: g.name, room: g.room })),
		entries: recordEntries(picked, mine)
	};
};
