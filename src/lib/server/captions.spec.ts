// Live captions with a fake model: the switch, one live run, the limits, what is kept and what
// is not, and the signed links. Placeholder audio only (generated silence and tones), never speech.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	archiveTranscript,
	base64,
	captionFeed,
	captionState,
	endRun,
	ingestChunk,
	listTranscripts,
	makeLink,
	resetLinks,
	setCaptions,
	setKeep,
	startRun,
	verifyLink
} from './captions';
import type { AiBinding } from './worship-ai';
import { CAPTION_LIMITS as L, CAPTION_MODEL, cleanCaption } from '#lib/captions.js';
import { downsample, encodeWav, pieceFor, rms } from '#lib/captions-audio.js';

let db: ReturnType<typeof memoryD1>;
const T0 = new Date('2026-12-06T15:00:00Z');
const at = (s: number) => new Date(T0.getTime() + s * 1000);
const wav = () => encodeWav(new Float32Array(1600).fill(0.1));

function fakeAi(says: string[] | 'fail' | 'hang') {
	const calls: unknown[] = [];
	let i = 0;
	const ai: AiBinding = {
		async run(model, inputs) {
			calls.push({ model, inputs });
			if (says === 'fail') throw new Error('nope');
			if (says === 'hang') return new Promise(() => {});
			return { text: says[Math.min(i++, says.length - 1)] };
		}
	};
	return { ai, calls, env: { AI: ai } };
}

beforeEach(() => {
	db = memoryD1();
});

describe('cleaning what the model said', () => {
	it('drops silence phantoms, sound notes, repeats and loops', () => {
		expect(cleanCaption(' Thank you. ')).toBe('');
		expect(cleanCaption('[Music]')).toBe('');
		expect(cleanCaption('Welcome in, friends. (applause)')).toBe('Welcome in, friends.');
		expect(cleanCaption('Welcome in, friends.', 'welcome in friends')).toBe('');
		expect(cleanCaption('ah ah ah ah ah ah ah ah ah')).toBe('');
		expect(cleanCaption(42)).toBe('');
		expect(cleanCaption('x'.repeat(L.lineChars + 50)).length).toBe(L.lineChars + 1);
	});
});

describe('the booth audio helpers', () => {
	it('makes a valid 16-bit mono WAV and skips silence', () => {
		const w = encodeWav(new Float32Array(100), 16000);
		expect(new TextDecoder().decode(w.slice(0, 4))).toBe('RIFF');
		expect(w.length).toBe(44 + 200);
		expect(pieceFor(new Float32Array(48000), 48000)).toBeNull();
		const tone = new Float32Array(48000).map((_, i) => Math.sin(i / 10) * 0.3);
		expect(pieceFor(tone, 48000)).not.toBeNull();
		expect(downsample(tone, 48000).length).toBe(16000);
		expect(rms(new Float32Array(0))).toBe(0);
	});
});

describe('the switch and the run', () => {
	it('is off until an admin switches it on, and refuses a start while off', async () => {
		const f = fakeAi(['hello there']);
		expect((await captionState(db, f.env)).on).toBe(false);
		expect(await startRun(db, f.env, 'Pat', 'Sunday')).toEqual({ ok: false, reason: 'off' });
		expect(await ingestChunk(db, f.env, 'x', wav(), T0)).toEqual({ ok: false, reason: 'off' });
		expect((await captionFeed(db, f.env, 0)).live).toBe(false);
		expect(f.calls).toHaveLength(0);
	});

	it('needs the binding as well as the switch', async () => {
		await setCaptions(db, 'Admin', true);
		const s = await captionState(db, {});
		expect(s.wanted).toBe(true);
		expect(s.on).toBe(false);
		expect(await startRun(db, {}, 'Pat', '')).toEqual({ ok: false, reason: 'off' });
	});

	it('allows one live run at a time', async () => {
		const f = fakeAi(['hi']);
		await setCaptions(db, 'Admin', true);
		const a = await startRun(db, f.env, 'Pat', ' Sunday\n10:30 ', true, T0);
		expect(a.ok && a.run.label).toBe('Sunday 10:30');
		expect(await startRun(db, f.env, 'Sam', 'again')).toEqual({ ok: false, reason: 'busy' });
	});

	it('switching off ends a live run', async () => {
		const f = fakeAi(['hi']);
		await setCaptions(db, 'Admin', true);
		await startRun(db, f.env, 'Pat', '');
		await setCaptions(db, 'Admin', false);
		expect((await captionState(db, f.env)).run).toBeNull();
	});
});

