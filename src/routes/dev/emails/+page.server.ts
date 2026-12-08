// Dev-only gallery of every hub email (docs/REFERENCE.md "Hub mail"): each one
// in a frame at desktop (600px) and phone (375px) width. Dark mode follows the browser's own
// setting; scripts/email-shots.mjs takes the light and dark screenshots. A 404 outside `vite dev`.
import { dev } from '$app/env';
import { error } from '@sveltejs/kit';
import { SAMPLE_KINDS, SAMPLE_WORDS } from '#lib/server/email-samples.js';

export function load() {
	if (!dev) error(404, 'Not found');
	return { kinds: SAMPLE_KINDS.map((k) => ({ kind: k, words: SAMPLE_WORDS[k] })) };
}
