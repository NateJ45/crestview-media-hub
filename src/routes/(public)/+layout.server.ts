// The public pages' extra facts: whether the privacy page is published (by a person), so the
// footer and the sign-in page link to it only then (one small D1 read; it never throws), and
// the Turnstile site key for the two forms that can cause an email (null = the check is off).
import { env } from 'cloudflare:workers';
import { privacyIsLive } from '#lib/server/privacy.js';
import { turnstileSiteKey } from '#lib/server/turnstile.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async () => ({
	privacyLive: await privacyIsLive(env.DB),
	turnstileKey: turnstileSiteKey(env)
});
