// This week's worship documents (table worship_docs, migrations/0020; files in R2 at
// worship/<id>, binding MEDIA). The rota Apps Script reads the planner's Wednesday email from
// Gmail and sends each attachment here, signed like every Sheet call (docs/sheet-contract.md,
// "Worship documents"). Only the file and what it belongs to are kept: never the email body,
// anyone's phone number or the recipient list. Archive, never delete.
//
// Two things are read from each file and kept on its row: `text`, the document's full words in
// reading order (#lib/worship-text.ts), and `parsed`, the run of service or blocking chart when
// the item reader finds one. The text never depends on the items: a file whose layout the item
// reader cannot follow still has its words on the order page.
//
// When the item reader finds no run of service in an order and the AI reader is switched on
// (worship-ai.ts), a model picks the items out of those stored words, here and nowhere else:
// at import, on a move and on "Read again". Its result is marked `readBy: 'ai'`.
//
// Who may read: `worship.read` (the team and church staff); change: `worship.manage`. These
// helpers do not check; every route does first.
import { getMeta, servicesInRange } from './db.js';
import { fillFromDoc, placesFromChart } from './order-fill.js';
import { readDocx } from './docx.js';
import { readPdfLines } from './pdf-text.js';
import { docxText, pdfText } from '#lib/worship-text.js';
import { serviceName } from '#lib/catalog.js';
import { specialName } from '#lib/service-words.js';
import { targetsOf, type OrderTarget } from '#lib/order-targets.js';
import { editorKey } from '#lib/service-order-edit.js';
import { needsAi, WORSHIP_AI_LIMITS, type OrderAi } from './worship-ai.js';
import {
	classify,
	nyDay,
	parseBlocking,
	parseOrder,
	parsePdfOrder,
	parseTraditionalPdf,
	WORSHIP_KINDS,
	WORSHIP_SERVICES,
	type Classified,
	type FileTarget,
	type Parsed,
	type WorshipFile,
	type WorshipKind,
	type WorshipStatus,
	type WorshipWeek
} from '#lib/worship.js';

export type { WorshipFile, WorshipStatus, WorshipWeek };
import type { ServiceName } from '#lib/team.js';
import { worshipOrderLine } from './chat-lines.js';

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
	/** The document's full words in reading order; null when none could be read from the file. */
	text: string | null;
	receivedAt: string;
	importedAt: string;
	updatedAt: string;
	updatedBy: string;
	archivedAt: string | null;
	/**
	 * Whose file it is when a leader said so: a special service, or one added in the hub
	 * (`editorKey`: the row and the service). '' = it goes by its date and `service`, which then only
	 * says how it is read.
	 */
	target: string;
	/** Who pressed "Looks right" since it was last read (worship-watch.ts); null when nobody. */
	checkedBy: string | null;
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
	text: string | null;
	received_at: string;
	imported_at: string;
	updated_at: string;
	updated_by: string;
	archived_at: string | null;
	checked_by?: string | null;
	target: string;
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
		text: r.text || null,
		receivedAt: r.received_at,
		importedAt: r.imported_at,
		updatedAt: r.updated_at,
		updatedBy: r.updated_by,
		archivedAt: r.archived_at,
		checkedBy: r.checked_by ?? null,
		target: r.target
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

/** What one file gave: the run of service or chart (when one reads) and its full words. */
export interface FileRead {
	parsed: Parsed | null;
	text: string | null;
}

/**
 * Read one file. The full words come from any PDF or Word file, whatever it is (an order, a
 * blocking chart, a candle liturgy). The items come from a Word order or blocking chart, or an
 * order that came as a PDF (the Contemporary one always does); `parsed` is null for anything
 * else and for a layout the item reader cannot follow. A file with no words to read (a scan, an
 * old .doc, a damaged file) gives null for both, and the pages show the file itself.
 */
export async function readFile(
	fileName: string,
	kind: WorshipKind,
	bytes: Uint8Array,
	service: ServiceName = 'Traditional'
): Promise<FileRead> {
	const ext = extOf(fileName);
	if (ext === 'pdf') {
		const lines = await readPdfLines(bytes);
		const text = lines ? pdfText(lines) : null;
		// Words that do not read as words (a font with no map) are not worth looking for items in.
		if (!lines || !text || kind !== 'order') return { parsed: null, text };
		return {
			parsed: service === 'Contemporary' ? parsePdfOrder(lines) : parseTraditionalPdf(lines),
			text
		};
	}
	if (ext !== 'docx') return { parsed: null, text: null };
	const blocks = await readDocx(bytes);
	if (!blocks) return { parsed: null, text: null };
	return {
		parsed:
			kind === 'order' ? parseOrder(blocks) : kind === 'blocking' ? parseBlocking(blocks) : null,
		text: docxText(blocks)
	};
}

