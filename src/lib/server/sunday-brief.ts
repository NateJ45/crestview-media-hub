// The Creative Sunday brief (docs/CREATIVE-SPLIT-PLAN.md step 3): the next service day's times,
// who has Photo and Video (first names), the shoots on that day with their shot lists, spots,
// album link and upload date. Only what the hub already stores; nothing from the booth (no
// checklist, order, team boards or live state). Reads only.
import { servicesOn } from '#lib/slots.js';
import { serviceTime } from '#lib/team.js';
import { allShots, parseShotList } from '#lib/shot-list.js';
import { getMeta, servicesInRange, todayIso } from './db.js';
import { listShoots } from './shoots.js';
import { spotsForShoots } from './shot-spots.js';
import { currentTeamDay } from './team-sundays.js';

const first = (name: string) => name.trim().split(/\s+/)[0] ?? '';
/** '9:00' to 540, for ordering; anything unreadable goes last. */
const minutes = (t: string) => {
	const m = /(\d{1,2}):(\d{2})/.exec(t);
	return m ? Number(m[1]) * 60 + Number(m[2]) : 24 * 60;
};

export async function sundayBrief(
	db: D1Database,
	who: { rota: string; names: boolean },
	asked: string,
	today = todayIso(),
	now = new Date()
) {
	const day = await currentTeamDay(db, today, now);
	const from = /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked > day ? asked : day;
	const [meta, rows] = await Promise.all([getMeta(db), servicesInRange(db, from, '9999-12-31')]);
	const row = rows[0] ?? null;
	const date = row?.date.slice(0, 10) ?? null;
	const setup = meta?.setup ?? null;
	const times = row
		? servicesOn(row.slots)
				.flatMap((name) => {
					const time = serviceTime(setup, name, row.date, row.special);
					return time ? [{ name, time }] : [];
				})
				// Earliest first (the 9:00 before the 11:00), whichever service it is.
				.sort((x, y) => minutes(x.time) - minutes(y.time))
		: [];
	const crew = (['photo', 'video'] as const).map((job) => {
		const holder = row?.slots[job] ?? '';
		return {
			job,
			name: who.names && holder ? first(holder) : '',
			you: !!holder && holder === who.rota
		};
	});
	const onDay = date
		? (await listShoots(db)).filter((s) => s.date === date && s.status !== 'archived')
		: [];
	const spots = await spotsForShoots(
		db,
		onDay.map((s) => s.id)
	);
	return {
		date,
		note: row?.special ? row.note : '',
		times,
		crew,
		shoots: onDay.map((s) => ({
			id: s.id,
			title: s.title,
			start: s.start,
			place: s.place,
			shots: allShots(parseShotList(s.brief)).map((x) => x.text),
			spots: spots[s.id] ?? null,
			albumUrl: s.albumUrl,
			uploadBy: s.uploadBy
		}))
	};
}
