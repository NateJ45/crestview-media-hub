// The misses loop, the words list, picture reading and the Claude request, over placeholder
// content. Nothing here calls a network: the Claude test answers its own request.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { recordMiss } from '../search-misses';
import { ANSWER_MODEL, claudeAnswerer, claudeReader, CLAUDE_MODEL } from './ai/claude';
import { fakeProviders } from './ai/fake';
import { providersFor } from './ai/providers';
import { queueGuidePictures, runReads, settleRead, wikiFetcher } from './ai/ocr';
import { aiStates, setAi } from './ai/settings';
import { libraryNow, queueLibraryScans } from './library';
import { handleMiss, missList, recordSearch, repeatedMisses } from './loop';
import { refreshIndex } from './refresh';
import { runSearch } from './run';
import { addPage, AS, seedSearch, TODAY } from './seed.testutil';
import { archiveWordGroup, listWordGroups, saveWordGroup } from './words';

const all = (db: Awaited<ReturnType<typeof seedSearch>>, sql: string) => db.raw.prepare(sql).all();
const refs = async (db: D1Database, q: string) =>
	(await runSearch(db, AS.volunteer, q, { perGroup: 20 })).groups.flatMap((g) =>
		g.hits.map((h) => h.ref)
	);

describe('misses', () => {
	it('keeps words and counts only, groups ways of asking, and asks after three devices', async () => {
		const db = await seedSearch();
		await refreshIndex(db, { today: TODAY });
		for (const q of ['organ blower Casey', 'the organ blowers', 'blower organ'])
			await recordMiss(db, q, TODAY, `person-${q}`);
		await recordMiss(db, 'hearing loop', TODAY, 'person-a');
		expect(JSON.stringify(all(db, 'SELECT * FROM search_misses'))).not.toMatch(/casey/i);

		const [first, second] = await missList(db, TODAY);
		expect(first).toMatchObject({ norm: 'blower organ', none: 3, devices: 3 });
		expect(second.devices).toBe(1);
		expect((await repeatedMisses(db, TODAY)).map((m) => m.norm)).toEqual(['blower organ']);

		await handleMiss(db, { norm: first.words, how: 'ignore', by: 'Sam' });
		expect((await missList(db, TODAY)).map((m) => m.norm)).toEqual(['hear loop']);
	});

	it('lists a search nobody opens, and never records which person or Sunday was opened', async () => {
		const db = await seedSearch();
		await refreshIndex(db, { today: TODAY });
		for (let i = 0; i < 3; i++) await recordSearch(db, { q: 'bulletin deadline' }, TODAY);
		expect((await missList(db, TODAY))[0]).toMatchObject({ unopened: 3, none: 0 });

		const person = all(db, `SELECT uid FROM search_units WHERE kind = 'person' LIMIT 1`)[0] as {
			uid: string;
		};
		await recordSearch(db, { q: 'balcony', opened: person.uid }, TODAY);
		await recordSearch(db, { q: 'balcony', opened: 'gear:cam001' }, TODAY);
		expect(all(db, 'SELECT target FROM search_opens ORDER BY target')).toEqual([
			{ target: '' },
			{ target: 'gear:cam001' }
		]);
	});

	it('shows a pinned guide first for those words', async () => {
		const db = await seedSearch();
		await handleMiss(db, {
			norm: 'organ blower',
			how: 'pin',
			ref: 'guide:camera/presets',
			by: 'S'
		});
		expect((await refs(db, 'organ blower'))[0]).toBe('guide:camera/presets');
	});
});

describe('words that mean the same', () => {
	it('works as soon as it is saved, and stops when archived', async () => {
		const db = await seedSearch();
		expect(await refs(db, 'squawkbox')).toEqual([]);
		const bad = await saveWordGroup(db, { words: 'alone', room: '', job: '' }, 'Sam');
		expect(bad.ok).toBe(false);
		await saveWordGroup(db, { words: 'squawkbox, amplifier', room: '', job: '' }, 'Sam');
		expect(await refs(db, 'squawkbox')).toContain('gear:amp001');
		const group = (await listWordGroups(db)).find((g) => g.words.startsWith('squawkbox'))!;
		await archiveWordGroup(db, group.id, 'Sam');
		expect(await refs(db, 'squawkbox')).toEqual([]);
	});

	it('keeps a scoped word to its job', async () => {
		const db = await seedSearch();
		await saveWordGroup(db, { words: 'gubbins, camera', room: '', job: 'sound' }, 'Sam');
		expect(await refs(db, 'gubbins')).not.toContain('gear:cam001');
	});
});

