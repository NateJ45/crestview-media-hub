// The document library's files: what is in them (checked by their bytes, never by the name or
// the browser's word for it), the text inside, storing them in R2 under library/<id>/, and
// sending them to someone the route has already checked.
//
// There is no OCR: a scan or a photo has no text until a person types it in.
import {
	isImage,
	isPdf,
	LIBRARY_LIMITS,
	sanitiseFileName,
	type LibraryFile
} from '#lib/library.js';
import { decodeXml, readDocx, unzipEntry } from './docx';
import { mediaResponse } from './media-serve';
import { readPdfLines } from './pdf-text';
import { stripLocation } from './strip-location';

export const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const PPTX_TYPE =
	'application/vnd.openxmlformats-officedocument.presentationml.presentation';

const EXTENSIONS: Record<string, string[]> = {
	'application/pdf': ['pdf'],
	'image/png': ['png'],
	'image/jpeg': ['jpg', 'jpeg'],
	'image/webp': ['webp'],
	[DOCX_TYPE]: ['docx'],
	[XLSX_TYPE]: ['xlsx'],
	[PPTX_TYPE]: ['pptx'],
	'text/plain': ['txt']
};

/** What the file picker offers. The server still checks the bytes. */
export const LIBRARY_ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx,.pptx,.txt';

const starts = (b: Uint8Array, sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v);

/** Plain text: no binary bytes. Windows files that are not UTF-8 are read as Windows-1252. */
export function decodePlainText(bytes: Uint8Array): string | null {
	for (const b of bytes) if (b < 32 && b !== 9 && b !== 10 && b !== 12 && b !== 13) return null;
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
	} catch {
		return new TextDecoder('windows-1252').decode(bytes);
	}
}

