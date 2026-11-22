// No-JavaScript path for the Appearance choice: sets the `theme` cookie, then goes back to a
// same-origin page. With JavaScript, ThemeChoice sets the cookie itself and never posts here.
import { redirect } from '@sveltejs/kit';
import { THEME_COOKIE, THEME_MAX_AGE, parseTheme, safeNext } from '#lib/theme.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, cookies }) => {
	const form = await request.formData();
	const theme = parseTheme(String(form.get('theme') ?? ''));
	if (theme) {
		cookies.set(THEME_COOKIE, theme, {
			path: '/',
			httpOnly: false,
			sameSite: 'lax',
			maxAge: THEME_MAX_AGE
		});
	} else {
		cookies.delete(THEME_COOKIE, { path: '/' });
	}
	redirect(303, safeNext(String(form.get('next') ?? '')));
};
