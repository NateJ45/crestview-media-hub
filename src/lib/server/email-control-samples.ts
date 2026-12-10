// One email as the leaders' preview and test draw it: placeholder people, with the leaders' words and
// picture on it (docs/REFERENCE.md "Email controls").
import { controlOf, type ControlKey, type Words } from '#lib/email-controls.js';
import { publishedShare, publishedWords } from './email-controls.js';
import { builtInHero, libraryHero } from './email-hero.js';
import { sampleMail } from './email-samples.js';
import type { Mail } from './mail.js';

export async function controlSample(
	db: D1Database,
	key: ControlKey,
	to: string,
	origin: string,
	/** The words to draw; left out, the published ones. */
	words?: Words | null
): Promise<Mail> {
	const own = words === undefined ? await publishedWords(db, key) : words;
	return sampleMail(controlOf(key).sample, to, origin, new Date(), `${origin}/go/stop/sample`, {
		words: own,
		// The leaders' picture, else the email's own built-in one (the same the real send uses).
		hero: (await libraryHero(db, origin, own?.hero ?? '')) ?? (await builtInHero(db, origin, key)),
		share: await publishedShare(db)
	});
}
