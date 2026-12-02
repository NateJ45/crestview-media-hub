// This week's worship documents (table worship_docs, migrations/0020; files in R2 at
// worship/<id>, binding MEDIA). The rota Apps Script reads the planner's Wednesday email from
// Gmail and sends each attachment here, signed like every Sheet call (docs/sheet-contract.md,
// "Worship documents"). Only the file and what it belongs to are kept: never the email body,
// anyone's phone number or the recipient list. Archive, never delete.
//
// Who may read: `worship.read` (the team and church staff); change: `worship.manage`. These
// helpers do not check; every route does first.
import { getMeta } from './db.js';
import { readDocx } from './docx.js';
import { readPdfLines } from './pdf-text.js';
import { verify } from './sheet.js';
import {
	classify,
	parseBlocking,
	parseOrder,
	parsePdfOrder,
	parseTraditionalPdf,
	WORSHIP_KINDS,
	WORSHIP_SERVICES,
	type Parsed,
	type WorshipFile,
	type WorshipKind,
	type WorshipStatus,
	type WorshipWeek
} from '#lib/worship.js';

export type { WorshipFile, WorshipStatus, WorshipWeek };
import type { ServiceName } from '#lib/team.js';

export const WORSHIP_LIMITS = {
	/** One attachment after base64 decoding. The planner's files are well under 1 MB. */
	fileBytes: 10_000_000,
	fileName: 200,
	subject: 300,
	messageId: 200
};

export const WORSHIP_MIMES: Record<string, string> = {
	pdf: 'application/pdf',
	docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
	doc: 'application/msword'
};

export interface WorshipDoc {
	id: string;
	status: WorshipStatus;
	sunday: string;
	service: ServiceName;
	kind: WorshipKind;
	fileName: string;
	mime: string;
	bytes: number;
	sha256: string;
	parsed: Parsed | null;
	receivedAt: string;
	importedAt: string;
	updatedAt: string;
	updatedBy: string;
	archivedAt: string | null;
}

type Row = {
	id: string;
	status: WorshipStatus;
	sunday: string;
	service: ServiceName;
	kind: WorshipKind;
	file_name: string;
	mime: string;
	bytes: number;
	sha256: string;
	parsed: string | null;
	received_at: string;
	imported_at: string;
	updated_at: string;
	updated_by: string;
	archived_at: string | null;
};

function fromRow(r: Row): WorshipDoc {
	let parsed: Parsed | null = null;
	try {
		parsed = r.parsed ? (JSON.parse(r.parsed) as Parsed) : null;
	} catch {
		parsed = null;
	}
	return {
		id: r.id,
		status: r.status,
		sunday: r.sunday,
		service: r.service,
		kind: r.kind,
		fileName: r.file_name,
		mime: r.mime,
		bytes: r.bytes,
		sha256: r.sha256,
		parsed,
		receivedAt: r.received_at,
		importedAt: r.imported_at,
		updatedAt: r.updated_at,
		updatedBy: r.updated_by,
		archivedAt: r.archived_at
	};
}

export const worshipKey = (id: string) => `worship/${id}`;

/** The file's extension, lower case: "docx". */
export const extOf = (name: string) => /\.([a-z0-9]{1,5})$/i.exec(name)?.[1].toLowerCase() ?? '';

export const isWord = (d: Pick<WorshipDoc, 'fileName'>) => extOf(d.fileName) === 'docx';

