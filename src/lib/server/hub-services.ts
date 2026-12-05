// Service switches, the D1 side (README "Hub integrations"). `service_switches` holds one row per
// outside service; a missing row reads as off. Only `setService` writes (audited), reached from
// /admin/setup/integrations with integrations.manage. Nothing here talks to an outside service.
import { HUB_SERVICES, isServiceKey, type ServiceKey } from '#lib/hub-services.js';
import { audit } from './db.js';

export interface ServiceRow {
	key: ServiceKey;
	name: string;
	what: string;
	secrets: readonly string[];
	enabled: boolean;
	updatedBy: string | null;
	updatedAt: string | null;
}

interface Row {
	key: string;
	enabled: number;
	updated_by: string | null;
	updated_at: string | null;
}

async function rows(db: D1Database): Promise<Row[]> {
	const { results } = await db
		.prepare('SELECT * FROM service_switches')
		.all<Row>()
		.catch(() => ({ results: [] as Row[] }));
	return results;
}

/** Every service in order, off unless switched on. Never throws. */
export async function listServices(db: D1Database): Promise<ServiceRow[]> {
	const found = await rows(db);
	return HUB_SERVICES.map((s) => {
		const r = found.find((x) => x.key === s.key);
		return {
			...s,
			enabled: r?.enabled === 1,
			updatedBy: r?.updated_by ?? null,
			updatedAt: r?.updated_at ?? null
		};
	});
}

/** The keys switched on now. Never throws. */
export async function servicesOn(db: D1Database): Promise<Set<ServiceKey>> {
	const found = await rows(db);
	return new Set(
		found.filter((r) => r.enabled === 1 && isServiceKey(r.key)).map((r) => r.key as ServiceKey)
	);
}

export async function serviceOn(db: D1Database, key: ServiceKey): Promise<boolean> {
	return (await servicesOn(db)).has(key);
}

/** Switch one service on or off (audited by key only). */
export async function setService(
	db: D1Database,
	key: ServiceKey,
	on: boolean,
	by: string,
	now = new Date()
): Promise<void> {
	if (!isServiceKey(key)) throw new Error('not a service');
	await db
		.prepare(
			`INSERT INTO service_switches (key, enabled, updated_by, updated_at) VALUES (?1, ?2, ?3, ?4)
			 ON CONFLICT (key) DO UPDATE SET enabled = ?2, updated_by = ?3, updated_at = ?4`
		)
		.bind(key, on ? 1 : 0, by, now.toISOString())
		.run();
	await audit(db, by, 'service.switch', { key, on });
}