/**
 * The AI fallback, after the code readers: only for an order with words and no run of service
 * (under four items counts as none). Whatever goes wrong, the code readers' result stands.
 */
export async function withAi(
	read: FileRead,
	kind: WorshipKind,
	service: ServiceName,
	ai?: OrderAi | null
): Promise<FileRead> {
	if (!ai || !read.text || !needsAi(kind, read)) return read;
	try {
		const order = await ai(read.text, service);
		return order ? { ...read, parsed: { ...order, readBy: 'ai' } } : read;
	} catch {
		return read;
	}
}

/** The run of service or chart alone (see `readFile`). */
export async function parseFile(
	fileName: string,
	kind: WorshipKind,
	bytes: Uint8Array,
	service: ServiceName = 'Traditional'
): Promise<Parsed | null> {
	return (await readFile(fileName, kind, bytes, service)).parsed;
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
			/** Whose file it is, in words. */
			title: string;
			kind: WorshipKind;
			replaced: boolean;
			parsed: boolean;
			/** Were the document's words read (so the order page can show them)? */
			text: boolean;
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

export interface ImportOptions {
	/** Who is storing it: 'Import' for the Gmail import, a coordinator's name for an upload. */
	by?: string;
	/** A coordinator's own answer for the Sunday, service or kind, over what the file suggests. */
	fix?: Partial<Classified>;
	/** The AI fallback reader, when it is switched on (`orderAiFor`); absent = code readers only. */
	ai?: OrderAi | null;
	/** The one service it is for, when a leader picked a special or an added one. */
	target?: OrderTarget | null;
}

/**
 * Store one attachment: the Resend inbound email (`worship-inbound.ts`) and a coordinator's upload on
 * /admin/worship (`uploadWorshipDoc`) both come through here. The same email and file name
 * again replaces the stored file and row (and brings an archived one back), so a second run
 * never makes a copy.
 */
export async function importDoc(
	db: D1Database,
	bucket: R2Bucket,
	raw: unknown,
	now = new Date(),
	opts: ImportOptions = {}
): Promise<ImportResult> {
	const input = checkImport(raw);
	if (typeof input === 'string') return bad(input);
	const bytes = fromBase64(input.data);
	if (!bytes || !bytes.length || bytes.length > WORSHIP_LIMITS.fileBytes) return bad('data');
	const by = opts.by?.trim().slice(0, 120) || 'Import';
	const fix = opts.fix ?? {};

	const first = { ...classify({ ...input }), ...fix };
	let read = await readFile(input.fileName, first.kind, bytes, first.service);
	const setup = (await getMeta(db))?.setup ?? null;
	const c = {
		...classify({
			...input,
			setup,
			header: read.parsed?.type === 'order' ? read.parsed.header : undefined
		}),
		...fix
	};
	if (c.kind !== first.kind || c.service !== first.service)
		read = await readFile(input.fileName, c.kind, bytes, c.service);
	if (opts.target && !fix.service) {
		const other = await readOther(input.fileName, c.kind, bytes, c.service, read);
		if (other) {
			read = other.read;
			c.service = other.service;
		}
	}
	read = await withAi(read, c.kind, c.service, opts.ai);
	const { parsed, text } = read;
	const target = opts.target ? editorKey(opts.target.serviceId, opts.target.service) : '';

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
				 bytes = ?, sha256 = ?, parsed = ?, text = ?, received_at = ?, updated_at = ?,
					 updated_by = ?, archived_at = NULL, archived_by = NULL, checked_at = NULL,
					 checked_by = NULL, target = ? WHERE id = ?`
			)
			.bind(
				c.sunday,
				c.service,
				c.kind,
				mime,
				bytes.length,
				sha,
				json,
				text,
				input.receivedAt,
				at,
				by,
				target,
				id
			)
			.run();
	} else {
		await db
			.prepare(
				`INSERT INTO worship_docs (id, sunday, service, kind, file_name, mime, bytes, sha256, parsed,
				 text, received_at, message_id, imported_at, updated_at, updated_by, target)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
				text,
				input.receivedAt,
				input.messageId,
				at,
				at,
				by,
				target
			)
			.run();
	}
	if (c.kind === 'order') {
		await worshipOrderLine(
			db,
			{
				id,
				date: c.sunday,
				service: c.service,
				version: sha,
				...(opts.target ? { named: specialName(opts.target.title) } : {})
			},
			now
		);
		// Last, and never in the way of keeping the file: a date with no order yet takes this one.
		await fillFromDoc(db, id, now);
	}
	if (c.kind === 'blocking') await placesFromChart(db, id, now);
	const title = opts.target?.title ?? serviceName(c.service);
	return { ok: true, id, ...c, title, replaced: !!existing, parsed: !!parsed, text: !!text };
}

