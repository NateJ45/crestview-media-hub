// Faith on the hub (docs/CHAT-NEXT-PLAN.md section 6): reads the public-domain texts from D1
// `documents` (kind `faith`, imported by scripts/faith-import.mjs), the opt-ins from `faith_prefs`
// and the NIV passages the pull keeps in `verse_cache`. Reads only: nothing here writes a text, and
// the only write is a person's own switch. Never throws on read: a missing text is a gap that the
// card leaves out, never an error. Nobody writes anything and no AI is involved.
import { sundayKey, sundayOnOrAfter, yearDay } from '#lib/church-year.js';
import { sundayRefs } from '#lib/faith/sunday-refs.js';
import { bibleIdOf } from '#lib/bible-ref.js';
import { NIV_CREDIT } from '#lib/daily-verse.js';
import {
	FAITH_KIND,
	FAITH_SLUGS,
	psalterChunkOf,
	readCatechism,
	readCollects,
	readCreeds,
	readDevotionalDays,
	readHeidelberg,
	readLectionary,
	readOffices,
	readPlanDays,
	readPrayers,
	readPsalms,
	type OfficeId,
	type OfficeText
} from '#lib/faith/texts.js';
import {
	ANNIVERSARY_BLESSING,
	catechismFor,
	churchHour,
	collectOfWeek,
	creedOfMonth,
	crewPrayerFor,
	heidelbergFor,
	officeAt,
	OFFICE_NAME,
	planDayKey
} from '#lib/faith/select.js';
import {
	NO_PREFS,
	type Cached,
	type FaithHome,
	type FaithPrefs,
	type PassageView
} from '#lib/faith/view.js';
import { prayNowView, type PrayNowView } from '#lib/faith/pray-now.js';
import { getPublished } from './documents.js';
import { docsForSunday } from './worship-docs.js';
import { sharedOrdersBetween } from './service-orders.js';

type Meta = Record<string, unknown>;

/** The meta of one imported text, or null when it is not there. Never throws. */
async function text(db: D1Database, slug: string): Promise<Meta | null> {
	try {
		return (await getPublished(db, FAITH_KIND, slug))?.meta ?? null;
	} catch {
		return null;
	}
}

/** True when the Daily Office texts are on file (the #devotions line links to it only then). */
export async function officeOnFile(db: D1Database): Promise<boolean> {
	return !!(await text(db, FAITH_SLUGS.office));
}

/**
 * "Pray now" for the classic home (the home base builds it from its own faith data): null unless
 * the person turned the Daily Office on, so most homes read one small row and nothing else.
 * Never throws.
 */
export async function loadPrayNow(
	db: D1Database,
	today: string,
	now: Date,
	person: string
): Promise<PrayNowView | null> {
	try {
		if (!(await faithPrefs(db, person)).office) return null;
		return prayNowView(await loadFaith(db, today, now, person), churchHour(now));
	} catch {
		return null;
	}
}

export async function faithPrefs(db: D1Database, person: string): Promise<FaithPrefs> {
	if (!person) return NO_PREFS;
	try {
		const r = await db
			.prepare(`SELECT mcheyne, heidelberg, office FROM faith_prefs WHERE person = ?`)
			.bind(person)
			.first<{ mcheyne: number; heidelberg: number; office: number }>();
		return r
			? { mcheyne: r.mcheyne === 1, heidelberg: r.heidelberg === 1, office: r.office === 1 }
			: NO_PREFS;
	} catch {
		return NO_PREFS;
	}
}

export const FAITH_PREF_KEYS = ['mcheyne', 'heidelberg', 'office'] as const;
export type FaithPrefKey = (typeof FAITH_PREF_KEYS)[number];

/** Turn one opt-in on or off for a person (their own row only; the column name is from the list). */
export async function setFaithPref(
	db: D1Database,
	person: string,
	key: FaithPrefKey,
	on: boolean,
	now = new Date()
): Promise<void> {
	if (!person || !FAITH_PREF_KEYS.includes(key)) return;
	await db
		.prepare(
			`INSERT INTO faith_prefs (person, ${key}, updated_at) VALUES (?1, ?2, ?3)
			 ON CONFLICT(person) DO UPDATE SET ${key} = ?2, updated_at = ?3`
		)
		.bind(person, on ? 1 : 0, now.toISOString())
		.run();
}