describe('picture text', () => {
	it('is marked until confirmed, and goes when its guide goes', async () => {
		const db = await seedSearch();
		await addPage(db, { slug: 'sound/rack', title: 'Rack labels', body: '![x](/wiki/asset/abc1)' });
		db.raw.exec(
			`INSERT INTO wiki_assets (id, mime, bytes, size, created_by, created_at)
			 VALUES ('abc1', 'image/png', x'00', 1, 'Sam', '2026-11-01')`
		);
		await queueGuidePictures(db);
		const reader = { model: 'x', read: async () => 'Quokka channel strip' };
		expect(await runReads(db, reader, wikiFetcher(db))).toEqual({ read: 1, failed: 0 });
		const hit = async () => (await runSearch(db, AS.volunteer, 'quokka')).groups[0]?.hits[0];
		expect((await hit())?.note).toBe('Read automatically, may contain mistakes');
		await settleRead(db, { id: 'wiki:abc1', text: 'Quokka channel strip', keep: true }, 'Sam');
		expect((await hit())?.note).toBe('');
		db.raw.exec(`UPDATE wiki_pages SET archived_at = '2026-11-21' WHERE slug = 'sound/rack'`);
		expect(await hit()).toBeUndefined();
	});

	it('takes a document’s words with it when the document is restricted or archived', async () => {
		const db = await seedSearch();
		db.raw.exec('DROP TABLE IF EXISTS library_items');
		db.raw.exec(`CREATE TABLE library_items (id TEXT PRIMARY KEY, title TEXT, kind TEXT,
			room TEXT DEFAULT '', jobs TEXT DEFAULT '[]', dated TEXT DEFAULT '', summary TEXT DEFAULT '',
			body TEXT DEFAULT '', model TEXT DEFAULT '', status TEXT DEFAULT 'current',
			visibility TEXT DEFAULT 'team', file_key TEXT DEFAULT '', file_name TEXT DEFAULT '',
			file_type TEXT DEFAULT '', updated_at TEXT, archived_at TEXT)`);
		db.raw.exec(`INSERT INTO library_items (id, title, kind, file_key, file_type, updated_at)
			VALUES ('doc1', 'Scan', 'manual', 'library/doc1/x', 'application/pdf', '1')`);
		expect(await queueLibraryScans(db)).toBe(1);
		db.raw.exec(`UPDATE search_reads SET state = 'read', text = 'Wombat wiring'`);
		const cap = async () => {
			await refreshIndex(db, { today: TODAY });
			return all(db, `SELECT cap FROM search_units WHERE uid = 'read:library:doc1'`);
		};
		expect(await cap()).toEqual([{ cap: 'library.read' }]);
		db.raw.exec(`UPDATE library_items SET visibility = 'leaders', updated_at = '2'`);
		expect(await cap()).toEqual([{ cap: 'library.manage' }]);
		db.raw.exec(`UPDATE library_items SET archived_at = '3', updated_at = '3'`);
		expect(await cap()).toEqual([]);
		expect((await libraryNow(db)).size).toBe(0);
		await queueLibraryScans(db);
		expect(all(db, 'SELECT state, text FROM search_reads')).toEqual([
			{ state: 'dropped', text: '' }
		]);
	});
});

describe('the AI switches', () => {
	it('are off with no binding, no key and no switch', async () => {
		const db = await seedSearch();
		const none = await providersFor({});
		expect(none).toEqual({ embed: null, read: null, answer: null });
		// The fake is for local development only.
		expect((await providersFor({ SEARCH_AI_FAKE: 'on' })).answer).toBeNull();
		await setAi(db, 'ask', true, 'Sam');
		const states = await aiStates(db, none);
		expect(states.find((s) => s.feature === 'ask')).toMatchObject({ wanted: true, on: false });
		// Web search for answers is on unless switched off, and only while Ask is on.
		expect((await aiStates(db, fakeProviders())).filter((s) => s.on).map((s) => s.feature)).toEqual(
			['ask', 'web']
		);
		await setAi(db, 'web', false, 'Sam');
		expect((await aiStates(db, fakeProviders())).filter((s) => s.on).map((s) => s.feature)).toEqual(
			['ask']
		);
	});
});

