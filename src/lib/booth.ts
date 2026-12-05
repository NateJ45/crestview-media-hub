// Booth links, the pure part (docs/REFERENCE.md "Booth bridge", DESIGN.md "Booth lamps"): the "Is the booth
// ready?" lamps, the live run's "Go to <item>?" offer from ProPresenter, and the stream's
// counts for the Sunday recap. Tested in booth.spec.ts.
// Lamps: words always, amber only for something worth a look (dropped frames), never red, and
// "not yet" (not open, not streaming, not heard from) is a calm neutral.
import type { SystemLamp } from '#lib/console-systems.js';
import { nextIndex, type LiveItem } from '#lib/live-run.js';
import type { BoothProduct, BoothStatus, ObsEventKind } from '#lib/booth-protocol.js';

/** The bridge resends each status every minute; past this a link reads "Not heard from". */
export const BOOTH_STALE_MS = 3 * 60_000;
/** A ProPresenter title older than this makes no offer. */
export const OFFER_FRESH_MS = 10 * 60_000;

export const PRODUCT_WORDS: Record<
	BoothProduct,
	{ name: string; lamp: string; key: 'obs' | 'pp' | 'x32'; sem: string; what: string }
> = {
	obs: {
		name: 'OBS',
		lamp: 'Stream',
		key: 'obs',
		sem: 'booth-obs',
		what: 'Streaming, recording and dropped frames.'
	},
	propresenter: {
		name: 'ProPresenter',
		lamp: 'Slides',
		key: 'pp',
		sem: 'booth-pp',
		what: 'Whether it is open and the title of the presentation on screen (never the words).'
	},
	x32: {
		name: 'X32 desk',
		lamp: 'Sound desk',
		key: 'x32',
		sem: 'booth-desk',
		what: "Whether it answers, the scene last recalled and whether the pastor's mic is muted."
	}
};

/** What /admin/setup/integrations loads for its screen (BoothLinks). */
export interface BoothLinksData {
	now: string;
	/** The last time the bridge sent anything at all. */
	heard: string | null;
	links: {
		product: BoothProduct;
		enabled: boolean;
		mode: 'read';
		heardAt: string | null;
		updatedBy: string | null;
		updatedAt: string | null;
	}[];
	lamps: SystemLamp[] | null;
	/** The outside services and their switches (hub-services.ts). */
	services?: {
		key: string;
		name: string;
		what: string;
		secrets: readonly string[];
		enabled: boolean;
		/** Where it stands in words, and whether its switch may go on (hub-services.ts). */
		state: string;
		canSwitchOn: boolean;
	}[];
}

export interface BoothRow {
	product: BoothProduct;
	enabled: boolean;
	heardAt: string | null;
	state: BoothStatus | null;
	stateAt: string | null;
}

/** "2 min ago", "1 h ago": short, for a lamp's line. */
export function agoWords(iso: string, now: Date): string {
	const min = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 60_000));
	if (min < 1) return 'just now';
	if (min < 60) return `${min} min ago`;
	const h = Math.round(min / 60);
	return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}

export const isFresh = (iso: string | null, now: Date, ms = BOOTH_STALE_MS): boolean =>
	!!iso && now.getTime() - Date.parse(iso) <= ms;

function lamp(
	product: BoothProduct,
	tone: SystemLamp['tone'],
	readout: string,
	words: string
): SystemLamp {
	const w = PRODUCT_WORDS[product];
	return { key: w.key, sem: w.sem, label: w.lamp, tone, readout, words, gauge: null, href: null };
}

function lampOf(row: BoothRow, now: Date): SystemLamp {
	const { product, state } = row;
	const name = PRODUCT_WORDS[product].name;
	if (!isFresh(row.heardAt, now) || !state)
		return lamp(
			product,
			'quiet',
			'Not heard from',
			row.heardAt ? `Last heard from ${agoWords(row.heardAt, now)}` : 'Waiting for the booth PC'
		);
	if (!state.connected)
		return lamp(
			product,
			'quiet',
			product === 'x32' ? 'Not answering yet' : 'Not open yet',
			product === 'x32' ? 'The desk has not answered the booth PC' : `${name} is not open yet`
		);
	switch (state.type) {
		case 'obs.status': {
			const drops = state.dropped > 0 ? `, ${state.dropped} frames dropped` : '';
			if (!state.streaming)
				return lamp(
					product,
					'ok',
					'Ready',
					`Not streaming yet${state.recording ? ', recording' : ''}`
				);
			return lamp(
				product,
				state.dropped > 0 ? 'warn' : 'ok',
				'Streaming',
				`${state.recording ? 'Recording too' : 'Not recording'}${drops}`
			);
		}
		case 'pp.status':
			return lamp(
				product,
				'ok',
				'Ready',
				state.presentation ? `On screen: ${state.presentation}` : 'Nothing on screen yet'
			);
		case 'x32.status': {
			const scene = state.scene ? `Scene: ${state.scene}` : 'No scene recalled yet';
			const mic = state.pastorMic === 'muted' ? ", pastor's mic muted" : '';
			return lamp(product, 'ok', 'Ready', scene + mic);
		}
	}
}