/**
 * A special service's file can be laid out like either of the usual two. When the layout its name
 * suggests finds no items, the other one is tried; null = no better.
 */
async function readOther(
	fileName: string,
	kind: WorshipKind,
	bytes: Uint8Array,
	service: ServiceName,
	read: FileRead
): Promise<{ read: FileRead; service: ServiceName } | null> {
	if (kind !== 'order' || read.parsed || extOf(fileName) !== 'pdf') return null;
	const other = WORSHIP_SERVICES.find((s) => s !== service)!;
	const again = await readFile(fileName, kind, bytes, other);
	return again.parsed ? { read: again, service: other } : null;
}

/**
 * Which service a form's "Service" answer names on a date. One of the usual two is an id; a special
 * service, or one added in the hub, is its own key (`editorKey`), and must be on that date.
 * 'invalid' when it is neither.
 */
async function serviceAnswer(
	db: D1Database,
	answer: string,
	date: string
): Promise<{ service: ServiceName } | { target: OrderTarget } | 'invalid'> {
	if ((WORSHIP_SERVICES as string[]).includes(answer)) return { service: answer };
	const target = targetsOf(await servicesInRange(db, date, date)).find(
		(t) => editorKey(t.serviceId, t.service) === answer && ownsFiles(t)
	);
	return target ? { target } : 'invalid';
}

/** The services a file has to be given to by name: every special one, and those added in the hub. */
export const ownsFiles = (t: Pick<OrderTarget, 'special' | 'service'>): boolean =>
	t.special || !(WORSHIP_SERVICES as string[]).includes(t.service);

/** The choices "Service" offers on these dates beside the usual two. */
export const fileTargets = (targets: readonly OrderTarget[]): FileTarget[] =>
	targets
		.filter(ownsFiles)
		.map((t) => ({ key: editorKey(t.serviceId, t.service), title: t.title, date: t.date }));

export function toBase64(bytes: Uint8Array): string {
	let bin = '';
	for (let i = 0; i < bytes.length; i += 0x8000)
		bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(bin);
}

export interface UploadInput {
	fileName: string;
	bytes: Uint8Array;
	/** Blank = work it out from the file, as the import does. */
	sunday?: string;
	/** One of the usual two, or a special or added service's key on that date (`fileTargets`). */
	service?: string;
	kind?: string;
}

/**
 * Do the first bytes match the name's kind? A PDF says %PDF near the top, a Word file is a ZIP
 * (docx) or an old OLE file (doc). Only the hand upload asks: the email import takes what came.
 */
export function looksLikeItsName(fileName: string, b: Uint8Array): boolean {
	const starts = (...sig: number[]) => sig.every((v, n) => b[n] === v);
	const ext = extOf(fileName);
	if (ext === 'pdf') return new TextDecoder('latin1').decode(b.subarray(0, 1024)).includes('%PDF');
	if (ext === 'docx') return starts(0x50, 0x4b);
	if (ext === 'doc') return starts(0xd0, 0xcf, 0x11, 0xe0);
	return false;
}

/** A service's key in the letters a message id may hold. */
const uploadMark = (t: OrderTarget) =>
	editorKey(t.serviceId, t.service).replace(/[^\w-]/g, (c) => `=${c.charCodeAt(0)}=`);

/**
 * A coordinator's own upload on /admin/worship, for the week the email did not arrive or came
 * from somewhere the import does not look. It goes through `importDoc`, so the file is checked,
 * read and stored exactly like an emailed one. The same file name on the same day replaces.
 */
