// Loads Cloudflare's Turnstile script once, on demand (docs/REFERENCE.md "Bot check (Turnstile)"). Only the
// Turnstile component calls it, and only when one of the two protected forms is on screen and
// in use, so no other page ever fetches it. Resolves null when it cannot load (blocked, offline):
// the form still posts and the server answers with its calm "try again" words.

export interface TurnstileApi {
	render(el: HTMLElement, options: Record<string, unknown>): string | undefined;
	reset(id: string): void;
	remove(id: string): void;
	getResponse(id: string): string | undefined;
}

declare global {
	interface Window {
		turnstile?: TurnstileApi;
		__cvTurnstileLoaded?: () => void;
	}
}

const SRC =
	'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__cvTurnstileLoaded';
let loading: Promise<TurnstileApi | null> | null = null;

export function loadTurnstile(): Promise<TurnstileApi | null> {
	if (typeof window === 'undefined') return Promise.resolve(null);
	if (window.turnstile) return Promise.resolve(window.turnstile);
	loading ??= new Promise((resolve) => {
		const done = (api: TurnstileApi | null) => {
			if (!api) loading = null; // a later form use may try again
			resolve(api);
		};
		window.__cvTurnstileLoaded = () => done(window.turnstile ?? null);
		const s = document.createElement('script');
		s.src = SRC;
		s.async = true;
		s.onerror = () => done(null);
		document.head.appendChild(s);
	});
	return loading;
}

/**
 * Said beside a protected form when Cloudflare's check could not finish on this device (seen on
 * Chrome for Android): nothing was sent, and the next press tries again.
 */
export const CHECK_STUCK =
	"Cloudflare's check that you're a person didn't finish, so nothing was sent. Its box is now above the button: once it shows a tick, press the button again.";

/** What a form needs from its Turnstile component. */
export interface TurnstileHandle {
	active(): boolean;
	ready(): Promise<string | null>;
	reset(): void;
	/** The last wait ended without a token and without Cloudflare asking for a tick. */
	failed?(): boolean;
}

/**
 * A busyEnhance `before` for a protected form: when the check is on and the token is not in
 * the form yet, hold the post, wait for the widget, then send it once. If the widget fails the
 * post still goes (once), and the server gives its calm words; it never loops.
 */
export function waitForCheck(
	get: () => TurnstileHandle | undefined,
	waiting: (on: boolean) => void
): (input: {
	formData: FormData;
	formElement: HTMLFormElement;
	submitter: HTMLElement | null;
	cancel(): void;
}) => void {
	let waited = false;
	return (input) => {
		const ts = get();
		if (!ts?.active() || waited || input.formData.get('cf-turnstile-response')) {
			waited = false;
			return;
		}
		input.cancel();
		waited = true;
		waiting(true);
		void ts.ready().then((token) => {
			waiting(false);
			// The check never finished: a post without its token is only refused, so send nothing and
			// let the form say why (CHECK_STUCK). The next press starts a fresh wait.
			if (!token && ts.failed?.()) {
				waited = false;
				return;
			}
			const by = input.submitter;
			input.formElement.requestSubmit(
				by instanceof HTMLButtonElement && by.type === 'submit' ? by : undefined
			);
		});
	};
}
