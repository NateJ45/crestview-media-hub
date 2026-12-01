// Pure logic for ListEditor (the shared editor for a list of typed items). No DOM here, so
// every rule is unit-tested: move, archive, restore, add, ids and field checks.

export type FieldType = 'text' | 'url' | 'textarea' | 'select' | 'checkbox';

export type ListField = {
	key: string;
	label: string;
	hint?: string;
	type: FieldType;
	options?: { value: string; label: string }[];
	required?: boolean;
	/** Longest text, in characters. */
	max?: number;
};

export type ListItem = { id: string; archived?: boolean; [key: string]: unknown };

/** Problems from the server, by item id then field key. */
export type ListProblems = Record<string, Record<string, string>>;

/** Links may only be these (same rule as public page blocks). */
export function isSafeLink(v: string): boolean {
	const s = v.trim();
	return /^(\/(?!\/)|#|https:\/\/|http:\/\/|mailto:)/i.test(s) && !/\s/.test(s);
}

export function newId(): string {
	return globalThis.crypto.randomUUID();
}

/** Give every item without an id one; existing ids are kept (they are permanent). */
export function assignIds<T extends { id?: string }>(
	items: T[],
	make: () => string = newId
): (T & { id: string })[] {
	return items.map((it) => (it.id ? (it as T & { id: string }) : { ...it, id: make() }));
}

/** A new item at the end (a fresh id if the factory's is missing or already in use). */
export function addItem<T extends ListItem>(items: T[], made: T, make: () => string = newId): T[] {
	const taken = new Set(items.map((i) => i.id));
	const id = made.id && !taken.has(made.id) ? made.id : make();
	return [...items, { ...made, id }];
}

/** Positions (in `items`) of the items that are not archived. */
function liveIndexes(items: ListItem[]): number[] {
	return items.flatMap((it, i) => (it.archived ? [] : [i]));
}

/** Move a live item one place up or down among the live items. Archived items keep their slots. */
export function moveItem<T extends ListItem>(items: T[], id: string, dir: -1 | 1): T[] {
	const live = liveIndexes(items);
	const at = items.findIndex((i) => i.id === id);
	const pos = live.indexOf(at);
	const to = pos + dir;
	if (at < 0 || pos < 0 || to < 0 || to >= live.length) return items;
	const out = items.slice();
	const a = live[pos];
	const b = live[to];
	[out[a], out[b]] = [out[b], out[a]];
	return out;
}

export function canMove(items: ListItem[], id: string, dir: -1 | 1): boolean {
	const live = liveIndexes(items);
	const pos = live.indexOf(items.findIndex((i) => i.id === id));
	const to = pos + dir;
	return pos >= 0 && to >= 0 && to < live.length;
}

/** Archive never deletes: the item stays in the list with `archived: true`. */
export function archiveItem<T extends ListItem>(items: T[], id: string): T[] {
	return items.map((i) => (i.id === id ? { ...i, archived: true } : i));
}

/** Restore puts the item back at the end of the live items. */
export function restoreItem<T extends ListItem>(items: T[], id: string): T[] {
	const at = items.findIndex((i) => i.id === id);
	if (at < 0) return items;
	const back = { ...items[at] };
	delete back.archived;
	const without = items.filter((_, i) => i !== at);
	const lastLive = liveIndexes(without).at(-1);
	const out = without.slice();
	out.splice(lastLive === undefined ? 0 : lastLive + 1, 0, back as T);
	return out;
}

export function setField<T extends ListItem>(
	items: T[],
	id: string,
	key: string,
	value: unknown
): T[] {
	return items.map((i) => (i.id === id ? { ...i, [key]: value } : i));
}

/** Check one field. Returns a plain sentence, or '' when fine. */
export function checkField(field: ListField, value: unknown): string {
	if (field.type === 'checkbox') return '';
	const s = typeof value === 'string' ? value.trim() : '';
	if (!s) return field.required ? `${field.label} is needed.` : '';
	if (field.max && s.length > field.max) {
		return `${field.label} can be up to ${field.max} characters.`;
	}
	if (field.type === 'url' && !isSafeLink(s)) {
		return `${field.label} should start with /, #, https://, http:// or mailto:.`;
	}
	if (field.type === 'select' && field.options && !field.options.some((o) => o.value === s)) {
		return `Pick one of the choices for ${field.label}.`;
	}
	return '';
}

/** Check every live item (archived ones are skipped). An empty object means all good. */
export function validateItems(items: ListItem[], fields: ListField[]): ListProblems {
	const out: ListProblems = {};
	for (const it of items) {
		if (it.archived) continue;
		for (const f of fields) {
			const p = checkField(f, it[f.key]);
			if (p) (out[it.id] ??= {})[f.key] = p;
		}
	}
	return out;
}

/** Server problems first, then local ones on top. */
export function mergeProblems(local: ListProblems, server: ListProblems | undefined): ListProblems {
	const out: ListProblems = {};
	for (const src of [server ?? {}, local]) {
		for (const [id, byKey] of Object.entries(src)) out[id] = { ...out[id], ...byKey };
	}
	return out;
}

/** The sentence a polite live region says after a move. */
export function moveWords(label: string, items: ListItem[], id: string): string {
	const live = liveIndexes(items);
	const pos = live.indexOf(items.findIndex((i) => i.id === id));
	return `${label}, moved to place ${pos + 1} of ${live.length}.`;
}