export async function uploadWorshipDoc(
	db: D1Database,
	bucket: R2Bucket,
	input: UploadInput,
	by: string,
	now = new Date(),
	ai?: OrderAi | null
): Promise<ImportResult> {
	const fix: Partial<Classified> = {};
	if (input.sunday) {
		if (!/^\d{4}-\d{2}-\d{2}$/.test(input.sunday) || Number.isNaN(Date.parse(input.sunday)))
			return bad('sunday');
		fix.sunday = input.sunday;
	}
	let target: OrderTarget | null = null;
	if (input.service) {
		// A special service is on one date, so its key needs the date beside it.
		const a = await serviceAnswer(db, input.service, input.sunday ?? '');
		if (a === 'invalid') return bad('service');
		if ('target' in a) target = a.target;
		else fix.service = a.service;
	}
	if (input.kind) {
		if (!(WORSHIP_KINDS as string[]).includes(input.kind)) return bad('kind');
		fix.kind = input.kind as WorshipKind;
	}
	if (!input.bytes.length || input.bytes.length > WORSHIP_LIMITS.fileBytes) return bad('data');
	// A name of another kind is left to the import, which says it is the name.
	if (WORSHIP_MIMES[extOf(input.fileName)] && !looksLikeItsName(input.fileName, input.bytes))
		return bad('data');
	return importDoc(
		db,
		bucket,
		{
			// Two services' files can share a name: the same name replaces only its own service's.
			messageId: `upload-${nyDay(now)}${target ? `-${uploadMark(target)}` : ''}`,
			receivedAt: now.toISOString(),
			subject: '',
			fileName: input.fileName,
			data: toBase64(input.bytes)
		},
		now,
		{ by, fix, ai, target }
	);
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

/** Every document filed under one date, archived ones too: a manager's view of that date's Files. */
export async function docsOnDate(db: D1Database, sunday: string): Promise<WorshipDoc[]> {
	const { results } = await db
		.prepare(
			`SELECT * FROM worship_docs WHERE sunday = ?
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
		// A service added in the hub, or a special one, can have a file too.
		(files[d.service] ??= []).push(d);
		if (d.kind === 'blocking' && d.parsed?.type === 'blocking') blocking = newer(blocking, d);
		if (d.kind === 'order' && d.parsed?.type === 'order')
			order[d.service] = newer(order[d.service], d);
	}
	return { order, files, blocking };
}

/** The newest of these that read as an order, whichever of the two layouts it has. */
export function newestOrder(docs: readonly WorshipDoc[]): WorshipDoc | null {
	const own = weekDocs(docs.map((d) => ({ ...d, service: 'one' }))).order.one;
	return docs.find((d) => d.id === own?.id) ?? null;
}

/** One document as the order page shows it: what it is and its full words. */
export interface PageDoc {
	id: string;
	kind: WorshipKind;
	service: ServiceName;
	fileName: string;
	/** Lower-case extension: "pdf", "docx". */
	ext: string;
	receivedAt: string;
	/** The full words in reading order; null = none could be read, so the page shows the file. */
	text: string | null;
}

const stem = (name: string) => name.replace(/\.[a-z0-9]{1,5}$/i, '').toLowerCase();

/**
 * The documents the order page shows for one service, in reading order of use: the order of
 * worship (the copy the run of service was read from first), the blocking chart, then every
 * other sheet (a candle liturgy, a reading) from either service, since a sheet's file name
 * rarely says which service it is for. One copy per document: the newest, and from one email
 * the Word copy. A file is never left off because nothing could be read from it.
 */
export function pageDocs(w: WeekDocs, service: ServiceName): PageDoc[] {
	const newest = (list: WorshipDoc[]) =>
		[...list].sort(
			(a, b) =>
				b.receivedAt.localeCompare(a.receivedAt) ||
				Number(!!b.text) - Number(!!a.text) ||
				Number(isWord(b)) - Number(isWord(a))
		)[0];
	/** One per file name (a Word and a PDF copy are one document), newest document first. */
	const each = (list: WorshipDoc[]) =>
		[...new Set(list.map((d) => stem(d.fileName)))]
			.map((key) => newest(list.filter((d) => stem(d.fileName) === key)))
			.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
	const mine = w.files[service] ?? [];
	const out: WorshipDoc[] = [];
	// The order the run of service was read from leads. Anything else filed as an order stays
	// on the page (a sheet the file name got wrong, an order that did not read), unless it is
	// an older email's copy that the read one has replaced.
	const read = w.order[service];
	const orders = each(mine.filter((d) => d.kind === 'order'));
	if (read) {
		out.push(read);
		out.push(
			...orders.filter(
				(d) => stem(d.fileName) !== stem(read.fileName) && d.receivedAt >= read.receivedAt
			)
		);
	} else out.push(...orders);
	const blocking = each(mine.filter((d) => d.kind === 'blocking'))[0];
	if (blocking) out.push(blocking);
	out.push(
		...each(
			[...mine, ...WORSHIP_SERVICES.filter((s) => s !== service).flatMap((s) => w.files[s])].filter(
				(d) => d.kind === 'other'
			)
		)
	);
	return out.map((d) => ({
		id: d.id,
		kind: d.kind,
		service: d.service,
		fileName: d.fileName,
		ext: extOf(d.fileName),
		receivedAt: d.receivedAt,
		text: d.text
	}));
}

/** The same for a service whose files are a list of their own: a special one (`docsOf`). */
export function pageDocsOf(docs: readonly WorshipDoc[]): PageDoc[] {
	const of = new Map(docs.map((d) => [d.id, d.service]));
	const one = weekDocs(docs.map((d) => ({ ...d, service: 'one' })));
	return pageDocs(one, 'one').map((d) => ({ ...d, service: of.get(d.id)! }));
}

export const fileOf = (d: WorshipDoc): WorshipFile => ({
	id: d.id,
	kind: d.kind,
	service: d.service,
	fileName: d.fileName,
	ext: extOf(d.fileName),
	bytes: d.bytes,
	receivedAt: d.receivedAt,
	status: d.status,
	target: d.target
});

/**
 * The documents that belong to one service. The usual two: those filed under them with no other
 * service named. A special or added service: those given to it. A special service also takes the
 * date's files that no ordinary service there claims, as long as it is the only special on the date:
 * with two, nothing says which was meant (`sure`). Nobody's file is ever another service's. Pure.
 */
export function docsOf(
	t: Pick<OrderTarget, 'serviceId' | 'service' | 'special'>,
	docs: readonly WorshipDoc[],
	targets: readonly Pick<OrderTarget, 'service' | 'special'>[]
): { own: WorshipDoc[]; loose: WorshipDoc[]; sure: boolean } {
	const key = editorKey(t.serviceId, t.service);
	const own = docs.filter((d) =>
		d.target ? d.target === key : !t.special && d.service === t.service
	);
	if (!t.special) return { own, loose: [], sure: true };
	const taken = new Set(targets.filter((x) => !x.special).map((x) => x.service));
	return {
		own,
		loose: docs.filter((d) => !d.target && !taken.has(d.service)),
		sure: targets.filter((x) => x.special).length === 1
	};
}

/** The documents card on /my/schedule/next. */
export async function worshipWeek(db: D1Database, sunday: string): Promise<WorshipWeek> {
	const [docs, rows] = await Promise.all([
		docsForSunday(db, sunday),
		servicesInRange(db, sunday, sunday)
	]);
	return weekOf(docs, sunday, targetsOf(rows));
}

/** The same card from documents already read (the service page reads them once for two uses). */
export function weekOf(
	docs: WorshipDoc[],
	sunday: string,
	targets: readonly OrderTarget[]
): WorshipWeek {
	// Under its own name: a file given to a special or added service, and the only special's loose ones.
	const own: { key: string; title: string; mine: WorshipDoc[] }[] = [];
	const left = new Set(docs);
	const take = (key: string, title: string, mine: WorshipDoc[]) => {
		if (mine.length) own.push({ key, title, mine });
		for (const d of mine) left.delete(d);
	};
	let loose: WorshipDoc[] = [];
	for (const t of targets.filter(ownsFiles)) {
		const d = docsOf(t, docs, targets);
		take(editorKey(t.serviceId, t.service), t.title, [...d.own, ...(d.sure ? d.loose : [])]);
		if (!d.sure) loose = d.loose;
	}
	// Two special services and nothing says which was meant: a leader gives it to one.
	take('loose', 'Not given to a service yet', loose);
	// A service that has since been taken off the date: its files stay.
	take(
		'lost',
		'A service that was removed',
		[...left].filter((d) => d.target)
	);
	const rest = [...left];
	const w = weekDocs(rest);
	const all = docs.filter((d) => d.status === 'active');
	return {
		sunday,
		files: {
			Traditional: w.files.Traditional.map(fileOf),
			Contemporary: w.files.Contemporary.map(fileOf)
		},
		own: own.map((o) => ({ key: o.key, title: o.title, files: o.mine.map(fileOf) })),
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
	/** As `UploadInput.service`. */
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
	now = new Date(),
	ai?: OrderAi | null
): Promise<'ok' | 'invalid' | 'not_found'> {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(to.sunday) || Number.isNaN(Date.parse(to.sunday)))
		return 'invalid';
	const doc = await getWorshipDoc(db, id);
	if (!doc) return 'not_found';
	// Left where it is, its service may have gone from the date since: the file still keeps it.
	const stays = !!doc.target && to.service === doc.target && to.sunday === doc.sunday;
	const a = stays ? null : await serviceAnswer(db, to.service, to.sunday);
	if (a === 'invalid') return 'invalid';
	if (!(WORSHIP_KINDS as string[]).includes(to.kind)) return 'invalid';
	// A special service's file keeps the layout it was read with.
	const service = a && 'service' in a ? a.service : doc.service;
	const target = !a
		? doc.target
		: 'target' in a
			? editorKey(a.target.serviceId, a.target.service)
			: '';
	const read = await reparse(bucket, doc, to.kind as WorshipKind, service, ai);
	const parsed = read ? read.parsed : doc.parsed;
	await db
		.prepare(
			`UPDATE worship_docs SET sunday = ?, service = ?, kind = ?, parsed = ?, text = ?,
			 updated_at = ?, updated_by = ?, checked_at = NULL, checked_by = NULL, target = ?
			 WHERE id = ?`
		)
		.bind(
			to.sunday,
			service,
			to.kind,
			parsed ? JSON.stringify(parsed) : null,
			read ? read.text : doc.text,
			now.toISOString(),
			by,
			target,
			id
		)
		.run();
	if (to.kind === 'order') await fillFromDoc(db, id, now);
	if (to.kind === 'blocking') await placesFromChart(db, id, now);
	return 'ok';
}

/** Read a stored file again. undefined when the file is missing from R2 (keep what we had). */
async function reparse(
	bucket: R2Bucket,
	doc: WorshipDoc,
	kind: WorshipKind,
	service: ServiceName = doc.service,
	ai?: OrderAi | null
): Promise<FileRead | undefined> {
	const obj = await bucket.get(worshipKey(doc.id));
	if (!obj) return undefined;
	const read = await readFile(doc.fileName, kind, new Uint8Array(await obj.arrayBuffer()), service);
	return withAi(read, kind, service, ai);
}

/** "Read it again": the stored file through today's reader (after a reader fix): items and words. */
export async function rereadWorshipDoc(
	db: D1Database,
	bucket: R2Bucket,
	id: string,
	by: string,
	now = new Date(),
	ai?: OrderAi | null
): Promise<'ok' | 'not_found' | 'missing'> {
	const doc = await getWorshipDoc(db, id);
	if (!doc) return 'not_found';
	const read = await reparse(bucket, doc, doc.kind, doc.service, ai);
	if (read === undefined) return 'missing';
	await db
		.prepare(
			`UPDATE worship_docs SET parsed = ?, text = ?, updated_at = ?, updated_by = ?, checked_at = NULL, checked_by = NULL WHERE id = ?`
		)
		.bind(read.parsed ? JSON.stringify(read.parsed) : null, read.text, now.toISOString(), by, id)
		.run();
	return 'ok';
}

/**
 * Read every stored file for Sundays from `from` again (after a reader change, or to fill in
 * the words of files stored before they were kept). Returns how many were read. Give it an AI
 * reader made with `max: WORSHIP_AI_BULK` so one press cannot use the day's allowance.
 */
export async function rereadWorshipDocs(
	db: D1Database,
	bucket: R2Bucket,
	from: string,
	by: string,
	now = new Date(),
	ai?: OrderAi | null
): Promise<number> {
	let n = 0;
	for (const d of await docsSince(db, from))
		if ((await rereadWorshipDoc(db, bucket, d.id, by, now, ai)) === 'ok') n++;
	return n;
}

/** The most AI reads one "Read every file again" may make. */
export const WORSHIP_AI_BULK = WORSHIP_AI_LIMITS.perBulk;
