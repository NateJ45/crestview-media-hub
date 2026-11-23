// No-JavaScript path for the Text size choice: sets the `text` cookie, then goes back to a
// same-origin page. With JavaScript, TextSizeChoice sets the cookie itself and never posts here.
import { redirect } from '@sveltejs/kit';
import { TEXT_COOKIE, TEXT_MAX_AGE, parseTextSize } from '#lib/text-size.js';
import { safeNext } from '#lib/theme.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, cookies }) => {
	const form = await request.formData();
	const size = parseTextSize(String(form.get('text') ?? ''));
	if (size) {
		cookies.set(TEXT_COOKIE, size, {
			path: '/',
			httpOnly: false,
			sameSite: 'lax',
			maxAge: TEXT_MAX_AGE
		});
	} else {
		cookies.delete(TEXT_COOKIE, { path: '/' });
	}
	redirect(303, safeNext(String(form.get('next') ?? '')));
};
