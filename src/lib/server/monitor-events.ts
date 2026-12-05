// Uptime producer (README "Hub integrations"): the church website (PUBLIC_ORIGIN) and the stream
// page (WATCH_MONITOR_URL), each fetched with GET and an 8 second timeout. A 2xx or 3xx is up.
// A line goes to Leaders only after two failed runs in a row, once per outage, and again when the
// thing is back. The address itself is never stored in an event. Never throws.
import { eventKey, envText, type HubEvent } from '#lib/hub-events.js';
import { getState, setState, type Producer } from './hub-events.js';

interface Target {
	id: 'site' | 'stream';
	env: string;
	words: string;
	down: 'site-down' | 'stream-down';
	up: 'site-up' | 'stream-up';
}

const TARGETS: Target[] = [
	{
		id: 'site',
		env: 'PUBLIC_ORIGIN',
		words: 'the church website',
		down: 'site-down',
		up: 'site-up'
	},
	{
		id: 'stream',
		env: 'WATCH_MONITOR_URL',
		words: 'the stream page',
		down: 'stream-down',
		up: 'stream-up'
	}
];

interface State {
	fails: number;
	since: string;
	announced: boolean;
}

const httpsUrl = (v: string): string => {
	try {
		const u = new URL(v);
		return u.protocol === 'https:' ? u.href : '';
	} catch {
		return '';
	}
};

function parse(raw: string | null): State {
	try {
		const s = JSON.parse(raw ?? '') as Partial<State>;
		return {
			fails: Number.isInteger(s.fails) ? Math.max(0, s.fails as number) : 0,
			since: typeof s.since === 'string' ? s.since : '',
			announced: s.announced === true
		};
	} catch {
		return { fails: 0, since: '', announced: false };
	}
}

async function isUp(url: string, fetchImpl: typeof fetch): Promise<boolean> {
	try {
		const res = await fetchImpl(url, {
			method: 'GET',
			redirect: 'manual',
			signal: AbortSignal.timeout(8000)
		});
		await res.body?.cancel().catch(() => {});
		// A manual redirect can show as status 0 (opaqueredirect) in some runtimes: that is an answer.
		return res.type === 'opaqueredirect' || (res.status >= 200 && res.status < 400);
	} catch {
		return false;
	}
}

export const produceMonitorEvents: Producer = async (ctx) => {
	const out: HubEvent[] = [];
	for (const t of TARGETS) {
		try {
			const url = httpsUrl(envText(ctx.env, t.env));
			if (!url) continue;
			const stateKey = `monitor:${t.id}`;
			const st = parse(await getState(ctx.db, stateKey));
			const at = ctx.now.toISOString();
			if (await isUp(url, ctx.fetch)) {
				if (st.announced) {
					out.push({
						key: eventKey(t.up, st.since),
						kind: t.up,
						room: 'leaders',
						text: `${cap(t.words)} is answering again`,
						at
					});
				}
				if (st.fails || st.announced)
					await setState(
						ctx.db,
						stateKey,
						JSON.stringify({ fails: 0, since: '', announced: false }),
						ctx.now
					);
				continue;
			}
			const next: State = {
				fails: st.fails + 1,
				since: st.fails ? st.since || at : at,
				announced: st.announced
			};
			if (next.fails >= 2 && !next.announced) {
				next.announced = true;
				out.push({
					key: eventKey(t.down, next.since),
					kind: t.down,
					room: 'leaders',
					text: `${cap(t.words)} has not answered the last two checks`,
					at
				});
			}
			await setState(ctx.db, stateKey, JSON.stringify(next), ctx.now);
		} catch {
			// one target failing to be checked never stops the other
		}
	}
	return out;
};

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
