// Who can find what: coordinator, volunteer, worship only, church staff, signed out, for every
// kind, in results, counts, snippets, the answer card, direct answers and what the AI step is
// given. Placeholder content only.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setCatalog } from '#lib/catalog.js';
import { readCatalog } from '../catalog';
import { memoryD1 } from '../d1-sqlite.testutil';
import { addDoc, addPage, AS, seedSearch, TODAY } from './seed.testutil';
import { runSearch } from './run';
import { scopeFor } from './viewer';
import { facets } from './query';
import { retrieve, askHub } from './ai/ask';
import { nearest, embedChanged, embedPending, dropKeptVectors } from './ai/meaning';
import { fakeProviders, fakeVector } from './ai/fake';
import type { Passage } from './ai/provider';
import { refreshIndex, reindexAll } from './refresh';
import { INDEXERS } from './indexers';

let db: ReturnType<typeof memoryD1>;
afterAll(() => setCatalog(null));
beforeAll(async () => {
	db = await seedSearch();
	// As every live request does: the service times, so lists read in time order.
	setCatalog(await readCatalog(db));
	await refreshIndex(db, { today: TODAY });
});

const ask = (who: keyof typeof AS, q: string) => runSearch(db, AS[who], q, { perGroup: 20 });
const text = (v: unknown) => JSON.stringify(v);
const refs = async (who: keyof typeof AS, q: string) =>
	(await ask(who, q)).groups.flatMap((g) => g.hits.map((h) => h.ref));

interface Row {
	uid: string;
	kind: string;
	title: string;
	body: string;
	keywords: string;
	cap: string;
	owner: string;
}
const rows = () => db.raw.prepare(`SELECT * FROM search_units`).all() as unknown as Row[];

describe('what is in the index', () => {
	it('builds every source without failing', async () => {
		const r = await reindexAll(db, TODAY);
		expect(r.failed).toEqual([]);
		expect(r.rebuilt).toEqual(INDEXERS.map((i) => i.source));
		const kinds = new Set(rows().map((x) => x.kind));
		for (const k of [
			'help',
			'fix',
			'guide',
			'lesson',
			'checklist',
			'gear',
			'fault',
			'person',
			'news',
			'meeting',
			'shoot',
			'event',
			'course',
			'path',
			'sunday',
			'screen',
			'video',
			'term',
			'page'
		])
			expect(kinds, k).toContain(k);
	});

	it('holds no email, phone number, private note or reporter', () => {
		const all = text(rows());
		expect(all).not.toMatch(/@example\.|[\w.]+@[\w.]+\.[a-z]{2,}/i);
		expect(all).not.toContain('555-0142');
		expect(all).not.toContain('PRIVATE-NOTE');
		// The fault's words are there for coordinators, never who reported it.
		expect(text(rows().filter((r) => r.kind === 'fault'))).not.toContain('Casey');
	});

	it('reindexes to the same rows, and writes nothing when nothing changed', async () => {
		await reindexAll(db, TODAY);
		const dump = () =>
			text(
				db.raw
					.prepare(`SELECT uid, source, hash, cap, aud, owner FROM search_units ORDER BY uid`)
					.all()
			);
		const before = dump();
		await reindexAll(db, TODAY);
		expect(dump()).toBe(before);
		expect((await refreshIndex(db, { today: TODAY })).rebuilt).toEqual([]);
		const changes = () => (db.raw.prepare(`SELECT total_changes() AS n`).get() as { n: number }).n;
		const n = changes();
		await refreshIndex(db, { today: TODAY });
		expect(changes()).toBe(n);
		const fts = db.raw
			.prepare(`SELECT COUNT(*) AS n FROM search_fts WHERE search_fts MATCH 'batteries'`)
			.get() as { n: number };
		expect(fts.n).toBeGreaterThan(0);
		db.raw.exec(`INSERT INTO search_fts (search_fts, rank) VALUES ('integrity-check', 1)`);
	});
});