describe('a piece of audio', () => {
	async function live(says: string[] | 'fail' | 'hang' = ['Welcome, everyone.']) {
		const f = fakeAi(says);
		await setCaptions(db, 'Admin', true);
		const r = await startRun(db, f.env, 'Pat', '', false, T0);
		if (!r.ok) throw new Error('start');
		return { ...f, id: r.run.id };
	}

	it('asks the Whisper model, adds the cleaned words and shows them in the feed', async () => {
		const { env, calls, id } = await live(['Welcome, everyone.', 'Let us pray.']);
		expect(await ingestChunk(db, env, id, wav(), at(10))).toEqual({ ok: true, added: true });
		expect(await ingestChunk(db, env, id, wav(), at(20))).toEqual({ ok: true, added: true });
		const body = calls[0] as { model: string; inputs: { audio: string } };
		expect(body.model).toBe(CAPTION_MODEL);
		expect(body.inputs.audio).toBe(base64(wav()));
		const feed = await captionFeed(db, env, 0);
		expect(feed.live).toBe(true);
		expect(feed.lines.map((l) => l.text)).toEqual(['Welcome, everyone.', 'Let us pray.']);
		expect((await captionFeed(db, env, feed.last)).lines).toEqual([]);
	});

	it('drops a repeat and a phantom without an error', async () => {
		const { env, id } = await live(['Same line.', 'Same line.', 'Thank you.']);
		expect(await ingestChunk(db, env, id, wav(), at(10))).toEqual({ ok: true, added: true });
		expect(await ingestChunk(db, env, id, wav(), at(20))).toEqual({ ok: true, added: false });
		expect(await ingestChunk(db, env, id, wav(), at(30))).toEqual({ ok: true, added: false });
	});

	it('refuses an oversized, empty or too-fast piece and a run that is not open', async () => {
		const { env, id } = await live();
		expect(await ingestChunk(db, env, id, new Uint8Array(L.chunkBytes + 1), at(10))).toEqual({
			ok: false,
			reason: 'too-big'
		});
		expect(await ingestChunk(db, env, id, new Uint8Array(0), at(10))).toEqual({
			ok: false,
			reason: 'too-big'
		});
		expect((await ingestChunk(db, env, id, wav(), at(10))).ok).toBe(true);
		expect(await ingestChunk(db, env, id, wav(), at(11))).toEqual({ ok: false, reason: 'slow' });
		expect(await ingestChunk(db, env, 'nope', wav(), at(30))).toEqual({
			ok: false,
			reason: 'no-run'
		});
	});

	it('stops at the run limit and the day limit, calmly', async () => {
		const a = await live();
		db.raw.prepare(`UPDATE caption_runs SET chunks = ? WHERE id = ?`).run(L.perRun, a.id);
		expect(await ingestChunk(db, a.env, a.id, wav(), at(10))).toEqual({
			ok: false,
			reason: 'run-limit'
		});
		expect((await captionFeed(db, a.env, 0)).paused).toMatch(/limit for one service/);
		await endRun(db, 'Pat', a.id, at(20));

		const b = await live();
		db.raw.prepare(`INSERT INTO caption_reads (day, calls) VALUES ('2026-12-06', ?)`).run(L.perDay);
		expect(await ingestChunk(db, b.env, b.id, wav(), at(30))).toEqual({
			ok: false,
			reason: 'day-limit'
		});
		expect(b.calls).toHaveLength(0);
	});

	it('pauses on a failed or hung model and recovers, never throwing', async () => {
		const bad = await live('fail');
		expect(await ingestChunk(db, bad.env, bad.id, wav(), at(10))).toEqual({
			ok: false,
			reason: 'ai'
		});
		expect((await captionFeed(db, bad.env, 0)).paused).toMatch(/paused/);
		await endRun(db, 'Pat', bad.id, at(15));

		const hung = await live('hang');
		expect(await ingestChunk(db, hung.env, hung.id, wav(), at(40), 20)).toEqual({
			ok: false,
			reason: 'ai'
		});
	});

	it('trims the buffer to the last lines unless the run is kept', async () => {
		const says = Array.from({ length: L.bufferLines + 5 }, (_, i) => `Line number ${i}.`);
		const a = await live(says);
		for (let i = 0; i < says.length; i++) await ingestChunk(db, a.env, a.id, wav(), at(10 + i * 4));
		const n = db.raw.prepare(`SELECT COUNT(*) AS n FROM caption_lines`).get() as { n: number };
		expect(n.n).toBeLessThanOrEqual(L.bufferLines);
	});
});

