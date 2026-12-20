// Service templates (docs/REFERENCE.md "Making services", migration 0247), and the door the service
// actions come through: `callAction` hands every action here that the rota and the catalogue do not
// answer. A template holds a name, times, a place, numbers and an order's items: never a person.
import type { Action, ActionResult } from '#lib/rota-types.js';
import { itemsToCopy } from '#lib/service-order-edit.js';
import { checkServiceItems } from '#lib/service-order.js';
import { specialList, specialPlace, TIME, timesOf } from './av-rota.js';
import { loadCatalog, type Ctx } from './catalog.js';
import { todayIso } from './db.js';
import { clearService, deleteService, setServiceTitle, undoServiceAct } from './service-acts.js';
import { changeService, undoServiceChange } from './service-change.js';

const ok = (): ActionResult => ({ ok: true, version: 'hub' });
const invalid = (message: string): ActionResult => ({ ok: false, reason: 'invalid', message });

const TEMPLATES_MAX = 40;

async function saveTemplate(
	c: Ctx,
	a: Extract<Action, { action: 'saveServiceTemplate' }>
): Promise<ActionResult> {
	const name = String(a.name ?? '').trim();
	if (!name || name.length > 40 || name.includes(','))
		return invalid('A name with no comma, please.');
	if (a.type !== 'trad' && a.type !== 'cont') return invalid('Pick a service type from the list.');
	const times = timesOf(a.times);
	if (times.length > 4 || times.some((t) => !TIME.test(t)))
		return invalid('A time reads like 7 pm or 8:30 pm.');
	const place = await specialPlace(c.db, a);
	if (typeof place === 'string') return invalid(place);
	const list = await specialList(c.db, a.type, a.counts ?? {}, todayIso(new Date(c.at)));
	if (typeof list === 'string') return invalid(list);
	const items = checkServiceItems(itemsToCopy(a.items));
	if (!items.ok) return invalid(items.message);
	const { results } = await c.db
		.prepare(`SELECT name FROM service_templates WHERE retired_at IS NULL`)
		.all<{ name: string }>();
	if (results.some((r) => r.name.toLowerCase() === name.toLowerCase()))
		return invalid('There is already a template with that name.');
	if (results.length >= TEMPLATES_MAX)
		return invalid('That is a lot of templates. Take one off first.');
	await c.db
		.prepare(
			`INSERT INTO service_templates (id, name, type, times, place_id, place_other, counts, items,
			   changed_at, changed_by) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`
		)
		.bind(
			`tpl${crypto.randomUUID().replaceAll('-', '').slice(0, 10)}`,
			name,
			a.type,
			times.join(', '),
			place.id,
			place.other,
			JSON.stringify(Object.fromEntries(list.map((x) => [x.job, x.need]))),
			JSON.stringify(items.items),
			c.at,
			c.by
		)
		.run();
	return ok();
}

/** Off the list, or back on it; never deleted. */
async function retireTemplate(
	c: Ctx,
	a: Extract<Action, { action: 'retireServiceTemplate' }>
): Promise<ActionResult> {
	const r = await c.db
		.prepare(
			`UPDATE service_templates SET retired_at = ?2, version = version + 1, changed_at = ?3,
			   changed_by = ?4 WHERE id = ?1`
		)
		.bind(a.id, a.retired ? c.at : null, c.at, c.by)
		.run();
	return r.meta.changes
		? ok()
		: { ok: false, reason: 'not_found', message: 'That template is not in the hub.' };
}

/** The answer to a service action, or null for any other. Never throws. */
export async function hubServiceAction(
	db: D1Database,
	a: Action,
	now = new Date()
): Promise<ActionResult | null> {
	const c: Ctx = { db, at: now.toISOString(), by: a.by };
	try {
		switch (a.action) {
			case 'changeService':
			case 'undoServiceChange': {
				const r =
					a.action === 'changeService'
						? await changeService(c, a)
						: await undoServiceChange(c, a.id);
				// The rest of this request reads the new times and numbers.
				if (r.ok) await loadCatalog(db);
				return r;
			}
			case 'setServiceTitle':
			case 'clearService':
			case 'deleteService':
			case 'undoServiceAct': {
				const r =
					a.action === 'setServiceTitle'
						? await setServiceTitle(c, a)
						: a.action === 'clearService'
							? await clearService(c, a)
							: a.action === 'deleteService'
								? await deleteService(c, a)
								: await undoServiceAct(c, a.id);
				if (r.ok) await loadCatalog(db);
				return r;
			}
			case 'saveServiceTemplate':
				return await saveTemplate(c, a);
			case 'retireServiceTemplate':
				return await retireTemplate(c, a);
			default:
				return null;
		}
	} catch (e) {
		console.error('[service] write failed', (e as Error).message);
		return { ok: false, reason: 'error', message: 'The hub could not save that.' };
	}
}