describe('keeping in step', () => {
	it('shows an edit on the very next search, and drops an archived guide', async () => {
		await addPage(db, { slug: 'sound/zebra', title: 'Zebra stand', body: 'About the zebra.' });
		expect(await refs('volunteer', 'zebra')).toContain('guide:sound/zebra');
		db.raw.exec(`UPDATE wiki_pages SET archived_at = '2026-11-21' WHERE slug = 'sound/zebra'`);
		expect(await refs('volunteer', 'zebra')).toEqual([]);
	});

	it('loses the rows of a source that cannot be rebuilt (fails closed)', async () => {
		const fresh = await seedSearch();
		await refreshIndex(fresh, { today: TODAY });
		const broken = [
			{
				...INDEXERS.find((i) => i.source === 'news')!,
				topics: ['x'],
				build: async () => {
					throw new Error('boom');
				}
			}
		];
		const r = await refreshIndex(fresh, { today: TODAY, force: true, indexers: broken });
		expect(r.failed).toEqual(['news']);
		const n = fresh.raw
			.prepare(`SELECT COUNT(*) AS n FROM search_units WHERE source = 'news'`)
			.get() as { n: number };
		expect(n.n).toBe(0);
	});
});

describe('volunteers', () => {
	it('never get the Roster pages, faults, other people’s Sundays or leader screens', async () => {
		expect(await refs('volunteer', 'flickers')).toEqual([]);
		expect(await refs('coordinator', 'flickers')).toEqual(['fault:f1']);
		for (const q of ['SECRET-FAULT', 'enquiries', 'draft rota', 'Morgan', 'Casey', 'rota sound']) {
			const r = await ask('volunteer', q);
			const hits = r.groups.flatMap((g) => g.hits);
			expect(
				hits.filter((h) => h.href.startsWith('/admin')),
				q
			).toEqual([]);
			expect(
				hits.filter((h) => h.kind === 'fault'),
				q
			).toEqual([]);
			expect(text([r.groups, r.answer, r.structured]), q).not.toContain('flickers');
			expect(r.corrected, q).toBeNull();
		}
		// Sundays found by a volunteer are their own.
		const sundays = (await ask('volunteer', 'dec 6')).groups
			.flatMap((g) => g.hits)
			.filter((h) => h.kind === 'sunday');
		for (const h of sundays) expect(h.snippet.text).toMatch(/^You:/);
	});

	it('counts only what they may see', async () => {
		const v = await ask('volunteer', 'balcony');
		const c = await ask('coordinator', 'balcony');
		expect(v.groups.some((g) => g.kind === 'fault')).toBe(false);
		expect(c.groups.find((g) => g.kind === 'fault')?.count).toBe(1);
		expect(c.total).toBeGreaterThan(v.total);
		const scope = await scopeFor(db, AS.volunteer);
		expect((await facets(db, scope, 'balcony')).kind.map((k) => k.value)).not.toContain('fault');
	});

	it('do not get a spelling corrected to a word they cannot read', async () => {
		const r = await ask('volunteer', 'flickerz');
		expect(r.corrected ?? '').not.toContain('flickers');
		expect(r.total).toBe(0);
		expect((await ask('coordinator', 'flickerz')).total).toBeGreaterThan(0);
	});

	it('see news for their audience only', async () => {
		// Jordan does Stream on some rows, so that item is theirs; a worship guest has no jobs.
		expect(await refs('volunteer', 'carol rehearsal')).toContain('news:carol-rehearsal');
		expect(await refs('worship', 'stream title format')).not.toContain('news:stream-title');
	});
});

describe('worship only', () => {
	it('finds guides and worship things, never gear, help cards, Sundays or the AV team', async () => {
		for (const q of ['amplifier', 'no sound', 'Jordan', 'dec 6', 'christmas market', 'booth']) {
			const hits = (await ask('worship', q)).groups.flatMap((g) => g.hits);
			for (const h of hits) {
				expect([
					'gear',
					'gear-map',
					'help',
					'sunday',
					'shoot',
					'fault',
					'lesson',
					'course',
					'path'
				]).not.toContain(h.kind);
				// For you, the directory and chat are open to the worship team; nothing else under /my or /admin is.
				expect(h.href).not.toMatch(/^\/(admin|my(?!\/(for-you|team|chat)))/);
			}
		}
		expect(await refs('worship', 'choir microphones')).toContain('guide:sound/desk-basics');
	});
	it('never get the stream trainer (practice.play)', async () => {
		const hits = (await ask('worship', 'practise streaming obs')).groups.flatMap((g) => g.hits);
		expect(hits.map((h) => h.href)).not.toContain('/my/learn/stream');
	});
	it('never get the slides trainer (practice.play)', async () => {
		const hits = (await ask('worship', 'slides trainer propresenter')).groups.flatMap(
			(g) => g.hits
		);
		expect(hits.map((h) => h.href)).not.toContain('/my/learn/slides');
	});
});

