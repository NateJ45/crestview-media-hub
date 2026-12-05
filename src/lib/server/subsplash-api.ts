// The one place that talks to Subsplash's API (docs/REFERENCE.md "Subsplash feed").
//
// NOT WRITTEN YET, on purpose (2026-12-04). Subsplash's REST API reference (auth, the media item
// and events endpoints, field names) and its webhook signing details sit behind a sign-up form at
// developer.subsplash.com/form, and API credentials come only from the church's Subsplash Client
// Success Manager. Jess is asking for both. Nothing here guesses an endpoint, a field name or a
// header: until the documents are read, `readFromSubsplash` answers `reader-not-built` and the
// pull records that, so Hub settings says what is missing and /watch stays as it is.
//
// When the documents arrive, fill in two things and their tests:
// 1. `readFromSubsplash`: get a token with the Worker secrets, fetch the latest media items and
//    the upcoming live events, and map each to the plain shapes below (`RawSermon`,
//    `RawLiveTime`). `cleanSermons` and `cleanLiveTimes` (src/lib/subsplash.ts) check everything
//    again, so a field that is missing or unsafe is dropped, never shown.
// 2. `WEBHOOK_SCHEME` below: the signature header and its encoding, from the webhook reference.
import type { SubsplashEnv } from '#lib/subsplash.js';

/** What the reader hands over, before `cleanSermons` checks it. */
export interface RawSermon {
	id: unknown;
	title: unknown;
	/** yyyy-mm-dd */
	date: unknown;
	thumb: unknown;
	href: unknown;
}

export interface RawLiveTime {
	id: unknown;
	title: unknown;
	/** An ISO time */
	startsAt: unknown;
}

export type SubsplashProblem = 'reader-not-built' | 'refused' | 'http' | 'unreadable' | 'error';

export type SubsplashRead =
	| { ok: true; sermons: RawSermon[]; live: RawLiveTime[] }
	| { ok: false; problem: SubsplashProblem };

export type SubsplashReader = (env: SubsplashEnv, fetcher: typeof fetch) => Promise<SubsplashRead>;

/** See the note at the top: answers `reader-not-built` until the API documents are read. */
export const readFromSubsplash: SubsplashReader = async () => ({
	ok: false,
	problem: 'reader-not-built'
});

/**
 * How Subsplash signs a webhook: an HMAC-SHA256 of the raw body with the webhook's secret, in
 * `header`, as hex or base64. Null until the webhook reference is read, and null refuses every
 * webhook (subsplash-webhook.ts fails closed).
 */
export interface WebhookScheme {
	header: string;
	encoding: 'hex' | 'base64';
	/** Text before the signature in the header, like "sha256=". */
	prefix?: string;
}

export const WEBHOOK_SCHEME: WebhookScheme | null = null;
