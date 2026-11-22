// A small Word (.docx) reader for the worship documents (worship-docs.ts). No dependency: a
// .docx is a zip, so this finds word/document.xml through the zip's central directory, inflates
// it with the platform's DecompressionStream (Workers and Node both have it) and reads the
// paragraphs and tables in order. Text only: formatting is ignored except a paragraph's
// alignment, which the order parser uses to tell headings from words to be sung.

export type DocxBlock =
	{ type: 'p'; text: string; align: string } | { type: 'table'; rows: string[][] };

const MAX_XML = 8_000_000;

/** The bytes of one file inside a zip, or null when it is not there or not readable. */
export async function unzipEntry(zip: Uint8Array, name: string): Promise<Uint8Array | null> {
	const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
	let end = zip.length - 22;
	const stop = Math.max(0, zip.length - 22 - 65_535);
	while (end >= stop && v.getUint32(end, true) !== 0x06054b50) end--;
	if (end < stop) return null;
	const count = v.getUint16(end + 10, true);
	let off = v.getUint32(end + 16, true);
	const dec = new TextDecoder();
	for (let i = 0; i < count; i++) {
		if (off + 46 > zip.length || v.getUint32(off, true) !== 0x02014b50) return null;
		const method = v.getUint16(off + 10, true);
		const size = v.getUint32(off + 20, true);
		const nameLen = v.getUint16(off + 28, true);
		const extraLen = v.getUint16(off + 30, true);
		const commentLen = v.getUint16(off + 32, true);
		const local = v.getUint32(off + 42, true);
		const entry = dec.decode(zip.subarray(off + 46, off + 46 + nameLen));
		if (entry === name) {
			if (local + 30 > zip.length || v.getUint32(local, true) !== 0x04034b50) return null;
			const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
			const data = zip.subarray(start, start + size);
			if (method === 0) return data;
			if (method !== 8) return null;
			return inflateRaw(data);
		}
		off += 46 + nameLen + extraLen + commentLen;
	}
	return null;
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array | null> {
	try {
		const stream = new Blob([data as BlobPart])
			.stream()
			.pipeThrough(new DecompressionStream('deflate-raw'));
		const out = new Uint8Array(await new Response(stream).arrayBuffer());
		return out.length > MAX_XML ? null : out;
	} catch {
		return null;
	}
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function decodeXml(s: string): string {
	return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
		if (e[0] === '#') {
			const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
			return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
		}
		return ENTITIES[e.toLowerCase()] ?? '';
	});
}

/** One paragraph's text: runs joined, tabs as \t, line breaks as \n. */
function paragraphText(p: string): string {
	let out = '';
	const re = /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br\/>|<w:cr\/>/g;
	let m: RegExpExecArray | null;
	while ((m = re.exec(p))) {
		if (m[1] !== undefined) out += decodeXml(m[1]);
		else out += m[0] === '<w:tab/>' ? '\t' : '\n';
	}
	return out;
}

const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The body of word/document.xml as paragraphs and tables, in document order. */
export function readDocumentXml(xml: string): DocxBlock[] {
	const bodyAt = xml.indexOf('<w:body');
	const body = bodyAt >= 0 ? xml.slice(bodyAt) : xml;
	const blocks: DocxBlock[] = [];
	const re = /<w:tbl>[\s\S]*?<\/w:tbl>|<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g;
	let m: RegExpExecArray | null;
	while ((m = re.exec(body))) {
		const chunk = m[0];
		if (chunk.startsWith('<w:tbl>')) {
			const rows = (chunk.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g) ?? []).map((tr) =>
				(tr.match(/<w:tc>[\s\S]*?<\/w:tc>/g) ?? []).map((tc) =>
					tidy(
						(tc.match(/<w:p[ >][\s\S]*?<\/w:p>/g) ?? [])
							.map(paragraphText)
							.filter((t) => t.trim())
							.join(' ')
					)
				)
			);
			blocks.push({ type: 'table', rows });
		} else if (chunk === '<w:p/>') {
			blocks.push({ type: 'p', text: '', align: '' });
		} else {
			const align = /<w:jc w:val="([^"]+)"/.exec(chunk)?.[1] ?? '';
			blocks.push({ type: 'p', text: paragraphText(chunk), align });
		}
	}
	return blocks;
}

/** Read a .docx file. Null when it is not a Word file this can read. */
export async function readDocx(file: Uint8Array): Promise<DocxBlock[] | null> {
	const xml = await unzipEntry(file, 'word/document.xml');
	if (!xml) return null;
	return readDocumentXml(new TextDecoder().decode(xml));
}