describe('church staff and signed out', () => {
	it('staff get guides, not the team area', async () => {
		const hits = (await ask('staff', 'balcony camera')).groups.flatMap((g) => g.hits);
		expect(hits.filter((h) => ['gear', 'gear-map', 'fault', 'person'].includes(h.kind))).toEqual(
			[]
		);
	});

	it('the sound desk trainer is for the team only (its own capability)', async () => {
		const desk = 'screen:/my/learn/desk';
		for (const q of ['desk', 'sound desk', 'X32', 'mixer', 'soundboard', 'EQ', 'gain']) {
			expect(await refs('volunteer', q), q).toContain(desk);
			for (const who of ['worship', 'staff', 'nobody'] as const)
				expect(await refs(who, q), `${who} ${q}`).not.toContain(desk);
		}
	});

	it('glossary terms are for the team (their page is in the team area)', async () => {
		expect(await refs('volunteer', 'what is a DCA')).toContain('term:dca');
		for (const who of ['worship', 'staff', 'nobody'] as const)
			expect(await refs(who, 'what is a DCA'), who).not.toContain('term:dca');
	});

	it('nobody signed in gets nothing at all', async () => {
		for (const q of ['no sound', 'batteries', 'dec 6', 'who is on sound', 'my next sunday']) {
			const r = await ask('nobody', q);
			expect(r.groups, q).toEqual([]);
			expect(r.answer, q).toBeNull();
			expect(r.structured, q).toBeNull();
			expect(r.total, q).toBe(0);
		}
	});
});

describe('answer card', () => {
	it('is built from rows the person may see, with the next steps in order', async () => {
		const r = await ask('volunteer', 'no sound in the room');
		expect(r.symptom).toBe(true);
		expect(r.groups[0].kind).toBe('wrong');
		expect(r.answer?.hit.kind).toBe('help');
		expect(r.answer?.next.map((n) => n.heading)).toEqual(['Try 1', 'Try 2']);
		const w = await ask('worship', 'no sound in the room');
		expect(w.answer?.hit.kind).not.toBe('help');
	});
});

describe('direct answers', () => {
	const value = async (who: keyof typeof AS, q: string) => (await ask(who, q)).structured;

	it('answers "my next Sunday" with the person’s own jobs', async () => {
		const a = await value('volunteer', 'my next sunday');
		expect(a?.title).toBe('Your next Sunday is Sun, Nov 22');
		expect(a?.lines).toEqual([{ label: 'Sound', value: 'Contemporary' }]);
		expect(await value('staff', 'my next sunday')).toBeNull();
	});

	it('shows any day to a leader, only the coming Sunday to others, first names only', async () => {
		// The earlier service first: Contemporary from November 29, Traditional before it.
		const c = await value('coordinator', "who's on sound dec 6");
		expect(c?.lines.map((l) => l.value)).toEqual(['Lee', 'Morgan']);
		const v = await value('volunteer', "who's on sound dec 6");
		expect(v?.lines).toEqual([]);
		expect(v?.empty).toContain('coming Sunday');
		const soon = await value('volunteer', 'who is on sound this sunday');
		expect(soon?.lines.map((l) => l.value)).toEqual(['Pat', 'Jordan']);
		expect(text(soon)).not.toContain('Example');
		expect((await value('worship', "who's on sound dec 6"))?.lines).toEqual([]);
		expect(await value('nobody', "who's on sound dec 6")).toBeNull();
	});

	it('answers meetings, training and (leaders only) open faults', async () => {
		expect((await value('volunteer', 'when is the next meeting'))?.title).toBe(
			'December team meeting'
		);
		expect((await value('volunteer', 'what am I trained on'))?.lines.length).toBeGreaterThan(0);
		expect((await value('coordinator', 'open faults'))?.title).toBe('1 open fault');
		expect(await value('volunteer', 'open faults')).toBeNull();
	});
});

