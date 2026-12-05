// Live captions, the server side (docs/CAPTIONS-PLAN.md, docs/REFERENCE.md "Live captions", docs/SWITCH.md).
//
// A leader starts a run on the booth page; the browser sends short WAV pieces; each is read by the
// existing Workers AI binding (env.AI, a Whisper model) and the text goes into caption_lines, a
// short buffer viewers poll. The audio is never stored and nothing here logs audio or words.
// Two things must both be true for a call: the admin switch (captions.switch, caption_settings)
// and the binding. Built off. A transcript is kept only when a leader marks the run (keep), and
// then only for leaders (captions.transcripts). Never search, never For you, never another model.
import { audit, todayIso } from './db.js';
import { fromB64, hmacKey, toB64 } from './go-links.js';
import type { AiBinding } from './worship-ai.js';
import {
	CAPTION_LIMITS as L,
	CAPTION_MODEL,
	cleanCaption,
	cleanLabel,
	type CaptionFeed,
	type LinkKind,
	isLinkKind
} from '#lib/captions.js';

const enc = new TextEncoder();
const dec = new TextDecoder();
const nowIso = (now: Date) => now.toISOString();

// ---------------------------------------------------------------------------------------------
// The switch

export interface RunInfo {
	id: string;
	label: string;
	startedAt: string;
	keep: boolean;
	chunks: number;
	paused: string | null;
}

export interface CaptionState {
	/** An admin has switched it on. */
	wanted: boolean;
	/** The Workers AI binding is there. */
	ready: boolean;
	on: boolean;
	updatedBy: string | null;
	updatedAt: string | null;
	callsToday: number;
	perDay: number;
	run: RunInfo | null;
}

interface RunRow {
	id: string;
	label: string;
	started_at: string;
	keep: number;
	chunks: number;
	paused: string | null;
}

const toRun = (r: RunRow | null): RunInfo | null =>
	r
		? {
				id: r.id,
				label: r.label,
				startedAt: r.started_at,
				keep: r.keep === 1,
				chunks: r.chunks,
				paused: r.paused
			}
		: null;

export async function liveRun(db: D1Database): Promise<RunInfo | null> {
	return toRun(
		await db
			.prepare(
				`SELECT id, label, started_at, keep, chunks, paused FROM caption_runs WHERE ended_at IS NULL`
			)
			.first<RunRow>()
	);
}

export async function captionState(
	db: D1Database,
	env: { AI?: AiBinding },
	now = new Date()
): Promise<CaptionState> {
	const [s, c, run] = await Promise.all([
		db
			.prepare(`SELECT mode, updated_at, updated_by FROM caption_settings WHERE id = 1`)
			.first<{ mode: string; updated_at: string; updated_by: string }>(),
		db
			.prepare(`SELECT calls FROM caption_reads WHERE day = ?`)
			.bind(todayIso(now))
			.first<{ calls: number }>(),
		liveRun(db)
	]);
	const wanted = s?.mode === 'on';
	const ready = !!env.AI;
	return {
		wanted,
		ready,
		on: wanted && ready,
		updatedBy: s?.updated_by ?? null,
		updatedAt: s?.updated_at ?? null,
		callsToday: c?.calls ?? 0,
		perDay: L.perDay,
		run
	};
}

/** Admins only (captions.switch). Switching off also ends a live run, so nothing keeps listening. */
export async function setCaptions(
	db: D1Database,
	by: string,
	on: boolean,
	now = new Date()
): Promise<void> {
	await db
		.prepare(
			`INSERT INTO caption_settings (id, mode, updated_at, updated_by) VALUES (1, ?1, ?2, ?3)
			 ON CONFLICT(id) DO UPDATE SET mode = ?1, updated_at = ?2, updated_by = ?3`
		)
		.bind(on ? 'on' : 'off', nowIso(now), by)
		.run();
	await audit(db, by, 'captions-switch', { on });
	if (!on) {
		const run = await liveRun(db);
		if (run) await endRun(db, by, run.id, now);
	}
}

async function switchOn(db: D1Database, env: { AI?: AiBinding }): Promise<boolean> {
	if (!env.AI) return false;
	const s = await db
		.prepare(`SELECT mode FROM caption_settings WHERE id = 1`)
		.first<{ mode: string }>();
	return s?.mode === 'on';
}

// ---------------------------------------------------------------------------------------------
// Runs

export type StartResult = { ok: true; run: RunInfo } | { ok: false; reason: 'off' | 'busy' };