describe('the Claude requests (answered here, never sent)', () => {
	afterEach(() => vi.unstubAllGlobals());

	function stub(text: string | unknown[], stop = 'end_turn') {
		const sent: Record<string, unknown>[] = [];
		vi.stubGlobal('fetch', async (_url: unknown, init: { body: string }) => {
			sent.push(JSON.parse(init.body));
			return new Response(
				JSON.stringify({
					id: 'msg_test',
					type: 'message',
					role: 'assistant',
					model: CLAUDE_MODEL,
					content: typeof text === 'string' ? [{ type: 'text', text }] : text,
					stop_reason: stop,
					usage: { input_tokens: 1, output_tokens: 1 }
				}),
				{ headers: { 'content-type': 'application/json' } }
			);
		});
		return sent;
	}

	const mics = [{ n: 1, title: 'Mics', text: 'Fresh batteries each service.' }];

	it('asks Sonnet with the rules, the passages and the web tool, and reads the lines back', async () => {
		const page = {
			type: 'web_search_result_location',
			url: 'https://example.com/compressors',
			title: 'Compressors explained',
			cited_text: 'Attack is how fast it reacts.',
			encrypted_index: 'x'
		};
		const sent = stub([
			{
				type: 'server_tool_use',
				id: 's1',
				name: 'web_search',
				input: { query: 'compressor attack' }
			},
			{ type: 'web_search_tool_result', tool_use_id: 's1', content: [] },
			{ type: 'text', text: 'Change them each week. [1]\n' },
			{ type: 'text', text: '- **Attack**: how fast it reacts. [web]\n', citations: [page] },
			{ type: 'text', text: 'Follow-up: What is release?' }
		]);
		const out = await claudeAnswerer('test-key').answer('batteries?', mics, [], { web: true });
		expect(out.found).toBe(true);
		expect(out.sentences).toEqual([
			{ text: 'Change them each week.', sources: [1] },
			{
				text: '**Attack**: how fast it reacts.',
				sources: [],
				kind: 'li',
				web: [
					{
						url: 'https://example.com/compressors',
						title: 'Compressors explained',
						site: 'example.com'
					}
				]
			}
		]);
		expect(out.follow).toEqual(['What is release?']);
		expect(sent[0]).toMatchObject({
			model: 'claude-sonnet-5-5',
			output_config: { effort: 'low' },
			tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 3 }]
		});
		expect(ANSWER_MODEL).toBe('claude-sonnet-5-5');
		// Sonnet 5.5 takes no sampling knobs and no switched-off thinking.
		for (const key of ['temperature', 'top_p', 'thinking']) expect(sent[0]).not.toHaveProperty(key);
		const rules = String(sent[0].system);
		expect(rules).toContain('ONLY allowed source for anything about this church');
		expect(rules).toContain('[general]');
		expect(JSON.stringify(sent[0].messages)).toContain('[1] Mics');
		// Only the question and the passages go: nothing else.
		expect(JSON.stringify(sent[0].messages)).toContain('Question: batteries?');
	});

	it('sends no web tool when web search is off', async () => {
		const sent = stub('Change them. [1]');
		const out = await claudeAnswerer('test-key').answer('batteries?', mics, [], { web: false });
		expect(out.sentences).toEqual([{ text: 'Change them.', sources: [1] }]);
		expect(sent[0]).not.toHaveProperty('tools');
		expect(String(sent[0].system)).toContain('web search tool is not available');
		// Left out, it is off too.
		const none = stub('Change them. [1]');
		await claudeAnswerer('test-key').answer('batteries?', mics);
		expect(none[0]).not.toHaveProperty('tools');
	});

	it('shows a line that says web but has no page behind it as general knowledge', async () => {
		stub('- **Ratio**: how much it squeezes. [web]');
		const out = await claudeAnswerer('test-key').answer('what is ratio', [], [], { web: true });
		expect(out.sentences).toEqual([
			{ text: '**Ratio**: how much it squeezes.', sources: [], kind: 'li', general: true }
		]);
	});

	it('never keeps a web citation that is not an http or https page', async () => {
		stub([
			{
				type: 'text',
				text: 'It squeezes loud parts. [web]\n',
				citations: [
					{
						type: 'web_search_result_location',
						url: 'javascript:alert(1)',
						title: 'x',
						cited_text: '',
						encrypted_index: ''
					}
				]
			}
		]);
		const out = await claudeAnswerer('test-key').answer('ratio', [], [], { web: true });
		expect(out.sentences).toEqual([
			{ text: 'It squeezes loud parts.', sources: [], general: true }
		]);
	});

	it('treats a refusal as not found, and sends a picture as an image', async () => {
		stub('', 'refusal');
		const out = await claudeAnswerer('test-key').answer('x', [{ n: 1, title: 't', text: 'y' }]);
		expect(out.found).toBe(false);
		const sent = stub('Label words');
		expect(await claudeReader('test-key').read(new Uint8Array([1, 2]), 'image/png')).toBe(
			'Label words'
		);
		expect(JSON.stringify(sent[0].messages)).toContain('"media_type":"image/png"');
	});
});