describe('what the AI step is given', () => {
	it('retrieves with the viewer’s capabilities before anything is generated', async () => {
		const v = await retrieve(db, await scopeFor(db, AS.volunteer), 'balcony camera flickers');
		expect(text(v.passages)).not.toContain('SECRET');
		const c = await retrieve(db, await scopeFor(db, AS.coordinator), 'balcony camera flickers');
		// Faults, people and Sundays are never sent to a model, for anyone.
		expect(text(c.passages)).not.toContain('SECRET');
		expect(await retrieve(db, await scopeFor(db, AS.nobody), 'batteries')).toMatchObject({
			passages: []
		});
	});

	it('only ever returns sentences with a source it was given', async () => {
		const scope = await scopeFor(db, AS.volunteer);
		const good = await askHub(db, scope, 'how do I change the batteries', fakeProviders().answer!);
		expect(good.found).toBe(true);
		// Every line has a source of some kind: a guide, a web page, the general-knowledge mark,
		// or it is a heading.
		expect(
			good.sentences.every((s) => s.sources.length || s.web?.length || s.general || s.kind === 'h')
		).toBe(true);
		expect(good.sentences.some((s) => s.sources.length)).toBe(true);
		expect(good.sources.every((s) => s.href.startsWith('/'))).toBe(true);

		const liar = {
			model: 'x',
			answer: async () => ({
				found: true,
				sentences: [
					{ text: 'Made up from nowhere.', sources: [] },
					{ text: 'Cites a passage that does not exist.', sources: [99] }
				]
			})
		};
		const bad = await askHub(db, scope, 'batteries', liar);
		expect(bad).toMatchObject({ found: false, message: 'I could not find that in the hub.' });
	});

	it('says so when nothing at all answers, and respects the daily limit', async () => {
		const scope = await scopeFor(db, AS.volunteer);
		let calls = 0;
		const spy = {
			model: 'x',
			answer: async (_q: string, p: Passage[]) => {
				calls++;
				return p.length
					? { found: true, sentences: [{ text: 'Yes.', sources: [p[0].n] }] }
					: { found: false, sentences: [] };
			}
		};
		// Nothing matches: the model is still asked (a web or general answer is possible), it is
		// given no passage, and when it has nothing either the person is told so.
		const none = await askHub(db, scope, 'quantum zeppelin recipes', spy, { perDay: 50 });
		expect(none).toMatchObject({ found: false, unanswered: true });
		expect(calls).toBe(1);
		await db.raw.prepare(`DELETE FROM search_ai_counts`).run();
		await askHub(db, scope, 'batteries', spy, { perDay: 1 });
		const over = await askHub(db, scope, 'batteries', spy, { perDay: 1 });
		expect(over.found).toBe(false);
		expect(over.message).toContain('used up');
		const counted = db.raw.prepare(`SELECT feature, n FROM search_ai_counts`).all();
		expect(counted.length).toBe(1);
	});

	it('says a help card comes first for a symptom', async () => {
		const r = await askHub(
			db,
			await scopeFor(db, AS.volunteer),
			'no sound in the room',
			fakeProviders().answer!,
			{ perDay: 50 }
		);
		expect(r.helpCard).toBe(true);
	});

	it('compares meaning only over rows the person may see, never people or faults', async () => {
		const embedder = fakeProviders().embed!;
		while (await embedPending(db, embedder, 500));
		const sent = db.raw
			.prepare(
				`SELECT DISTINCT u.kind AS kind FROM search_vectors v JOIN search_units u ON u.uid = v.uid`
			)
			.all()
			.map((r) => (r as { kind: string }).kind);
		expect(sent).not.toContain('person');
		expect(sent).not.toContain('sunday');
		expect(sent).not.toContain('fault');
		expect(fakeVector('a b').length).toBe(64);
		const near = await nearest(db, await scopeFor(db, AS.worship), embedder, 'amplifier rack', {
			min: 0.1,
			limit: 50
		});
		expect([...near.keys()].filter((k) => /^(gear|help):/.test(k))).toEqual([]);
	});
});