/** Cached NIV words for these references (a row younger than 30 days), by reference. */
export async function cachedPassages(
	db: D1Database,
	refs: readonly string[],
	now = new Date()
): Promise<Record<string, Cached>> {
	const list = [...new Set(refs)].filter(Boolean);
	if (!list.length) return {};
	try {
		const cut = new Date(now.getTime() - 30 * 86_400_000).toISOString();
		const { results } = await db
			.prepare(
				`SELECT ref, text, copyright, fums_token FROM verse_cache
				 WHERE fetched_at >= ? AND ref IN (${list.map(() => '?').join(',')})`
			)
			.bind(cut, ...list)
			.all<{ ref: string; text: string; copyright: string; fums_token: string }>();
		return Object.fromEntries(
			results.map((r) => [
				r.ref,
				{ text: r.text, credit: r.copyright || NIV_CREDIT, fums: r.fums_token }
			])
		);
	} catch {
		return {};
	}
}

const passageViews = (refs: readonly string[], got: Record<string, Cached>): PassageView[] =>
	refs.map((ref) => ({ ref, cached: got[ref] ?? null }));

/**
 * The readings the week's order of worship names (the planner's email, already imported): the
 * references only, read from the parsed order the page already trusts. Never throws; no order,
 * or an order with no reference, gives none and the card says nothing about it.
 */
export async function sundayReadingRefs(db: D1Database, today: string): Promise<string[]> {
	try {
		const sunday = sundayOnOrAfter(today);
		// An order a leader shared in the hub comes first (the same precedence as loadOrder).
		for (const o of await sharedOrdersBetween(db, sunday, sunday)) {
			const refs = sundayRefs({
				header: [],
				items: o.items
					.filter((i) => !i.archived)
					.map((i) => ({
						heading: i.section,
						title: i.title,
						who: '',
						hymn: null,
						notes: i.notes.worship ? [i.notes.worship] : [],
						kind: i.kind
					}))
			});
			if (refs.length) return refs;
		}
		const docs = await docsForSunday(db, sunday);
		for (const d of docs) {
			// A special service's own file is not the Sunday's (worship-docs.ts `target`).
			if (d.target || d.kind !== 'order' || d.parsed?.type !== 'order') continue;
			const refs = sundayRefs(d.parsed);
			if (refs.length) return refs;
		}
	} catch {
		/* a missing table or document is a gap, not an error */
	}
	return [];
}

/** The day's faith for home. The opt-in sets are read only for someone who opted in. */
export async function loadFaith(
	db: D1Database,
	today: string,
	now: Date,
	person: string
): Promise<FaithHome> {
	const month = Number(today.slice(5, 7));
	const day = today.slice(8, 10);
	const prefs = await faithPrefs(db, person);
	const sundayR = await sundayReadingRefs(db, today);
	const [morning, evening, catechism, heidelberg, creeds, collects, henry, plan, office] =
		await Promise.all([
			text(db, FAITH_SLUGS.spurgeonMorning(month)),
			text(db, FAITH_SLUGS.spurgeonEvening(month)),
			text(db, FAITH_SLUGS.catechism),
			prefs.heidelberg ? text(db, FAITH_SLUGS.heidelberg) : null,
			text(db, FAITH_SLUGS.creeds),
			text(db, FAITH_SLUGS.collects),
			text(db, FAITH_SLUGS.henry),
			prefs.mcheyne ? text(db, FAITH_SLUGS.mcheyne) : null,
			text(db, FAITH_SLUGS.office)
		]);
	const y = yearDay(today);
	const q = catechism ? catechismFor(today, readCatechism(catechism)) : null;
	const planRefs = plan ? (readPlanDays(plan)[planDayKey(today)] ?? []) : [];
	const got = await cachedPassages(db, [...(q?.proofs ?? []), ...planRefs, ...sundayR], now);
	const offices = office ? readOffices(office) : {};
	const officeId = officeAt(churchHour(now));
	const collect = collects ? collectOfWeek(today, readCollects(collects)) : null;
	const h = heidelberg ? heidelbergFor(today, readHeidelberg(heidelberg)) : null;
	const spurgeonM = morning ? readDevotionalDays(morning)[day] : undefined;
	const spurgeonE = evening ? readDevotionalDays(evening)[day] : undefined;
	return {
		today,
		year: { label: y.label, season: y.season, feast: y.feast, key: y.key },
		prefs,
		devotional: {
			morning: spurgeonM ?? null,
			evening: spurgeonE ?? null
		},
		sunday: sundayR.length
			? { date: sundayOnOrAfter(today), passages: passageViews(sundayR, got) }
			: null,
		plan: plan && planRefs.length ? passageViews(planRefs, got) : null,
		catechism: q ? { n: q.n, q: q.q, a: q.a, proofs: passageViews(q.proofs, got) } : null,
		heidelberg: h,
		creed: creeds ? creedOfMonth(today, readCreeds(creeds)) : null,
		prayer: crewPrayerFor(today, henry ? readPrayers(henry) : [], collect),
		office: offices[officeId] ? { id: officeId, name: OFFICE_NAME[officeId] } : null,
		hour: officeId,
		reformation: today.slice(5) === '10-31'
	};
}

