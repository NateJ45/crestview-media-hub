// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
	}
	namespace Cloudflare {
		// Secrets set with `wrangler secret put`, so `wrangler types` cannot see them.
		interface Env {
			SHEET_SECRET: string;
			NOTIFY_SECRET: string;
			/** Apps Script web app /exec URL; unset means fixtures/snapshot.json. */
			SHEET_URL?: string;
		}
	}
}

export {};
