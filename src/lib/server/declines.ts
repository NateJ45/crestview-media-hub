// The jobs a volunteer gave up through "I can't make it" in the hub (migration 0019). Kept
// apart from requests.ts so team-actions can record them without an import cycle.
import { TOLD } from '#lib/cant-words.js';
import type { SlotKey } from '#lib/rota-types.js';

/** Record the jobs a volunteer gave up (call only after the Sheet said yes). */
export async function recordDeclines(
	db: D1Database,
	person: string,
	serviceId: string,
	slots: SlotKey[],
	suggested: Partial<Record<SlotKey, string>> = {},
	now = new Date().toISOString(),
	/** The leader writing down a "can't" this person gave them (recorded-answers.ts). */
	recordedBy: string | null = null,
	/** The form said the person suggested would be asked (suggested-asks.ts). */
	told = false
): Promise<void> {
	if (!slots.length) return;
	await db.batch(
		slots.map((slot) =>
			db
				.prepare(
					`INSERT INTO declines (id, service_id, slot, person, suggested, at, recorded_by, told)
					 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
				)
				.bind(
					crypto.randomUUID(),
					serviceId,
					slot,
					person,
					suggested[slot] ?? '',
					now,
					recordedBy,
					told ? TOLD : null
				)
		)
	);
}