describe('speed', () => {
	it('answers a typical query well inside 150ms', async () => {
		for (let i = 0; i < 60; i++)
			await addPage(db, {
				slug: `sound/extra-${i}`,
				title: `Extra guide ${i}`,
				body: Array.from(
					{ length: 6 },
					(_, s) =>
						`## Part ${s}\n\nPlaceholder words about cables, levels, the desk and the screen number ${i}.`
				).join('\n\n')
			});
		await addDoc(db, 'announcement', 'bulk', 'Bulk', 'Words.', { audience: 'all' });
		await refreshIndex(db, { today: TODAY });
		const times: number[] = [];
		for (const q of ['desk cables', 'no sound', 'batterys', 'screen number 4', 'who is on sound'])
			times.push((await ask('volunteer', q)).ms);
		times.sort((a, b) => a - b);
		console.info(`search timings over ${rows().length} rows (ms):`, times.join(', '));
		expect(times[times.length - 1]).toBeLessThan(150);
	});
});

describe('events', () => {
	it('a team member finds their own team events, never another team', async () => {
		expect(await refs('creative', 'craft fair')).toContain('event:e1');
		expect(await refs('creative', 'band night')).not.toContain('event:e2');
	});

	it('an AV-only volunteer, church staff and the worship-only team find none', async () => {
		for (const who of ['volunteer', 'staff', 'worship', 'nobody'] as const) {
			expect(await refs(who, 'craft fair'), who).not.toContain('event:e1');
			expect(await refs(who, 'band night'), who).not.toContain('event:e2');
		}
	});

	it('leaders find events of every team', async () => {
		expect(await refs('coordinator', 'craft fair')).toContain('event:e1');
		expect(await refs('coordinator', 'band night')).toContain('event:e2');
	});

	it('never holds who is on an event', () => {
		const ev = rows().filter((r) => r.kind === 'event');
		expect(ev.length).toBe(2);
		expect(text(ev)).not.toContain('SECRET-HOLDER');
	});
});
it('compares the whole index only when a source was rebuilt since', async () => {
	const embedder = fakeProviders().embed!;
	while (await embedPending(db, embedder, 500));
	const compared: string[] = [];
	const prepare = db.prepare.bind(db);
	db.prepare = ((sql: string) => {
		if (/LEFT JOIN search_vectors/.test(sql)) compared.push(sql);
		return prepare(sql);
	}) as typeof db.prepare;
	try {
		await embedChanged(db, embedder);
		await embedChanged(db, embedder);
		expect(compared.length).toBe(1);
		await addPage(db, { slug: 'sound/new-desk', title: 'The new desk', body: 'About it.' });
		await refreshIndex(db, { today: TODAY });
		expect(await embedChanged(db, embedder)).toBeGreaterThan(0);
		expect(await embedChanged(db, embedder)).toBe(0);
		expect(compared.length).toBe(2);
		// Left over from a full batch: it keeps going until nothing is left.
		db.raw.exec('DELETE FROM search_vectors');
		db.raw.exec("UPDATE search_built SET built_at = 'x' WHERE source != 'vectors'");
		expect(await embedChanged(db, embedder, 2)).toBe(2);
		expect(await embedChanged(db, embedder, 2)).toBe(2);
	} finally {
		db.prepare = prepare;
	}
});
it('reads the vectors once, not once per search, and still checks who may see each row', async () => {
	const embedder = fakeProviders().embed!;
	while (await embedPending(db, embedder, 500));
	dropKeptVectors(db as unknown as D1Database);
	const reads: string[] = [];
	const prepare = db.prepare.bind(db);
	db.prepare = ((sql: string) => {
		if (/FROM search_vectors v/.test(sql)) reads.push(sql);
		return prepare(sql);
	}) as typeof db.prepare;
	try {
		const scope = await scopeFor(db, AS.worship);
		const first = await nearest(db, scope, embedder, 'amplifier rack', { min: 0.1, limit: 50 });
		const again = await nearest(db, scope, embedder, 'amplifier rack', { min: 0.1, limit: 50 });
		expect(reads.length).toBe(1);
		expect([...again.keys()]).toEqual([...first.keys()]);
		expect([...again.keys()].filter((k) => /^(gear|help):/.test(k))).toEqual([]);
	} finally {
		db.prepare = prepare;
	}
});
