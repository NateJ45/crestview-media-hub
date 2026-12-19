// Who "Send the music" offers (docs/FEATURE-RULES.md "Music files"): the band on that service who
// have not said no, the choir for the service it sings at, and the worship leaders, all switched
// on; the rest of the worship team, switched off. Only people who could open the files are offered.
// Addresses stay here and in order-recipients.ts: the review gets names and two yes/nos.
import { can } from '#lib/capabilities.js';
import { CHOIR_SERVICE } from '#lib/band-jobs.js';
import { MUSIC_GROUPS, type MusicGroup, type MusicPerson } from '#lib/music-send.js';
import type { OrderTarget } from '#lib/order-targets.js';
import { accessByEmail } from './sign-in-access.js';
import { bandLeaders } from './band-mail.js';
import { bandOn, bandSeatStates, listBandMembers, listBandServices } from './band-rota.js';
import { listChoir } from './choir.js';
import { listPeople } from './db.js';
import { worshipGuests } from './event-guests.js';
import { getHubSettings } from './hub-settings.js';
import { recipientsFor } from './member-mail.js';
import { bandFor } from './order-alerts.js';
import { directory, type Who } from './order-recipients.js';

const low = (s: string) => s.trim().toLowerCase();

export async function musicRecipients(
	db: D1Database,
	t: OrderTarget,
	opts: { adminEmails?: string } = {}
): Promise<MusicPerson[]> {
	const [people, settings, choir] = await Promise.all([
		listPeople(db),
		getHubSettings(db),
		listChoir(db)
	]);
	const on = bandOn(settings);
	const [dir, bands, leaders, members, guests, grants] = await Promise.all([
		directory(db, people),
		on ? listBandServices(db, t.date, t.date) : Promise.resolve([]),
		bandLeaders({ db, people }, { ADMIN_EMAILS: opts.adminEmails }).catch(() => []),
		on ? listBandMembers(db) : Promise.resolve([]),
		worshipGuests(db, people),
		db
			.prepare(
				`SELECT subject FROM team_members WHERE team = 'worship' AND kind = 'rota' AND revoked_at IS NULL`
			)
			.all<{ subject: string }>()
			.then((r) => r.results ?? [])
	]);
	const all: { key: string; group: MusicGroup }[] = [];
	const band = bandFor(t, bands);
	if (band) {
		const states = await bandSeatStates(db, [band]);
		for (const s of band.seats)
			if (s.person && states[`${band.key}|${s.positionId}|${s.seat}`] !== 'cant')
				all.push({ key: s.person, group: 'band' });
	}
	if (t.service === CHOIR_SERVICE)
		for (const m of choir) all.push({ key: m.person, group: 'choir' });
	for (const l of leaders) all.push({ key: l.rota, group: 'leaders' });
	for (const key of [
		...members.map((m) => m.rota),
		...choir.map((m) => m.person),
		...guests.map((g) => g.key),
		...grants.map((g) => g.subject)
	])
		all.push({ key, group: 'team' });

	const seen = new Set<string>();
	const unique: { who: Who; group: MusicGroup }[] = [];
	for (const c of all) {
		const who = dir.find(c.key);
		if (!who || seen.has(low(who.key))) continue;
		seen.add(low(who.key));
		unique.push({ who, group: c.group });
	}
	const own = new Map(people.map((p) => [low(p.rota), low(p.email)]));
	const rows = await Promise.all(
		unique.map(async ({ who, group }) => {
			const to = await recipientsFor({ db, people }, who.key, 'instead').catch(() => []);
			const guardian = to.length > 0 && to.every((r) => !!r.child);
			if (group === 'team') {
				// Not on this service, so the files open for them only through the worship team.
				const email = own.get(low(who.key)) ?? who.address;
				const access = email && !guardian ? await accessByEmail(db, email, opts.adminEmails) : null;
				if (!access || !can(access.roles, 'music.read')) return null;
			}
			return {
				address: to.find((r) => !r.child)?.to,
				person: { key: who.key, name: who.name, group, reachable: to.length > 0, guardian }
			};
		})
	);
	const addresses = new Set<string>();
	const out: MusicPerson[] = [];
	for (const r of rows) {
		if (!r || (r.address && addresses.has(r.address))) continue;
		if (r.address) addresses.add(r.address);
		out.push(r.person);
	}
	return out.sort((a, b) => MUSIC_GROUPS.indexOf(a.group) - MUSIC_GROUPS.indexOf(b.group));
}
