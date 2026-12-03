// The "Speak a search" switch (Switches, Search). Off until an admin turns it on (search.ai);
// it stores one word in search_settings and nothing else. Nothing about speech ever reaches
// the server: the browser fills the box and the search runs as if it were typed.
import { audit } from '../db.js';
import { isVoiceOn, VOICE_KEY } from '#lib/search/voice.js';

export async function voiceOn(db: D1Database): Promise<boolean> {
	const row = await db
		.prepare(`SELECT value FROM search_settings WHERE key = ?1`)
		.bind(VOICE_KEY)
		.first<{ value: string }>();
	return isVoiceOn(row?.value);
}

export async function setVoice(
	db: D1Database,
	on: boolean,
	by: string,
	now = new Date()
): Promise<void> {
	await db
		.prepare(
			`INSERT INTO search_settings (key, value, updated_by, updated_at) VALUES (?1, ?2, ?3, ?4)
			 ON CONFLICT (key) DO UPDATE SET value = ?2, updated_by = ?3, updated_at = ?4`
		)
		.bind(VOICE_KEY, on ? 'on' : 'off', by, now.toISOString())
		.run();
	await audit(db, by, 'search-voice', { on });
}
