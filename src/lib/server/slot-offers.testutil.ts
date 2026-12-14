// An offer as the hub stored it before volunteers took places themselves (2026-12-14): old open
// ones still reach the leaders' queue, so the specs write one straight into the table.
import type { memoryD1 } from './d1-sqlite.testutil';

export function offerRow(
	db: ReturnType<typeof memoryD1>,
	person: string,
	at: { serviceId: string; slot: string },
	now: string
): string {
	const id = crypto.randomUUID();
	db.raw
		.prepare(
			`INSERT INTO slot_offers (id, service_id, slot, person, created_at) VALUES (?, ?, ?, ?, ?)`
		)
		.run(id, at.serviceId, at.slot, person, now);
	return id;
}
