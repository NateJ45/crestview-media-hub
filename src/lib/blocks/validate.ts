// Strict check of a stored page before it is shown: every block a known type, every field
// the right kind (registry.ts), no unknown fields, ids unique. A page that fails is never
// rendered; the loader falls back to the code default.
import { inlineHrefs, safeHref } from './inline';
import { isMediaRef } from './photos';
import { BLOCKS, type Field } from './registry';
import type { BlockType, PageMeta } from './types';

export type Validated = { ok: true; meta: PageMeta } | { ok: false; problems: string[] };

const isObj = (x: unknown): x is Record<string, unknown> =>
	typeof x === 'object' && x !== null && !Array.isArray(x);
const isStr = (x: unknown): x is string => typeof x === 'string';
const isLink = (x: unknown) =>
	isObj(x) &&
	isStr(x.label) &&
	isStr(x.href) &&
	Object.keys(x).every((k) => k === 'label' || k === 'href');
const UNSAFE = 'should link to /..., #..., https://, http:// or mailto:';
const unsafe = (x: unknown) => isLink(x) && !safeHref((x as { href: string }).href);

function checkFields(
	obj: Record<string, unknown>,
	fields: Field[],
	at: string,
	problems: string[]
) {
	const known = new Set(fields.map((f) => f.name));
	for (const k of Object.keys(obj)) if (!known.has(k)) problems.push(`${at}: unknown field "${k}"`);
	for (const f of fields) {
		const v = obj[f.name];
		const where = `${at}.${f.name}`;
		if (v === undefined && f.leaveOut) continue;
		switch (f.kind) {
			case 'text':
			case 'longtext':
			case 'inline':
				if (!isStr(v)) problems.push(`${where}: should be words`);
				else if (f.max !== undefined && v.length > f.max)
					problems.push(`${where}: keep it to ${f.max} characters`);
				else if (f.address && !safeHref(v)) problems.push(`${where}: ${UNSAFE}`);
				else if (f.kind === 'inline')
					for (const href of inlineHrefs(v))
						if (!safeHref(href)) problems.push(`${where}: "${href}" ${UNSAFE}`);
				break;
			case 'lines':
				if (!Array.isArray(v) || !v.every(isStr))
					problems.push(`${where}: should be a list of lines`);
				else if (f.max !== undefined && v.length > f.max)
					problems.push(`${where}: at most ${f.max} allowed`);
				else if (f.options)
					for (const line of v)
						if (!f.options.includes(line)) problems.push(`${where}: "${line}" is not allowed`);
				break;
			case 'link':
				if (!(isLink(v) || (f.optional && v === null)))
					problems.push(`${where}: should be a link (label and address)`);
				else if (unsafe(v)) problems.push(`${where}: ${UNSAFE}`);
				break;
			case 'links':
				if (!Array.isArray(v) || !v.every(isLink))
					problems.push(`${where}: should be a list of links`);
				else if (v.some(unsafe)) problems.push(`${where}: ${UNSAFE}`);
				else if (f.max !== undefined && v.length > f.max)
					problems.push(`${where}: at most ${f.max}`);
				break;
			case 'photo':
				if (!(v === null || isMediaRef(v)))
					problems.push(`${where}: should be media:<id> or empty`);
				break;
			case 'video':
				if (!(v === null || isMediaRef(v)))
					problems.push(`${where}: should be media:<id> or empty`);
				break;
			case 'media':
				if (!isMediaRef(v)) problems.push(`${where}: should be media:<id> of a photo or video`);
				break;
			case 'number':
				if (
					typeof v !== 'number' ||
					!Number.isInteger(v) ||
					v < (f.min ?? 0) ||
					v > (f.max ?? Number.MAX_SAFE_INTEGER)
				)
					problems.push(`${where}: should be a whole number from ${f.min ?? 0} to ${f.max}`);
				break;
			case 'select':
				if (v === undefined && f.optional) break;
				if (!isStr(v) || !f.options?.includes(v))
					problems.push(`${where}: should be one of ${f.options?.join(', ')}`);
				break;
			case 'items':
				if (!Array.isArray(v)) {
					problems.push(`${where}: should be a list`);
					break;
				}
				if (f.max !== undefined && v.length > f.max)
					problems.push(`${where}: at most ${f.max} allowed`);
				v.forEach((item, i) => {
					if (!isObj(item)) problems.push(`${where}[${i}]: should be an item`);
					else checkFields(item, f.of ?? [], `${where}[${i}]`, problems);
				});
				break;
		}
	}
}

export function validatePageMeta(x: unknown): Validated {
	const problems: string[] = [];
	if (!isObj(x)) return { ok: false, problems: ['the page should be an object'] };
	for (const k of Object.keys(x))
		if (k !== 'seo' && k !== 'blocks') problems.push(`unknown field "${k}"`);

	const seo = x.seo;
	if (!isObj(seo)) problems.push('seo: missing');
	else {
		if (!isStr(seo.title) || !seo.title.trim()) problems.push('seo.title: should be words');
		if (!isStr(seo.description)) problems.push('seo.description: should be words');
		if (!(seo.image === null || isMediaRef(seo.image)))
			problems.push('seo.image: should be media:<id> or empty');
		for (const k of Object.keys(seo))
			if (!['title', 'description', 'image'].includes(k))
				problems.push(`seo: unknown field "${k}"`);
	}

	if (!Array.isArray(x.blocks)) problems.push('blocks: should be a list');
	else {
		const ids = new Set<string>();
		x.blocks.forEach((b, i) => {
			const at = `blocks[${i}]`;
			if (!isObj(b)) return problems.push(`${at}: should be a block`);
			const { id, type, hidden, ...rest } = b;
			if (!isStr(id) || !id.trim()) problems.push(`${at}.id: missing`);
			else if (ids.has(id)) problems.push(`${at}.id: "${id}" is used twice`);
			else ids.add(id);
			if (hidden !== undefined && typeof hidden !== 'boolean')
				problems.push(`${at}.hidden: should be true or false`);
			if (!isStr(type) || !Object.hasOwn(BLOCKS, type)) {
				problems.push(`${at}.type: "${String(type)}" is not a block type`);
				return;
			}
			checkFields(rest, BLOCKS[type as BlockType].fields, `${at} (${type})`, problems);
		});
	}

	return problems.length ? { ok: false, problems } : { ok: true, meta: x as PageMeta };
}