/** One guarded insert: the unique index allows one live run, so a second start is refused. */
export async function startRun(
	db: D1Database,
	env: { AI?: AiBinding },
	by: string,
	label: unknown,
	keep = false,
	now = new Date()
): Promise<StartResult> {
	if (!(await switchOn(db, env))) return { ok: false, reason: 'off' };
	const id = crypto.randomUUID();
	try {
		await db
			.prepare(
				`INSERT INTO caption_runs (id, label, started_at, started_by, keep) VALUES (?, ?, ?, ?, ?)`
			)
			.bind(id, cleanLabel(label), nowIso(now), by, keep ? 1 : 0)
			.run();
	} catch {
		return { ok: false, reason: 'busy' };
	}
	await audit(db, by, 'captions-start', { run: id });
	const run = await liveRun(db);
	return run ? { ok: true, run } : { ok: false, reason: 'busy' };
}

/** A leader marks or unmarks "Keep the transcript" while the run is live. */
export async function setKeep(
	db: D1Database,
	by: string,
	runId: string,
	keep: boolean
): Promise<boolean> {
	const r = await db
		.prepare(`UPDATE caption_runs SET keep = ? WHERE id = ? AND ended_at IS NULL`)
		.bind(keep ? 1 : 0, runId)
		.run();
	const ok = (r.meta?.changes ?? 0) > 0;
	if (ok) await audit(db, by, 'captions-keep', { run: runId, keep });
	return ok;
}