export interface OfficeReading {
	id: OfficeId;
	name: string;
	office: OfficeText;
	/** The day's psalms from the BCP Psalter (public domain), by number. */
	psalms: { n: number; title: string; text: string }[];
	/** The day's lessons in the NIV (cached), or the reference alone. */
	lessons: PassageView[];
	collect: { title: string; text: string } | null;
	key: string;
	label: string;
	/** The church season (`Season`), for the reader's quiet seasonal colour. */
	season: string;
}

/** The full reading for one office on one day (the reader page). null when the office is not imported. */
export async function loadOffice(
	db: D1Database,
	today: string,
	id: OfficeId,
	now: Date
): Promise<OfficeReading | null> {
	const [officeMeta, lectMeta, collectsMeta] = await Promise.all([
		text(db, FAITH_SLUGS.office),
		text(db, FAITH_SLUGS.lectionary),
		text(db, FAITH_SLUGS.collects)
	]);
	const office = officeMeta ? readOffices(officeMeta)[id] : undefined;
	if (!office) return null;
	const sit = id === 'evening' ? 'evening' : id === 'morning' ? 'morning' : null;
	const lect = lectMeta && sit ? readLectionary(lectMeta)[today.slice(5)]?.[sit] : undefined;
	const wanted = lect?.psalms ?? [];
	const chunks = [...new Set(wanted.map(psalterChunkOf))];
	const books = await Promise.all(chunks.map((c) => text(db, FAITH_SLUGS.psalter(c))));
	const all = Object.assign({}, ...books.map((m) => (m ? readPsalms(m) : {})));
	const psalms = wanted.flatMap((n) =>
		all[String(n)] ? [{ n, title: all[String(n)].title, text: all[String(n)].text }] : []
	);
	const got = await cachedPassages(db, lect?.lessons ?? [], now);
	const y = yearDay(today);
	return {
		id,
		name: OFFICE_NAME[id],
		office,
		psalms,
		lessons: passageViews(lect?.lessons ?? [], got),
		collect: collectsMeta ? collectOfWeek(today, readCollects(collectsMeta)) : null,
		key: sundayKey(today),
		label: y.label,
		season: y.season
	};
}

/**
 * The references the pull should keep cached for a date: the week's catechism proofs, the Daily
 * Office lessons and M'Cheyne's chapters (only while someone opted into each), and the two
 * anniversary blessings. Today's come before tomorrow's; the pull caps how many it fetches.
 */
export async function faithRefsFor(db: D1Database, dates: readonly string[]): Promise<string[]> {
	const refs: string[] = Object.values(ANNIVERSARY_BLESSING);
	const any = async (col: FaithPrefKey) => {
		try {
			return !!(await db
				.prepare(`SELECT 1 AS ok FROM faith_prefs WHERE ${col} = 1 LIMIT 1`)
				.first());
		} catch {
			return false;
		}
	};
	// The Daily Office is on home for everyone (2026-12-06), so its lessons are always kept.
	const wantPlan = await any('mcheyne');
	const wantOffice = true;
	const [cat, plan, lect] = await Promise.all([
		text(db, FAITH_SLUGS.catechism),
		wantPlan ? text(db, FAITH_SLUGS.mcheyne) : null,
		wantOffice ? text(db, FAITH_SLUGS.lectionary) : null
	]);
	if (dates[0]) refs.push(...(await sundayReadingRefs(db, dates[0])));
	for (const d of dates) {
		const q = cat ? catechismFor(d, readCatechism(cat)) : null;
		if (plan) refs.push(...(readPlanDays(plan)[planDayKey(d)] ?? []));
		if (lect) {
			const day = readLectionary(lect)[d.slice(5)];
			refs.push(...(day?.morning?.lessons ?? []), ...(day?.evening?.lessons ?? []));
		}
		if (q) refs.push(...q.proofs);
	}
	return [...new Set(refs)].filter((r) => !!bibleIdOf(r));
}
