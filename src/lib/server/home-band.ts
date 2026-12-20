// The person's band seats for a home page (`/my` and `/worship-team`), one reader so the two homes
// never carry their own copy: seats in the next eight weeks with the position's name, the
// service's rehearsal, and dark while the band rota is off or the person may not read it.
import { addDays } from '#lib/server/db.js';
import { bandOn, listPositions } from '#lib/server/band-rota.js';
import { getHubSettings } from '#lib/server/hub-settings.js';
import { mySundays } from '#lib/server/band-member.js';
import { can, type AnyRole } from '#lib/capabilities.js';

export interface BandSeat {
	date: string;
	serviceKey: string;
	name: string;
	position: string;
	confirmed: boolean;
	declined: boolean;
	rehearsal: string;
}

export async function homeBandSeats(
	db: D1Database,
	who: string,
	roles: readonly AnyRole[],
	today: string
): Promise<BandSeat[]> {
	if (!who || !can(roles, 'band.read')) return [];
	if (!bandOn(await getHubSettings(db))) return [];
	const seats = await mySundays(db, who, today, addDays(today, 55));
	if (!seats.length) return [];
	const names = new Map((await listPositions(db)).map((p) => [p.id, p.name]));
	return seats.map((b) => ({
		date: b.date,
		serviceKey: b.serviceKey,
		name: b.name,
		position: names.get(b.positionId) ?? b.positionId,
		confirmed: b.confirmed,
		declined: b.declined,
		rehearsal: b.rehearsalAt
	}));
}
