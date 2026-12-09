// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		/** `adminOnly`: the page is for the hub's admins (a refusal to a leader says so). */
		interface Error {
			message: string;
			adminOnly?: boolean;
		}
		interface Locals {
			/** Set by hooks.server.ts; null when nobody (eligible) is signed in. */
			user: { id: string; email: string; name: string } | null;
			/** The signed-in person's rota name (Roster column A). */
			rota: string | null;
			role: import('#lib/server/access.js').Role | null;
			/** Base role plus roles an admin granted in D1 (role_grants); [] when signed out. */
			roles: import('#lib/server/access.js').AnyRole[];
			/** Signed in with "This is a shared computer" (12 hours at most, no passkey offer). */
			shared: boolean;
			/** A guardian looking at a linked child's hub: `key` goes to the audit log, `name` is
			 *  the guardian's. null = looking at their own hub. */
			actor?: { key: string; name: string } | null;
			/** A guardian's live linked children (rota names): the switcher. [] for anyone else. */
			children?: string[];
			/** Signed in only as a guardian: no hub of their own to go back to. */
			guardianOnly?: boolean;
			/** On the Roster with status On rota. False for church staff and editors off the rota
			 *  (role 'guest') and for a Setup C10 coordinator not on the rota just now. */
			onRota: boolean;
			/** The chosen look from the `theme` cookie; null = follow the device. */
			theme?: 'light' | 'dark' | null;
			text?: 'compact' | 'large' | null;
		}
		interface PageData {
			/** The hub's address (PUBLIC_ORIGIN), from the root layout. */
			origin?: string;
			/** The realtime sidecar's wss address (REALTIME_URL). */
			realtimeUrl?: string;
			/** The chosen look (cookie `theme`); null or absent follows the device. */
			theme?: 'light' | 'dark' | null;
			text?: 'compact' | 'large' | null;
			/** Signed-in roles (team and admin layouts); drives what navigation shows. */
			myRoles?: import('#lib/capabilities.js').AnyRole[];
			/**
			 * Team focus (team layout; null or absent while the hub setting teamFocus is off): the person's
			 * "Show everything" and whether their Creative team membership has Sundays. docs/TEAMS-PLAN.md.
			 */
			focus?: { on: boolean; showEverything: boolean; creativeSundays: boolean } | null;
			/** This Sunday from the rota copy (root +layout.server.ts). */
			sunday?: import('#lib/content/hub.js').SundayCard;
		}
		// interface PageState {}
	}
	namespace Cloudflare {
		// Secrets set with `wrangler secret put`, so `wrangler types` cannot see them.
		interface Env {
			SHEET_SECRET: string;
			NOTIFY_SECRET: string;
			/** Apps Script web app /exec URL; unset means fixtures/snapshot.json. */
			SHEET_URL?: string;
			/** Signs Better Auth sessions and tokens (1Password: "Crestview Media hub"). */
			BETTER_AUTH_SECRET: string;
			/** Emails that get the admin role (comma separated). A secret: emails stay out of the repo. */
			ADMIN_EMAILS?: string;
			/** Signs the one-tap /go email links (go-links.ts). Unset = the links are switched off. */
			LINK_SECRET?: string;
			/** "on" switches the in-app check-in, training and problem pages on (forms.ts). Unset = off. */
			FORMS_IN_APP?: string;
			/**
			 * The hub's own mail sender (mail.ts, docs/REFERENCE.md "Hub mail", docs/SWITCH.md "Hub mail").
			 * MAIL_API_KEY and MAIL_FROM both set = the mail service (Resend's API); MAIL_RELAY "on" = the
			 * script's sendTeamMail when no service is set. Neither = no sender, no request. Never logged.
			 */
			MAIL_API_KEY?: string;
			MAIL_FROM?: string;
			MAIL_RELAY?: string;
			MAIL_REPLY_TO?: string;
			/** One address: test mode, every hub email goes there only. Set but invalid = no hub sender. */
			MAIL_TEST_TO?: string;
			/** "on": the hub sends the sign-in email / the enquiry email itself (needs a sender). Off = the script. */
			MAIL_SIGNIN?: string;
			MAIL_ENQUIRY?: string;
			/** "on" switches the booth "I'm here" check-in on (arrivals.ts). Unset = off. */
			ARRIVALS?: string;
			/** Stream report: YouTube Data API key and channel id (stream-sources.ts). Either unset = off. */
			YOUTUBE_API_KEY?: string;
			YOUTUBE_CHANNEL_ID?: string;
			/** Away dates saved in the hub first, then sent to the Sheet. On only when exactly "on". */
			AWAY_HUB?: string;
			/** The Creative rota lives in the hub (creative-rota.ts, docs/SWITCH.md). On only when exactly "on". */
			CREATIVE_IN_HUB?: string;
			/** The AV rota lives in the hub (av-rota.ts). Not created until the cutover. */
			AV_IN_HUB?: string;
			/** The pull fetches the Sheet again even with both rotas in the hub (sync.ts `pullBase`). Unset = never. On only when exactly "on". */
			SHEET_PULL?: string;
			/** The shoot-week email and Creative leader alerts (creative-mail.ts). On only when exactly "on". */
			CREATIVE_EMAILS?: string;
			/** The Friday reminder sent by the hub (friday-mail.ts). On only when exactly "on". */
			MAIL_FRIDAY?: string;
			/** Member emails (docs/EMAIL-PLAN.md). Each on only when exactly "on". */
			MAIL_ROTA?: string;
			MAIL_COVER?: string;
			MAIL_WEEK?: string;
			MAIL_SPECIAL?: string;
			MAIL_NEWS?: string;
			MAIL_ACADEMY?: string;
			MAIL_MEETINGS?: string;
			MAIL_DIGEST?: string;
			MAIL_GEAR?: string;
			MAIL_SHOOTS?: string;
			MAIL_EVENTS?: string;
			MAIL_WELCOME?: string;
			MAIL_LEADERS?: string;
			MAIL_ALERTS?: string;
			MAIL_DATES?: string;
			MAIL_POSTER?: string;
			MAIL_AWAY?: string;
			MAIL_YEAR?: string;
			/** "on" puts the Cloudflare Web Analytics beacon on the public pages (web-analytics.ts). Unset = off. */
			WEB_ANALYTICS?: string;
			/** Turnstile on /try and /sign-in (turnstile.ts, 1Password "Crestview Media hub - Turnstile keys"). Either unset = off. */
			TURNSTILE_SITE_KEY?: string;
			TURNSTILE_SECRET?: string;
			/** API.Bible key: set, the daily verse shows in the NIV (bible-api.ts). Unset = the list. */
			BIBLE_API_KEY?: string;
			/** Giphy API key for GIF search in chat (giphy.ts, docs/SWITCH.md "GIF search"). Unset = no search. */
			GIPHY_API_KEY?: string;
			/** Cloudflare Realtime SFU app `crestview-media-hub-voice` (voice rooms in chat,
			 * server/chat-voice.ts). Both set AND the Hub setting chatVoice on = voice. Never sent to a
			 * browser, printed or logged. */
			REALTIME_SFU_APP_ID?: string;
			REALTIME_SFU_TOKEN?: string;
			/** Subsplash API credentials from the church's Subsplash account manager (subsplash.ts,
			 * docs/SWITCH.md "Subsplash feed"). Both set AND the Hub setting on = /watch shows the
			 * latest sermons. Unset = off. The names follow the API reference once it is read. */
			SUBSPLASH_CLIENT_ID?: string;
			SUBSPLASH_CLIENT_SECRET?: string;
			/** The Subsplash webhook's signing secret (subsplash-webhook.ts). Unset = /api/subsplash is a 404. */
			SUBSPLASH_WEBHOOK_SECRET?: string;
			/**
			 * Planning Center Services personal access token (planning-center.ts, docs/REFERENCE.md "Planning
			 * Center", docs/OWNERSHIP.md). Both set and the admin switch on = plans are read. Unset = off.
			 */
			PCO_APP_ID?: string;
			PCO_SECRET?: string;
			/** The Planning Center webhook subscription's authenticity secret. Unset = /api/pco is a 404. */
			PCO_WEBHOOK_SECRET?: string;
			/** Svix signing secret of the Resend inbound webhook (worship-inbound.ts). Unset = /api/worship-inbound is a 404. */
			RESEND_INBOUND_SECRET?: string;
			/** Svix signing secret of the Resend bounce and complaint webhook (mail-events.ts). Unset = /api/mail-events is a 404. */
			MAIL_EVENTS_SECRET?: string;
			/** The planner's address(es) the inbound route accepts (a secret: never in the repo). */
			WORSHIP_INBOUND_FROM?: string;
			/** Optional Resend key for fetching received attachments; else MAIL_API_KEY is used. */
			RESEND_INBOUND_KEY?: string;
			/** Bearer token for the desktop companion feed (/api/companion). Unset = the feed is a 401. */
			COMPANION_TOKEN?: string;
			/** The rota name the companion feed answers for (a secret: names stay out of the repo). */
			COMPANION_MEMBER?: string;
			// AI (docs/SWITCH.md). The Workers AI binding `AI` is in wrangler.jsonc since 2026-12-02
			// for the worship order reader (worship-ai.ts), so its type is in the generated
			// worker-configuration.d.ts. Every AI feature also needs its own admin switch, all off by
			// default: the binding alone switches nothing on.
			/** Claude API key, for "Ask the hub" and reading pictures. */
			ANTHROPIC_API_KEY?: string;
			/** "on" uses a fake provider, in local development only. */
			SEARCH_AI_FAKE?: string;
			/** Web push (docs/REFERENCE.md "Install and push"). Both unset = notifications to phones are off. */
			VAPID_PUBLIC_KEY?: string;
			VAPID_PRIVATE_KEY?: string;
			/** Optional "mailto:..." for the push services; PUBLIC_ORIGIN when unset. */
			VAPID_SUBJECT?: string;
		}
	}
	interface Window {
		/** The launch screen's meter and hand-off (src/app.html, DESIGN.md "Launch screen"). */
		cvLaunch?: { step(progress: number): void; done(): void };
	}
}

export {};
