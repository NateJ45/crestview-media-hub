// Device ports for the booth map: shapes, checks and the quick fillers, shared by the server and
// the pages. Pure, no bindings (docs/BOOTH-MAP-PLAN.md "Phase 3"). A port is a name, a direction
// and a signal kind on one gear item. There are on purpose no fields for serial numbers,
// addresses, passwords or prices.
import { LINE_KINDS, isMapPartId, portKey, type GearPort, type LineKind } from './gear-map.js';

export { portKey };

export const PORT_DIRS = ['in', 'out', 'both'] as const satisfies readonly GearPort['dir'][];
export type PortDir = GearPort['dir'];
export const PORT_DIR_WORDS: Record<PortDir, string> = { in: 'In', out: 'Out', both: 'In and out' };

export const PORT_LIMITS = { name: 30, perItem: 64 };

/** A port as a person edits it. The id is made on the page for a new one and kept after. */
export type PortInput = GearPort;

const oneLine = (s: unknown) =>
	String(s ?? '')
		// eslint-disable-next-line no-control-regex
		.replace(/[\u0000-\u001f\u007f]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

/** Network addresses and long digit runs have no place in a port name (the Gear rule). */
const looksPrivate = (s: string) => /\b\d{1,3}(\.\d{1,3}){3}\b/.test(s) || /\d{8,}/.test(s);

export function cleanPorts(
	raw: unknown
): { ok: true; value: PortInput[] } | { ok: false; problem: string } {
	if (!Array.isArray(raw)) return { ok: false, problem: 'The ports could not be read.' };
	if (raw.length > PORT_LIMITS.perItem)
		return { ok: false, problem: `Up to ${PORT_LIMITS.perItem} ports on one item.` };
	const out: PortInput[] = [];
	const ids = new Set<string>();
	const names = new Set<string>();
	for (const r of raw as Record<string, unknown>[]) {
		const name = oneLine(r?.name);
		const id = String(r?.id ?? '');
		const dir = r?.dir as PortDir;
		const kind = r?.kind as LineKind;
		if (!name) return { ok: false, problem: 'Give every port a name.' };
		if (name.length > PORT_LIMITS.name)
			return { ok: false, problem: `Port names are up to ${PORT_LIMITS.name} characters.` };
		if (looksPrivate(name))
			return {
				ok: false,
				problem: 'Port names are names only, never network addresses or long numbers.'
			};
		if (!isMapPartId(id) || ids.has(id) || !PORT_DIRS.includes(dir) || !LINE_KINDS.includes(kind))
			return { ok: false, problem: 'One of the ports is not valid. Reload and try again.' };
		const k = `${portKey(name)}|${dir}`;
		if (names.has(k)) return { ok: false, problem: `Two ports are named "${name}".` };
		ids.add(id);
		names.add(k);
		out.push({ id, name, dir, kind });
	}
	return { ok: true, value: out };
}

export function parsePortsJson(text: string): unknown {
	try {
		return JSON.parse(text);
	} catch {
		return null;
	}
}

/** "Add 1 to N": `count` ports named "<prefix> 1" and so on, all the same way in and kind. */
export function numberedPorts(
	prefix: string,
	count: number,
	dir: PortDir,
	kind: LineKind,
	newId: () => string,
	start = 1
): PortInput[] {
	const p = oneLine(prefix);
	const n = Math.max(0, Math.min(PORT_LIMITS.perItem, Math.floor(count) || 0));
	return Array.from({ length: n }, (_, i) => ({
		id: newId(),
		name: p ? `${p} ${start + i}` : String(start + i),
		dir,
		kind
	}));
}

/** Copy another item's ports as the starting point (the template): new ids, same names. */
export const copyPorts = (from: GearPort[], newId: () => string): PortInput[] =>
	from.map((p) => ({ id: newId(), name: p.name, dir: p.dir, kind: p.kind }));

/** "16 in, 8 out" (a port in both ways counts on each side). */
export function portSummary(ports: Pick<GearPort, 'dir'>[]): string {
	const ins = ports.filter((p) => p.dir !== 'out').length;
	const outs = ports.filter((p) => p.dir !== 'in').length;
	return [ins ? `${ins} in` : '', outs ? `${outs} out` : ''].filter(Boolean).join(', ');
}