describe('keeping a transcript', () => {
	async function twoLines(keep: boolean) {
		const f = fakeAi(['First line.', 'Second line.']);
		await setCaptions(db, 'Admin', true);
		const r = await startRun(db, f.env, 'Pat', 'Sunday', keep, T0);
		if (!r.ok) throw new Error('start');
		await ingestChunk(db, f.env, r.run.id, wav(), at(10));
		await ingestChunk(db, f.env, r.run.id, wav(), at(20));
		return r.run.id;
	}

	it('keeps nothing by default: the buffer is emptied when the run ends', async () => {
		const id = await twoLines(false);
		expect(await endRun(db, 'Pat', id, at(30))).toBe(true);
		expect(await endRun(db, 'Pat', id, at(31))).toBe(false);
		expect(await listTranscripts(db)).toEqual([]);
		expect(db.raw.prepare(`SELECT COUNT(*) AS n FROM caption_lines`).get()).toEqual({ n: 0 });
	});

	it('keeps the words only when a leader marked the run, and archive hides them', async () => {
		const id = await twoLines(false);
		expect(await setKeep(db, 'Pat', id, true)).toBe(true);
		await endRun(db, 'Pat', id, at(30));
		const kept = await listTranscripts(db);
		expect(kept).toHaveLength(1);
		expect(kept[0].text).toBe('First line.\nSecond line.');
		expect(await archiveTranscript(db, 'Pat', kept[0].id, at(40))).toBe(true);
		expect(await listTranscripts(db)).toEqual([]);
		// archived, never deleted
		expect(db.raw.prepare(`SELECT COUNT(*) AS n FROM caption_transcripts`).get()).toEqual({ n: 1 });
		expect(await setKeep(db, 'Pat', id, false)).toBe(false);
	});

	it('writes ids and counts to the audit log, never words', async () => {
		const id = await twoLines(true);
		await endRun(db, 'Pat', id, at(30));
		const rows = db.raw.prepare(`SELECT detail FROM audit`).all() as { detail: string }[];
		expect(rows.length).toBeGreaterThan(0);
		expect(rows.map((r) => r.detail).join(' ')).not.toMatch(/line/i);
	});
});

describe('watch and OBS links', () => {
	const SECRET = 'test-secret';

	it('are off without LINK_SECRET and read-only kinds otherwise', async () => {
		expect(await makeLink(db, undefined, 'obs', 'Pat')).toBeNull();
		const t = await makeLink(db, SECRET, 'obs', 'Pat', T0);
		expect(t).toBeTruthy();
		expect(await verifyLink(db, SECRET, t!, T0.getTime())).toBe('obs');
		expect(await verifyLink(db, 'other', t!, T0.getTime())).toBeNull();
		expect(await verifyLink(db, undefined, t!, T0.getTime())).toBeNull();
	});

	it('expire, break when edited, and stop together on reset', async () => {
		const t = (await makeLink(db, SECRET, 'watch', 'Pat', T0))!;
		const late = T0.getTime() + (L.linkDays + 1) * 86_400_000;
		expect(await verifyLink(db, SECRET, t, late)).toBeNull();
		const [body, sig] = t.split('.');
		expect(await verifyLink(db, SECRET, `${body}x.${sig}`, T0.getTime())).toBeNull();
		expect(await verifyLink(db, SECRET, 'junk', T0.getTime())).toBeNull();
		await resetLinks(db, 'Pat');
		expect(await verifyLink(db, SECRET, t, T0.getTime())).toBeNull();
	});

	it('making a link does not switch captions on', async () => {
		await makeLink(db, SECRET, 'watch', 'Pat', T0);
		expect((await captionState(db, { AI: fakeAi(['x']).ai })).wanted).toBe(false);
	});
});
