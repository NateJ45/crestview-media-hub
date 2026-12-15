// Which look a page wears (DESIGN.md "Theme"). The signed-in app (/my, /admin, the Academy,
// guides, search, worship, the live pages) wears the hub look: html[data-look='app'], whose
// tokens live in app.css after the base ones. The public pages (home, /creative, /watch, /learn,
// /try, sign in, /go, previews, the error page) keep the base tokens, their own warmer look.
// The first paint gets it from hooks.server.ts (applyLookToHtml); the root layout keeps it right
// on every client-side navigation (setLook).

export type Look = 'app' | 'public';

// `/dev` is the component gallery (dev server only): it shows the kit as the hub wears it.
const APP_ROUTES = ['/(admin)', '/(team)', '/worship-team', '/live', '/booth', '/dev'];

/**
 * From a SvelteKit route id (`page.route.id`, `event.route.id`); null = not found = public. An
 * error outside `(team)` is drawn by the root error page, in the public frame, so it wears the
 * public look (`(team)` has its own error page inside the app frame).
 */
export function lookFor(routeId: string | null | undefined, error = false): Look {
	if (!routeId) return 'public';
	if (error && !routeId.startsWith('/(team)')) return 'public';
	return APP_ROUTES.some((r) => routeId === r || routeId.startsWith(`${r}/`)) ? 'app' : 'public';
}

/** The phone's browser bar colour (meta theme-color) per look and theme: the colour at the top of
 *  the screen (the hub's quiet frame wears the page surface). */
export const BAR: Record<Look, { light: string; dark: string }> = {
	app: { light: '#f6f7f9', dark: '#121211' },
	public: { light: '#032868', dark: '#0d1d3d' }
};

const FONT_PRELOAD =
	'<link rel="preload" href="/fonts/geist-variable.woff2" as="font" type="font/woff2" crossorigin="anonymous" />';

/**
 * Server side: `%look.attr%` in src/app.html becomes ` data-look="app"` (or nothing), the
 * theme-color metas take the look's bar colours, and the app's face is preloaded. Pass the
 * same look to applyThemeToHtml, which swaps the metas when a theme is forced.
 */
export function applyLookToHtml(html: string, look: Look): string {
	// The server cannot know the status before rendering: a page drawn in the public frame (the
	// root error page) says so with `data-frame="public"` on PublicShell, and wins.
	if (look === 'app' && html.includes('data-frame="public"')) look = 'public';
	let out = html.replace('%look.attr%', look === 'app' ? ' data-look="app"' : '');
	const bar = BAR[look];
	out = out
		.replace(
			/(<meta name="theme-color" content=")#[0-9a-fA-F]{6}(" media="\(prefers-color-scheme: light\)")/,
			`$1${bar.light}$2`
		)
		.replace(
			/(<meta name="theme-color" content=")#[0-9a-fA-F]{6}(" media="\(prefers-color-scheme: dark\)")/,
			`$1${bar.dark}$2`
		);
	if (look === 'app')
		out = out.replace('<link rel="manifest"', `${FONT_PRELOAD}\n\t\t<link rel="manifest"`);
	return out;
}

/** Client side, after each navigation: the attribute and the browser bar colour. */
export function setLook(look: Look): void {
	const root = document.documentElement;
	if (look === 'app') {
		if (root.dataset.look !== 'app') root.dataset.look = 'app';
	} else if (root.hasAttribute('data-look')) root.removeAttribute('data-look');
	const bar = BAR[look];
	const forced = root.getAttribute('data-theme');
	for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
		const media = meta.getAttribute('media') ?? '';
		const mode = forced ?? (media.includes('dark') ? 'dark' : 'light');
		meta.content = mode === 'dark' ? bar.dark : bar.light;
	}
}
