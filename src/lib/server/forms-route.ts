// Shared by the three in-app form routes: when FORMS_IN_APP is not "on" they do not exist.
import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { formsInApp } from './forms.js';

export function requireFormsOn(): void {
	if (!formsInApp(env)) error(404, 'Not found');
}

/** The three Google Forms the in-app pages stand in for (each page's quiet fallback). */
export function formsDeps() {
	return { db: env.DB, sheet: env };
}
