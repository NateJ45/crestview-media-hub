// Dev-only: one email as the mail app gets it, with placeholder data (src/lib/server/email-samples.ts).
// `?text=1` gives the plain-text twin. A 404 anywhere that is not `vite dev`.
import { dev } from '$app/env';
import { error } from '@sveltejs/kit';
import { isSampleKind, sampleMail } from '#lib/server/email-samples.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params, url }) => {
	if (!dev || !isSampleKind(params.kind)) error(404, 'Not found');
	const mail = sampleMail(
		params.kind,
		'sam@example.org',
		url.origin,
		new Date(),
		`${url.origin}/go/stop/sample`
	);
	const text = url.searchParams.get('text') === '1';
	return new Response(text ? mail.text : mail.html, {
		headers: {
			'content-type': text ? 'text/plain; charset=utf-8' : 'text/html; charset=utf-8',
			'cache-control': 'no-store'
		}
	});
};