/** One lamp per link that is switched on, in product order; null when none is on. */
export function boothLamps(rows: BoothRow[], now: Date): SystemLamp[] | null {
	const on = rows.filter((r) => r.enabled);
	return on.length ? on.map((r) => lampOf(r, now)) : null;
}

/** Lower case words only, "&" read as "and": "Sermon: Grace & Peace" -> "sermon grace and peace". */
export function titleWords(s: string): string {
	return s
		.toLowerCase()
		.replace(/&/g, ' and ')
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();
}

/** Whether a ProPresenter title names this order item (its title or the first line under it). */
export function titleMatches(
	item: Pick<LiveItem, 'title' | 'detail'>,
	presentation: string
): boolean {
	const p = titleWords(presentation);
	if (p.length < 3) return false;
	const names = [item.title, item.detail?.split('\n')[0] ?? ''].map(titleWords).filter(Boolean);
	return names.some((n) => {
		if (n === p) return true;
		const [short, long] = n.length <= p.length ? [n, p] : [p, n];
		return short.length >= 4 && ` ${long} `.includes(` ${short} `);
	});
}

export interface LiveOffer {
	/** 0-based item the run is on: the guarded Go names it, so a stale offer cannot skip. */
	from: number;
	/** 0-based item to go to. */
	to: number;
	title: string;
}

/**
 * "Go to <item>?" for the caller: only when ProPresenter's presentation names the item that is
 * next (the standby one, else the one after) and not the one on now. An offer only: nothing
 * moves until the caller presses it, through the same guarded Go as the big button.
 */
export function liveOffer(
	run: { items: LiveItem[]; current: number; standby: number | null },
	presentation: string | null
): LiveOffer | null {
	if (!presentation) return null;
	const to = nextIndex(run.current, run.standby, run.items.length);
	const item = run.items[to];
	const now = run.items[run.current];
	if (!item || to === run.current) return null;
	if (!titleMatches(item, presentation)) return null;
	if (now && titleMatches(now, presentation)) return null;
	return { from: run.current, to, title: item.title };
}

export interface StreamSummary {
	/** Minutes the stream was on, from start to stop pairs. */
	minutes: number;
	/** How many times it was started. */
	starts: number;
	/** Frames dropped, from the drop events. */
	dropped: number;
	/** A start with no stop after it (the stream was left on, or OBS closed). */
	open: boolean;
}

/** The day's stream from OBS's timeline events, counts only; null when it never streamed. */
export function streamSummary(
	events: { at: string; kind: ObsEventKind; n: number }[]
): StreamSummary | null {
	const sorted = [...events].sort((a, b) => a.at.localeCompare(b.at));
	let minutes = 0;
	let starts = 0;
	let dropped = 0;
	let since: number | null = null;
	for (const e of sorted) {
		if (e.kind === 'stream-start') {
			starts++;
			if (since === null) since = Date.parse(e.at);
		} else if (e.kind === 'stream-stop' && since !== null) {
			minutes += Math.max(0, (Date.parse(e.at) - since) / 60_000);
			since = null;
		} else if (e.kind === 'drop') dropped += e.n;
	}
	if (!starts) return null;
	return { minutes: Math.round(minutes), starts, dropped, open: since !== null };
}

/** "1h 12m" or "48m". */
export const minutesWords = (m: number): string =>
	m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`;

/** The recap's line: "The stream ran 1h 12m, no dropped frames." */
export function streamLine(s: StreamSummary): string {
	const parts = s.starts > 1 ? ` in ${s.starts} parts` : '';
	const drops =
		s.dropped === 0
			? 'no dropped frames'
			: s.dropped === 1
				? '1 frame dropped'
				: `${s.dropped} frames dropped`;
	const open = s.open ? ' It was not stopped from OBS at the end.' : '';
	return `The stream ran ${minutesWords(s.minutes)}${parts}, ${drops}.${open}`;
}