/** Ends the run (guarded), copies the lines only when it was marked kept, and empties the buffer. */
export async function endRun(
	db: D1Database,
	by: string,
	runId: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE caption_runs SET ended_at = ?, paused = NULL WHERE id = ? AND ended_at IS NULL`
		)
		.bind(nowIso(now), runId)
		.run();
	if (!(r.meta?.changes ?? 0)) return false;
	const run = await db
		.prepare(`SELECT label, started_at, keep, chunks FROM caption_runs WHERE id = ?`)
		.bind(runId)
		.first<{ label: string; started_at: string; keep: number; chunks: number }>();
	let kept = false;
	if (run?.keep === 1) {
		const { results } = await db
			.prepare(`SELECT text FROM caption_lines WHERE run_id = ? ORDER BY n`)
			.bind(runId)
			.all<{ text: string }>();
		const text = results
			.map((l) => l.text)
			.join('\n')
			.slice(0, L.transcriptChars);
		if (text) {
			await db
				.prepare(
					`INSERT INTO caption_transcripts (id, run_id, label, started_at, ended_at, text, created_by)
					 VALUES (?, ?, ?, ?, ?, ?, ?)`
				)
				.bind(crypto.randomUUID(), runId, run.label, run.started_at, nowIso(now), text, by)
				.run();
			kept = true;
		}
	}
	await db.prepare(`DELETE FROM caption_lines WHERE run_id = ?`).bind(runId).run();
	await audit(db, by, 'captions-end', { run: runId, chunks: run?.chunks ?? 0, kept });
	return true;
}

// ---------------------------------------------------------------------------------------------
// A piece of audio

export type ChunkResult =
	| { ok: true; added: boolean }
	| { ok: false; reason: 'off' | 'no-run' | 'too-big' | 'slow' | 'run-limit' | 'day-limit' | 'ai' };

/** Standard base64 (the model wants it, not the URL-safe kind). */
export function base64(bytes: Uint8Array): string {
	let s = '';
	for (let i = 0; i < bytes.length; i += 0x8000) {
		s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	}
	return btoa(s);
}

const PAUSE_WORDS = {
	ai: 'Captions are paused for a moment.',
	'run-limit': 'Captions have reached the limit for one service.',
	'day-limit': 'Captions have reached the limit for today.'
} as const;

async function pause(db: D1Database, runId: string, why: keyof typeof PAUSE_WORDS) {
	await db
		.prepare(`UPDATE caption_runs SET paused = ? WHERE id = ? AND ended_at IS NULL`)
		.bind(PAUSE_WORDS[why], runId)
		.run();
}

/**
 * One piece of WAV audio for the live run. Never throws, never logs the audio or the words.
 * Order of checks: switch and binding, the run, size, spacing and run limit (one guarded
 * UPDATE), the day's count (one guarded upsert), then the model.
 */
export async function ingestChunk(
	db: D1Database,
	env: { AI?: AiBinding },
	runId: string,
	audio: Uint8Array,
	now = new Date(),
	timeoutMs: number = L.timeoutMs
): Promise<ChunkResult> {
	try {
		if (!(await switchOn(db, env))) return { ok: false, reason: 'off' };
		if (audio.length === 0 || audio.length > L.chunkBytes) return { ok: false, reason: 'too-big' };
		const gate = new Date(now.getTime() - L.minGapMs).toISOString();
		const took = await db
			.prepare(
				`UPDATE caption_runs SET chunks = chunks + 1, last_at = ?1
				 WHERE id = ?2 AND ended_at IS NULL AND chunks < ?3 AND (last_at IS NULL OR last_at <= ?4)`
			)
			.bind(nowIso(now), runId, L.perRun, gate)
			.run();
		if (!(took.meta?.changes ?? 0)) {
			const run = await db
				.prepare(`SELECT chunks FROM caption_runs WHERE id = ? AND ended_at IS NULL`)
				.bind(runId)
				.first<{ chunks: number }>();
			if (!run) return { ok: false, reason: 'no-run' };
			if (run.chunks >= L.perRun) {
				await pause(db, runId, 'run-limit');
				return { ok: false, reason: 'run-limit' };
			}
			return { ok: false, reason: 'slow' };
		}
		const day = await db
			.prepare(
				`INSERT INTO caption_reads (day, calls) VALUES (?1, 1)
				 ON CONFLICT(day) DO UPDATE SET calls = calls + 1 WHERE calls < ?2`
			)
			.bind(todayIso(now), L.perDay)
			.run();
		if (!(day.meta?.changes ?? 0)) {
			await pause(db, runId, 'day-limit');
			return { ok: false, reason: 'day-limit' };
		}
		const text = await transcribe(env.AI as AiBinding, audio, timeoutMs);
		if (text === null) {
			await pause(db, runId, 'ai');
			return { ok: false, reason: 'ai' };
		}
		const added = await addLine(db, runId, text, now);
		await db
			.prepare(`UPDATE caption_runs SET paused = NULL, last_ok_at = ? WHERE id = ?`)
			.bind(nowIso(now), runId)
			.run();
		return { ok: true, added };
	} catch {
		return { ok: false, reason: 'ai' };
	}
}

/** The model's words for one piece, or null when it failed or timed out. '' = it heard nothing. */
export async function transcribe(
	ai: AiBinding,
	audio: Uint8Array,
	timeoutMs: number = L.timeoutMs
): Promise<string | null> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		const late = new Promise<null>((resolve) => {
			timer = setTimeout(() => resolve(null), timeoutMs);
		});
		const out = await Promise.race([
			ai.run(CAPTION_MODEL, { audio: base64(audio), language: 'en' }),
			late
		]);
		if (!out || typeof out !== 'object') return null;
		const t = (out as { text?: unknown }).text;
		return typeof t === 'string' ? t : null;
	} catch {
		return null;
	} finally {
		if (timer) clearTimeout(timer);
	}
}

async function addLine(db: D1Database, runId: string, raw: string, now: Date): Promise<boolean> {
	const prev = await db
		.prepare(`SELECT text FROM caption_lines WHERE run_id = ? ORDER BY n DESC LIMIT 1`)
		.bind(runId)
		.first<{ text: string }>();
	const text = cleanCaption(raw, prev?.text ?? '');
	if (!text) return false;
	await db
		.prepare(
			`INSERT INTO caption_lines (run_id, n, at, text)
			 SELECT ?1, COALESCE(MAX(n), 0) + 1, ?2, ?3 FROM caption_lines WHERE run_id = ?1`
		)
		.bind(runId, nowIso(now), text)
		.run();
	// The buffer: a kept run keeps everything, any other run the last few minutes.
	await db
		.prepare(
			`DELETE FROM caption_lines WHERE run_id = ?1
			   AND (SELECT keep FROM caption_runs WHERE id = ?1) = 0
			   AND (n <= (SELECT MAX(n) FROM caption_lines WHERE run_id = ?1) - ?2 OR at < ?3)`
		)
		.bind(runId, L.bufferLines, new Date(now.getTime() - L.bufferMinutes * 60_000).toISOString())
		.run();
	return true;
}

// ---------------------------------------------------------------------------------------------
// What viewers read

/** New lines after `after`. Off or no live run is `live: false` with nothing else. */
export async function captionFeed(
	db: D1Database,
	env: { AI?: AiBinding },
	after: number
): Promise<CaptionFeed> {
	const quiet: CaptionFeed = { live: false, paused: null, lines: [], last: after, run: null };
	if (!(await switchOn(db, env))) return quiet;
	const run = await liveRun(db);
	if (!run) return quiet;
	const { results } = await db
		.prepare(`SELECT n, text FROM caption_lines WHERE run_id = ? AND n > ? ORDER BY n LIMIT 60`)
		.bind(run.id, Math.max(0, Math.floor(after)))
		.all<{ n: number; text: string }>();
	return {
		live: true,
		paused: run.paused,
		lines: results,
		last: results.length ? results[results.length - 1].n : after,
		run: run.id
	};
}

// ---------------------------------------------------------------------------------------------
// Kept transcripts (captions.transcripts, leaders only)

export interface KeptTranscript {
	id: string;
	label: string;
	startedAt: string;
	text: string;
}

export async function listTranscripts(db: D1Database): Promise<KeptTranscript[]> {
	const { results } = await db
		.prepare(
			`SELECT id, label, started_at, text FROM caption_transcripts WHERE archived_at IS NULL
			 ORDER BY started_at DESC LIMIT 30`
		)
		.all<{ id: string; label: string; started_at: string; text: string }>();
	return results.map((r) => ({ id: r.id, label: r.label, startedAt: r.started_at, text: r.text }));
}

/** Archive, never delete. */
export async function archiveTranscript(
	db: D1Database,
	by: string,
	id: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(`UPDATE caption_transcripts SET archived_at = ? WHERE id = ? AND archived_at IS NULL`)
		.bind(nowIso(now), id)
		.run();
	const ok = (r.meta?.changes ?? 0) > 0;
	if (ok) await audit(db, by, 'captions-archive', { transcript: id });
	return ok;
}

// ---------------------------------------------------------------------------------------------
// Watch and OBS links: signed, read the feed only, reset together

const DOMAIN = 'cap1.';
const VERSION = 1;

async function linkSalt(db: D1Database): Promise<string | null> {
	const r = await db
		.prepare(`SELECT link_salt FROM caption_settings WHERE id = 1`)
		.first<{ link_salt: string }>();
	return r?.link_salt || null;
}

function newSalt(): string {
	return toB64(crypto.getRandomValues(new Uint8Array(16)));
}

async function ensureSalt(db: D1Database, by: string, now: Date): Promise<string> {
	const have = await linkSalt(db);
	if (have) return have;
	const salt = newSalt();
	await db
		.prepare(
			`INSERT INTO caption_settings (id, mode, link_salt, updated_at, updated_by) VALUES (1, 'off', ?1, ?2, ?3)
			 ON CONFLICT(id) DO UPDATE SET link_salt = ?1 WHERE link_salt = ''`
		)
		.bind(salt, nowIso(now), by)
		.run();
	return (await linkSalt(db)) ?? salt;
}

async function sign(secret: string, body: string, salt: string): Promise<string> {
	const sig = await crypto.subtle.sign(
		'HMAC',
		await hmacKey(secret, 'sign'),
		enc.encode(`${DOMAIN}${body}.${salt}`)
	);
	return toB64(new Uint8Array(sig));
}

/** A token for one view; null when LINK_SECRET is unset (token links are off). */
export async function makeLink(
	db: D1Database,
	secret: string | undefined,
	kind: LinkKind,
	by: string,
	now = new Date()
): Promise<string | null> {
	if (!secret) return null;
	const salt = await ensureSalt(db, by, now);
	const exp = Math.floor(now.getTime() / 1000) + L.linkDays * 86_400;
	const body = toB64(enc.encode(JSON.stringify([VERSION, kind, exp])));
	return `${body}.${await sign(secret, body, salt)}`;
}

/** The kind a token is good for, or null (shape, signature, reset, expired). Writes nothing. */
export async function verifyLink(
	db: D1Database,
	secret: string | undefined,
	token: string,
	now = Date.now()
): Promise<LinkKind | null> {
	if (!secret || token.length > 300) return null;
	const parts = token.split('.');
	if (parts.length !== 2) return null;
	const raw = fromB64(parts[0]);
	const sig = fromB64(parts[1]);
	if (!raw || !sig || sig.length !== 32) return null;
	let v: unknown;
	try {
		v = JSON.parse(dec.decode(raw));
	} catch {
		return null;
	}
	if (
		!Array.isArray(v) ||
		v.length !== 3 ||
		v[0] !== VERSION ||
		!isLinkKind(v[1]) ||
		typeof v[2] !== 'number' ||
		!Number.isFinite(v[2])
	)
		return null;
	const salt = await linkSalt(db);
	if (!salt) return null;
	const good = await crypto.subtle.verify(
		'HMAC',
		await hmacKey(secret, 'verify'),
		sig,
		enc.encode(`${DOMAIN}${parts[0]}.${salt}`)
	);
	return good && v[2] * 1000 > now ? v[1] : null;
}

/** "Reset the links": every earlier watch and OBS link stops working. */
export async function resetLinks(db: D1Database, by: string, now = new Date()): Promise<void> {
	await db
		.prepare(
			`INSERT INTO caption_settings (id, mode, link_salt, updated_at, updated_by) VALUES (1, 'off', ?1, ?2, ?3)
			 ON CONFLICT(id) DO UPDATE SET link_salt = ?1`
		)
		.bind(newSalt(), nowIso(now), by)
		.run();
	await audit(db, by, 'captions-reset-links', {});
}