/** The type the bytes say it is; null when the library does not take it. */
export async function sniffType(bytes: Uint8Array, name: string): Promise<string | null> {
	if (starts(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf';
	if (starts(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
	if (starts(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
	if (starts(bytes, [0x52, 0x49, 0x46, 0x46]) && starts(bytes, [0x57, 0x45, 0x42, 0x50], 8))
		return 'image/webp';
	if (starts(bytes, [0x50, 0x4b, 0x03, 0x04])) {
		try {
			if (await unzipEntry(bytes, 'word/document.xml')) return DOCX_TYPE;
			if (await unzipEntry(bytes, 'xl/workbook.xml')) return XLSX_TYPE;
			if (await unzipEntry(bytes, 'ppt/presentation.xml')) return PPTX_TYPE;
		} catch {
			return null;
		}
		return null;
	}
	// Only a file that says it is text is read as text.
	if (/\.txt$/i.test(name) && decodePlainText(bytes) !== null) return 'text/plain';
	return null;
}

/** The name to keep: safe, and ending the way its contents say. */
export function storedName(name: string, type: string): string {
	const safe = sanitiseFileName(name);
	const allowed = EXTENSIONS[type] ?? [];
	const ext = safe.includes('.') ? safe.split('.').pop()!.toLowerCase() : '';
	return allowed.includes(ext) ? safe : `${safe}.${allowed[0] ?? 'bin'}`;
}

const PDF_TEXT_LIMITS = {
	bytes: 12_000_000,
	pages: 200,
	objects: 40_000,
	ops: 4_000_000,
	inflated: 32_000_000,
	entries: 500_000
};

function pdfPageCount(bytes: Uint8Array): number {
	const s = new TextDecoder('latin1').decode(bytes);
	return s.match(/\/Type\s*\/Page(?![A-Za-z])/g)?.length ?? 0;
}

export interface FileText {
	/** '' when nothing could be read (a scan, a photo, a drawing). Pages split by \f. */
	text: string;
	pages: number;
}

export async function readText(bytes: Uint8Array, type: string): Promise<FileText> {
	const none = { text: '', pages: 0 };
	try {
		if (isPdf(type)) {
			const pages = pdfPageCount(bytes);
			const lines = await readPdfLines(bytes, PDF_TEXT_LIMITS);
			if (!lines?.length) return { text: '', pages };
			const byPage: string[] = [];
			for (const l of lines) {
				const before = byPage[l.page - 1] ?? '';
				byPage[l.page - 1] = before + l.segments.join('  ') + String.fromCharCode(10);
			}
			const text = Array.from(byPage, (p) => (p ?? '').trim()).join('\f');
			return { text: text.replace(/\f/g, '').trim() ? text : '', pages: pages || byPage.length };
		}
		if (type === DOCX_TYPE) {
			const blocks = await readDocx(bytes);
			const lines = (blocks ?? []).flatMap((b) =>
				b.type === 'p' ? [b.text] : b.rows.map((r) => r.join(' | '))
			);
			return { text: lines.join('\n').trim(), pages: 0 };
		}
		if (type === XLSX_TYPE) {
			const xml = await unzipEntry(bytes, 'xl/sharedStrings.xml');
			if (!xml) return none;
			const cells = new TextDecoder().decode(xml).match(/<si>[\s\S]*?<\/si>/g) ?? [];
			const text = cells
				.map((c) =>
					[...c.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((m) => decodeXml(m[1])).join('')
				)
				.join('\n');
			return { text: text.trim(), pages: 0 };
		}
		if (type === PPTX_TYPE) {
			const slides: string[] = [];
			for (let n = 1; n <= 100; n++) {
				const words: string[] = [];
				for (const part of [`ppt/slides/slide${n}.xml`, `ppt/notesSlides/notesSlide${n}.xml`]) {
					const xml = await unzipEntry(bytes, part);
					if (!xml) continue;
					const runs = new TextDecoder().decode(xml).matchAll(/<a:t>([^<]*)<\/a:t>/g);
					words.push(...[...runs].map((m) => decodeXml(m[1])));
				}
				if (words.length) slides.push(words.join('\n'));
			}
			return { text: slides.join('\n\n').trim(), pages: 0 };
		}
		if (type === 'text/plain') return { text: (decodePlainText(bytes) ?? '').trim(), pages: 0 };
		return none;
	} catch {
		return none;
	}
}

export type Upload =
	| { ok: true; bytes: Uint8Array; name: string; type: string; text: string; pages: number }
	| { ok: false; problem: string };

export const TOO_BIG = `That file is over ${LIBRARY_LIMITS.fileBytes / 1_000_000} MB. Save a smaller copy.`;
export const NOT_TAKEN =
	'The library takes PDF, PNG, JPG, WebP, Word, Excel, PowerPoint (.pptx) and text files.';

/** Check a file's size and bytes and read what text it has. */
export async function readUpload(file: Blob & { name?: string }): Promise<Upload> {
	if (file.size === 0) return { ok: false, problem: 'That file is empty.' };
	if (file.size > LIBRARY_LIMITS.fileBytes) return { ok: false, problem: TOO_BIG };
	const bytes = new Uint8Array(await file.arrayBuffer());
	const type = await sniffType(bytes, file.name ?? '');
	if (!type) return { ok: false, problem: NOT_TAKEN };
	const name = storedName(file.name ?? '', type);
	return { ok: true, bytes, name, type, ...(await readText(bytes, type)) };
}

/**
 * Put the file in R2. Every upload gets its own folder, so nothing is ever overwritten. A
 * picture loses its location first (strip-location.ts); other files are stored as sent.
 */
export async function storeLibraryFile(
	bucket: R2Bucket,
	id: string,
	up: { bytes: Uint8Array; name: string; type: string; pages: number }
): Promise<LibraryFile> {
	const part = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) =>
		b.toString(16).padStart(2, '0')
	).join('');
	const key = `library/${id}/${part}/${up.name}`;
	const bytes = stripLocation(up.type, up.bytes).bytes;
	await bucket.put(key, bytes, { httpMetadata: { contentType: up.type } });
	return { key, name: up.name, type: up.type, size: bytes.length, pages: up.pages };
}

/**
 * Send one file, whole or a byte range. The caller has already checked who is asking and that
 * they may see this document. Only PDFs, pictures and text open in the browser; the rest
 * download. Never cached anywhere but the person's own browser.
 */
export async function libraryFileResponse(
	bucket: R2Bucket,
	file: LibraryFile,
	opts: { range: string | null; download: boolean }
): Promise<Response | null> {
	const type = file.type === 'text/plain' ? 'text/plain; charset=utf-8' : file.type;
	const res = await mediaResponse(bucket, file.key, {
		range: opts.range,
		type,
		cache: 'private, max-age=300',
		ranged: true
	});
	if (!res) return null;
	const inline =
		!opts.download && (isPdf(file.type) || isImage(file.type) || file.type === 'text/plain');
	// The stored type, not whatever the storage layer remembers.
	res.headers.set('content-type', type);
	res.headers.set(
		'content-disposition',
		`${inline ? 'inline' : 'attachment'}; filename="${sanitiseFileName(file.name).replace(/"/g, '')}"`
	);
	res.headers.set('x-robots-tag', 'noindex');
	res.headers.set('vary', 'cookie');
	return res;
}
