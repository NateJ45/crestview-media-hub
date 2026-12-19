// The leaders' part of the Gear page (step 11: /admin/gear moved onto /my/gear, which the team
// reads). `gearLeaderData` answers null for anyone without gear.manage, so the private notes, the
// archived list, the guides list and the picture library are left out of the page data on the
// server. The save, archive and unarchive actions re-check gear.manage themselves (a layout guard
// does not cover an action); the old address keeps exporting them for a tab left open on the old
// build. Nothing here goes to the Sheet or emails anyone. Archive, never delete.
import { env } from 'cloudflare:workers';
import { fail, type RequestEvent } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { parsePortsJson } from '#lib/gear-ports.js';
import type { GearItem } from '#lib/gear.js';
import { createGear, gearPhotos, listGearPrivate, setGearArchived, updateGear } from './gear.js';
import { portStamps, portsForMany, savePorts } from './gear-ports.js';
import { requireCan } from './guards.js';
import { listMedia } from './media.js';
import { listPages } from './wiki.js';

/**
 * What only a gear leader gets: each live item's private notes, the archived items (with their
 * pictures), ports and their stamps, the guides to link and the library pictures to pick from.
 * `items` is the live list the page already read (the ports are for those ids).
 */
export async function gearLeaderData(locals: App.Locals, items: GearItem[]) {
	if (!can(locals.roles, 'gear.manage')) return null;
	const ids = items.map((i) => i.id);
	const [priv, archived, pages, library, ports, stamps] = await Promise.all([
		listGearPrivate(env.DB),
		listGearPrivate(env.DB, { archived: true }),
		listPages(env.DB),
		listMedia(env.DB, { kind: 'image' }),
		portsForMany(env.DB, ids),
		portStamps(env.DB, ids)
	]);
	return {
		/** Private notes by live item id (the form's Notes box). */
		notes: Object.fromEntries(priv.map((i) => [i.id, i.notes])),
		archived,
		archivedPhotos: await gearPhotos(env.DB, archived),
		ports,
		portStamps: stamps,
		/** Library pictures to pick a gear photo from (a name and a description, never a person). */
		library: library.slice(0, 200).map((m) => ({ id: m.id, name: m.name, alt: m.alt })),
		guides: pages
			.map((p) => ({ slug: p.slug, title: p.title }))
			.sort((a, b) => a.title.localeCompare(b.title))
	};
}

/** The links editor posts its list as JSON; anything that is not a list is refused by the check. */
function parseLinksField(text: string): unknown {
	if (!text) return [];
	try {
		return JSON.parse(text);
	} catch {
		return 'bad';
	}
}

const GONE = 'That item is not there any more. Reload the page.';

export async function gearSave({ request, locals, url }: RequestEvent) {
	const { rota } = requireCan(locals, 'gear.manage', url);
	const f = await request.formData();
	const field = (k: string) => String(f.get(k) ?? '');
	const input = {
		name: field('name'),
		kind: field('kind'),
		job: field('job'),
		room: field('room'),
		purpose: field('purpose'),
		guides: f.getAll('guides').map(String),
		photo: field('photo'),
		model: field('model'),
		panel: field('panel'),
		links: parseLinksField(field('links')),
		installedYear: field('installedYear'),
		state: field('state'),
		notes: field('notes')
	};
	const id = field('id');
	const r = id ? await updateGear(env.DB, rota, id, input) : await createGear(env.DB, rota, input);
	if (r.ok) {
		// The ports ride along with the item: its whole list, guarded by the stamp the form loaded.
		const raw = f.get('ports');
		if (raw !== null) {
			const w = await savePorts(
				env.DB,
				rota,
				r.id,
				parsePortsJson(String(raw)),
				field('portsStamp')
			);
			if (!w.ok)
				return fail('stale' in w ? 409 : 400, {
					problems: {
						ports:
							'problem' in w
								? w.problem
								: 'stale' in w
									? 'The ports were changed by someone else. Reload the page and try again.'
									: GONE
					}
				});
		}
		return { message: id ? `Saved ${input.name}.` : `Added ${input.name}.` };
	}
	if ('missing' in r) return fail(404, { message: GONE });
	return fail(400, { problems: r.problems });
}

export async function gearArchive({ request, locals, url }: RequestEvent) {
	const { rota } = requireCan(locals, 'gear.manage', url);
	const id = String((await request.formData()).get('id') ?? '');
	return (await setGearArchived(env.DB, rota, id, true))
		? { message: 'Archived. It is in the Archived view if you need it back.' }
		: fail(404, { message: GONE });
}

export async function gearUnarchive({ request, locals, url }: RequestEvent) {
	const { rota } = requireCan(locals, 'gear.manage', url);
	const id = String((await request.formData()).get('id') ?? '');
	return (await setGearArchived(env.DB, rota, id, false))
		? { message: 'Back on the list.' }
		: fail(404, { message: GONE });
}

/** The leaders' actions: on /my/gear, and on /admin/gear for a tab left open on the old build. */
export const gearManageActions = { save: gearSave, archive: gearArchive, unarchive: gearUnarchive };
