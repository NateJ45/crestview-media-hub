// The public pages' one extra fact: whether the privacy page is published (by a person), so the
// footer and the sign-in page link to it only then. One small D1 read; it never throws.
import { env } from 'cloudflare:workers';
import { privacyIsLive } from '#lib/server/privacy.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async () => ({
	privacyLive: await privacyIsLive(env.DB)
});
