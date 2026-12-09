// Shared by the three in-app form routes: when FORMS_IN_APP is not "on" they do not exist.
import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { formsInApp } from './forms.js';
import { requestPull } from './sync.js';

export function requireFormsOn(): void {
	if (!formsInApp(env)) error(404, 'Not found');
}

/** What the three in-app form routes hand to sendForm. */
export function formsDeps() {
	return { db: env.DB, sheet: env, refresh: () => requestPull(env, true, 'form') };
}