/** A file name safe to show and to put in a download header: no paths, no control characters. */
export function safeFileName(name: string): string {
	const base = name.split(/[\\/]/).pop() ?? '';
	return base
		.replace(/[\u0000-\u001f\u007f"]/g, '')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, WORSHIP_LIMITS.fileName);
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
	const d = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
	return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function fromBase64(s: string): Uint8Array | null {
	if (!/^[A-Za-z0-9+/=\s]*$/.test(s)) return null;
	try {
		const bin = atob(s.replace(/\s+/g, ''));
		const out = new Uint8Array(bin.length);
		for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
		return out;
	} catch {
		return null;
	}
}

/**
 * Read a Word order or blocking chart, or the Contemporary order of worship, which comes only
 * as a PDF. Null for anything else (a Traditional PDF: its Word copy is the one read) and for a
 * file that does not read cleanly: the pages then show the usual order.
 */
export async function parseFile(
	fileName: string,
	kind: WorshipKind,
	bytes: Uint8Array,
	service: ServiceName = 'Traditional'
): Promise<Parsed | null> {
	if (extOf(fileName) === 'pdf') {
		if (kind !== 'order') return null;
		const lines = await readPdfLines(bytes);
		if (!lines) return null;
		return service === 'Contemporary' ? parsePdfOrder(lines) : parseTraditionalPdf(lines);
	}
	if (extOf(fileName) !== 'docx') return null;
	const blocks = await readDocx(bytes);
	if (!blocks) return null;
	if (kind === 'order') return parseOrder(blocks);
	if (kind === 'blocking') return parseBlocking(blocks);
	return null;
}

export interface ImportInput {
	messageId: string;
	receivedAt: string;
	subject: string;
	fileName: string;
	/** Base64 of the file. */
	data: string;
}

export type ImportResult =
	| {
			ok: true;
			id: string;
			sunday: string;
			service: ServiceName;
			kind: WorshipKind;
			replaced: boolean;
			parsed: boolean;
	  }
	| { ok: false; reason: 'invalid'; message: string };

const bad = (message: string): ImportResult => ({ ok: false, reason: 'invalid', message });

export function checkImport(p: unknown): ImportInput | string {
	const q = (p ?? {}) as Record<string, unknown>;
	const str = (k: string) => (typeof q[k] === 'string' ? (q[k] as string) : '');
	const messageId = str('messageId').trim();
	if (
		!messageId ||
		messageId.length > WORSHIP_LIMITS.messageId ||
		!/^[\w.@<>+=:-]+$/.test(messageId)
	)
		return 'messageId';
	const receivedAt = str('receivedAt');
	if (!receivedAt || Number.isNaN(Date.parse(receivedAt))) return 'receivedAt';
	const subject = str('subject').slice(0, WORSHIP_LIMITS.subject);
	const fileName = safeFileName(str('fileName'));
	if (!fileName || !WORSHIP_MIMES[extOf(fileName)]) return 'fileName';
	const data = str('data');
	if (!data || data.length > (WORSHIP_LIMITS.fileBytes * 4) / 3 + 8) return 'data';
	return { messageId, receivedAt: new Date(receivedAt).toISOString(), subject, fileName, data };
}

/**
 * Store one attachment. The same email and file name again replaces the stored file and row
 * (and brings an archived one back), so a second run never makes a copy.
 */
export async function importDoc(
	db: D1Database,
	bucket: R2Bucket,
	raw: unknown,
	now = new Date()
): Promise<ImportResult> {
	const input = checkImport(raw);
	if (typeof input === 'string') return bad(input);
	const bytes = fromBase64(input.data);
	if (!bytes || !bytes.length || bytes.length > WORSHIP_LIMITS.fileBytes) return bad('data');

	const first = classify({ ...input });
	let parsed = await parseFile(input.fileName, first.kind, bytes, first.service);
	const setup = (await getMeta(db))?.setup ?? null;
	const c = classify({
		...input,
		setup,
		header: parsed?.type === 'order' ? parsed.header : undefined
	});
	if (c.kind !== first.kind || c.service !== first.service)
		parsed = await parseFile(input.fileName, c.kind, bytes, c.service);

	const existing = await db
		.prepare(`SELECT id FROM worship_docs WHERE message_id = ? AND file_name = ?`)
		.bind(input.messageId, input.fileName)
		.first<{ id: string }>();
	const id = existing?.id ?? crypto.randomUUID();
	const at = now.toISOString();
	const mime = WORSHIP_MIMES[extOf(input.fileName)];
	await bucket.put(worshipKey(id), bytes, { httpMetadata: { contentType: mime } });
	const sha = await sha256Hex(bytes);
	const json = parsed ? JSON.stringify(parsed) : null;
	if (existing) {
		await db
			.prepare(
				`UPDATE worship_docs SET status = 'active', sunday = ?, service = ?, kind = ?, mime = ?,
				 bytes = ?, sha256 = ?, parsed = ?, received_at = ?, updated_at = ?, updated_by = 'Import',
				 archived_at = NULL, archived_by = NULL WHERE id = ?`
			)
			.bind(c.sunday, c.service, c.kind, mime, bytes.length, sha, json, input.receivedAt, at, id)
			.run();
	} else {
		await db
			.prepare(
				`INSERT INTO worship_docs (id, sunday, service, kind, file_name, mime, bytes, sha256, parsed,
				 received_at, message_id, imported_at, updated_at, updated_by)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Import')`
			)
			.bind(
				id,
				c.sunday,
				c.service,
				c.kind,
				input.fileName,
				mime,
				bytes.length,
				sha,
				json,
				input.receivedAt,
				input.messageId,
				at,
				at
			)
			.run();
	}
	return { ok: true, id, ...c, replaced: !!existing, parsed: !!parsed };
}

/** POST /api/worship-docs: signed like every Sheet call; event "worshipDoc". */
export async function handleWorshipUpload(
	env: { DB: D1Database; MEDIA: R2Bucket; SHEET_SECRET?: string },
	request: Request,
	now = Date.now()
): Promise<Response> {
	const reply = (body: unknown, status = 200) =>
		new Response(JSON.stringify(body), {
			status,
			headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
		});
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return reply({ ok: false, reason: 'malformed' }, 400);
	}
	const v = await verify(env.SHEET_SECRET ?? '', body, now);
	if (!v.ok) return reply({ ok: false, reason: v.reason }, 401);
	const p = v.payload as { event?: unknown } | null;
	if (p?.event !== 'worshipDoc') return reply({ ok: false, reason: 'unknown_action' }, 400);
	const r = await importDoc(env.DB, env.MEDIA, p, new Date(now));
	return reply(r, r.ok ? 200 : 400);
}

export async function getWorshipDoc(db: D1Database, id: string): Promise<WorshipDoc | null> {
	const r = await db.prepare(`SELECT * FROM worship_docs WHERE id = ?`).bind(id).first<Row>();
	return r ? fromRow(r) : null;
}

/** The active documents for one Sunday, Traditional first, orders before blocking charts. */
export async function docsForSunday(db: D1Database, sunday: string): Promise<WorshipDoc[]> {
	const { results } = await db
		.prepare(
			`SELECT * FROM worship_docs WHERE sunday = ? AND status = 'active'
			 ORDER BY service DESC, CASE kind WHEN 'order' THEN 0 WHEN 'blocking' THEN 1 ELSE 2 END,
			 file_name`
		)
		.bind(sunday)
		.all<Row>();
	return results.map(fromRow);
}

/** Every document for Sundays from `from`, newest Sunday first (archived too), for /admin. */
export async function docsSince(db: D1Database, from: string): Promise<WorshipDoc[]> {
	const { results } = await db
		.prepare(
			`SELECT * FROM worship_docs WHERE sunday >= ?
			 ORDER BY sunday DESC, service DESC, kind, file_name`
		)
		.bind(from)
		.all<Row>();
	return results.map(fromRow);
}

export interface WeekDocs {
	/** Word order (or a PDF) per service; the newest received wins when two came. */
	order: Partial<Record<ServiceName, WorshipDoc>>;
	/** Every active file per service, for the documents card. */
	files: Record<ServiceName, WorshipDoc[]>;
	blocking: WorshipDoc | null;
}

/** Group a Sunday's documents for the pages. */
export function weekDocs(docs: WorshipDoc[]): WeekDocs {
	const files: WeekDocs['files'] = { Traditional: [], Contemporary: [] };
	const order: WeekDocs['order'] = {};
	let blocking: WorshipDoc | null = null;
	const newer = (a: WorshipDoc | null | undefined, b: WorshipDoc) =>
		// The newest wins; files from one email tie, and the Word copy is the better read.
		!a ||
		b.receivedAt > a.receivedAt ||
		(b.receivedAt === a.receivedAt && extOf(b.fileName) === 'docx' && extOf(a.fileName) !== 'docx')
			? b
			: a;
	for (const d of docs) {
		if (d.status !== 'active') continue;
		files[d.service].push(d);
		if (d.kind === 'blocking' && d.parsed?.type === 'blocking') blocking = newer(blocking, d);
		if (d.kind === 'order' && d.parsed?.type === 'order')
			order[d.service] = newer(order[d.service], d);
	}
	return { order, files, blocking };
}

export const fileOf = (d: WorshipDoc): WorshipFile => ({
	id: d.id,
	kind: d.kind,
	service: d.service,
	fileName: d.fileName,
	ext: extOf(d.fileName),
	bytes: d.bytes,
	receivedAt: d.receivedAt,
	status: d.status
});

/** The documents card on /my/this-sunday. */
export async function worshipWeek(db: D1Database, sunday: string): Promise<WorshipWeek> {
	const w = weekDocs(await docsForSunday(db, sunday));
	const all = [...w.files.Traditional, ...w.files.Contemporary];
	return {
		sunday,
		files: {
			Traditional: w.files.Traditional.map(fileOf),
			Contemporary: w.files.Contemporary.map(fileOf)
		},
		ordered: WORSHIP_SERVICES.filter((s) => w.order[s]),
		latest: all.reduce<string | null>((m, d) => (!m || d.receivedAt > m ? d.receivedAt : m), null)
	};
}

// ---------------------------------------------------------------------------------------------
// Coordinator changes (/admin/worship)

export async function setWorshipStatus(
	db: D1Database,
	id: string,
	status: WorshipStatus,
	by: string,
	now = new Date()
): Promise<boolean> {
	const at = now.toISOString();
	const r = await db
		.prepare(
			`UPDATE worship_docs SET status = ?, updated_at = ?, updated_by = ?,
			 archived_at = ?, archived_by = ? WHERE id = ?`
		)
		.bind(status, at, by, status === 'archived' ? at : null, status === 'archived' ? by : null, id)
		.run();
	return (r.meta.changes ?? 0) > 0;
}

export interface MoveInput {
	sunday: string;
	service: string;
	kind: string;
}

/** Put a document on another Sunday, service or kind (a wrong guess), then read it again. */
export async function moveWorshipDoc(
	db: D1Database,
	bucket: R2Bucket,
	id: string,
	to: MoveInput,
	by: string,
	now = new Date()
): Promise<'ok' | 'invalid' | 'not_found'> {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(to.sunday) || Number.isNaN(Date.parse(to.sunday)))
		return 'invalid';
	if (!(WORSHIP_SERVICES as string[]).includes(to.service)) return 'invalid';
	if (!(WORSHIP_KINDS as string[]).includes(to.kind)) return 'invalid';
	const doc = await getWorshipDoc(db, id);
	if (!doc) return 'not_found';
	const parsed = await reparse(bucket, doc, to.kind as WorshipKind, to.service as ServiceName);
	await db
		.prepare(
			`UPDATE worship_docs SET sunday = ?, service = ?, kind = ?, parsed = ?, updated_at = ?,
			 updated_by = ? WHERE id = ?`
		)
		.bind(
			to.sunday,
			to.service,
			to.kind,
			parsed === undefined
				? doc.parsed
					? JSON.stringify(doc.parsed)
					: null
				: parsed && JSON.stringify(parsed),
			now.toISOString(),
			by,
			id
		)
		.run();
	return 'ok';
}

/** Read a stored file again. undefined when the file is missing from R2 (keep what we had). */
async function reparse(
	bucket: R2Bucket,
	doc: WorshipDoc,
	kind: WorshipKind,
	service: ServiceName = doc.service
): Promise<Parsed | null | undefined> {
	const obj = await bucket.get(worshipKey(doc.id));
	if (!obj) return undefined;
	return parseFile(doc.fileName, kind, new Uint8Array(await obj.arrayBuffer()), service);
}

/** "Read it again": parse the stored file with today's reader (after a reader fix). */
export async function rereadWorshipDoc(
	db: D1Database,
	bucket: R2Bucket,
	id: string,
	by: string,
	now = new Date()
): Promise<'ok' | 'not_found' | 'missing'> {
	const doc = await getWorshipDoc(db, id);
	if (!doc) return 'not_found';
	const parsed = await reparse(bucket, doc, doc.kind);
	if (parsed === undefined) return 'missing';
	await db
		.prepare(`UPDATE worship_docs SET parsed = ?, updated_at = ?, updated_by = ? WHERE id = ?`)
		.bind(parsed ? JSON.stringify(parsed) : null, now.toISOString(), by, id)
		.run();
	return 'ok';
}
