// Stage message: the booth bridge's ONE write (Nathan approved it 2026-12-05, README "Hub
// integrations"). A leader or the live run's caller sends a short plain line to ProPresenter's
// stage display, and clears it. The hub asks the realtime sidecar (POST /booth/command, shared
// secret), which signs the command with the bridge secret and passes it down the bridge's
// socket; the bridge checks the signature and its own config before doing anything.
//
// Rules kept here: needs the `stageMessage` switch AND the ProPresenter link on; plain text of
// 1 to 120 printable characters; one send every few seconds; audited by id and length (never the
// words); nothing is stored but the current line (hub_state) so the screen can show it and Clear.
// Nothing else on the booth is ever changed from here.
import { cleanStageText, type StageOp } from '#lib/booth-protocol.js';
import { audit } from './db.js';
import { listIntegrations } from './booth.js';
import { getState, recently, setState } from './hub-events.js';
import { serviceOn } from './hub-services.js';

export interface RealtimeLike {
	fetch(url: string, init: RequestInit): Promise<Response>;
}

export interface StageEnv {
	REALTIME?: RealtimeLike;
	NOTIFY_SECRET?: string;
}

export type StageResult =
	{ ok: true; sent: boolean } | { ok: false; reason: 'off' | 'bad-text' | 'too-fast' | 'no-link' };

export const STAGE_EVERY_MS = 3000;
const CURRENT = 'stage:current';

/** Is the box offered at all? Switch on and the ProPresenter link on. Never throws. */
export async function stageAvailable(db: D1Database): Promise<boolean> {
	try {
		if (!(await serviceOn(db, 'stageMessage'))) return false;
		const pp = (await listIntegrations(db)).find((r) => r.product === 'propresenter');
		return !!pp?.enabled;
	} catch {
		return false;
	}
}

/** The line on the stage display now (as last sent from the hub), or null. */
export async function currentStage(db: D1Database): Promise<{ text: string; at: string } | null> {
	const v = await getState(db, CURRENT);
	if (!v) return null;
	const r = await db
		.prepare('SELECT at FROM hub_state WHERE key = ?1')
		.bind(CURRENT)
		.first<{ at: string }>()
		.catch(() => null);
	return r ? { text: v, at: r.at } : null;
}

async function command(env: StageEnv, op: StageOp, id: string, text: string): Promise<boolean> {
	if (!env.REALTIME || !env.NOTIFY_SECRET) return false;
	try {
		const res = await env.REALTIME.fetch('https://realtime/booth/command', {
			method: 'POST',
			headers: {
				authorization: `Bearer ${env.NOTIFY_SECRET}`,
				'content-type': 'application/json'
			},
			body: JSON.stringify({ op, id, text })
		});
		if (!res.ok) return false;
		const body = (await res.json().catch(() => null)) as { sent?: unknown } | null;
		return typeof body?.sent === 'number' && body.sent > 0;
	} catch {
		return false;
	}
}

const newId = (): string => crypto.randomUUID().replace(/-/g, '').slice(0, 20);

async function run(
	db: D1Database,
	env: StageEnv,
	by: string,
	op: StageOp,
	rawText: string,
	now: Date
): Promise<StageResult> {
	if (!(await stageAvailable(db))) return { ok: false, reason: 'off' };
	const text = op === 'stage' ? cleanStageText(rawText) : '';
	if (text === null) return { ok: false, reason: 'bad-text' };
	if (await recently(db, 'stage:last', STAGE_EVERY_MS, now))
		return { ok: false, reason: 'too-fast' };
	await setState(db, 'stage:last', op, now);
	const id = newId();
	const sent = await command(env, op, id, text);
	// The line is remembered only while a bridge took it, so the screen never claims one is up
	// when nothing reached the booth.
	if (sent) {
		if (op === 'stage') await setState(db, CURRENT, text, now);
		else await db.prepare('DELETE FROM hub_state WHERE key = ?1').bind(CURRENT).run();
	}
	await audit(db, by, op === 'stage' ? 'stage.send' : 'stage.clear', {
		id,
		length: text.length,
		reached: sent
	});
	return { ok: true, sent };
}

export const sendStage = (
	db: D1Database,
	env: StageEnv,
	by: string,
	text: string,
	now = new Date()
): Promise<StageResult> => run(db, env, by, 'stage', text, now);

export const clearStage = (
	db: D1Database,
	env: StageEnv,
	by: string,
	now = new Date()
): Promise<StageResult> => run(db, env, by, 'stage-clear', '', now);
