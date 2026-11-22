// Test helper: build a small .docx (a real zip with word/document.xml, deflated) from
// paragraphs and tables. Placeholder content only.
import { deflateRawSync } from 'node:zlib';

export type TestBlock = string | { center: string } | { table: string[][] };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A paragraph; "\t" becomes a Word tab. */
function para(text: string, align = ''): string {
	const runs = text
		.split('\t')
		.map((t) => `<w:r><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`)
		.join('<w:r><w:tab/></w:r>');
	const ppr = align ? `<w:pPr><w:jc w:val="${align}"/></w:pPr>` : '';
	return `<w:p>${ppr}${runs}</w:p>`;
}

export function documentXml(blocks: TestBlock[]): string {
	const body = blocks
		.map((b) => {
			if (typeof b === 'string') return para(b);
			if ('center' in b) return para(b.center, 'center');
			return `<w:tbl>${b.table
				.map((r) => `<w:tr>${r.map((c) => `<w:tc>${para(c)}</w:tc>`).join('')}</w:tr>`)
				.join('')}</w:tbl>`;
		})
		.join('');
	return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`;
}

/** A zip with the given files, every one deflated. */
export function zip(files: Record<string, string>): Uint8Array {
	const enc = new TextEncoder();
	const locals: Buffer[] = [];
	const central: Buffer[] = [];
	let offset = 0;
	for (const [name, text] of Object.entries(files)) {
		const nameBytes = Buffer.from(enc.encode(name));
		const raw = Buffer.from(enc.encode(text));
		const data = deflateRawSync(raw);
		const lh = Buffer.alloc(30);
		lh.writeUInt32LE(0x04034b50, 0);
		lh.writeUInt16LE(20, 4);
		lh.writeUInt16LE(8, 8);
		lh.writeUInt32LE(data.length, 18);
		lh.writeUInt32LE(raw.length, 22);
		lh.writeUInt16LE(nameBytes.length, 26);
		locals.push(lh, nameBytes, data);
		const ch = Buffer.alloc(46);
		ch.writeUInt32LE(0x02014b50, 0);
		ch.writeUInt16LE(20, 4);
		ch.writeUInt16LE(20, 6);
		ch.writeUInt16LE(8, 10);
		ch.writeUInt32LE(data.length, 20);
		ch.writeUInt32LE(raw.length, 24);
		ch.writeUInt16LE(nameBytes.length, 28);
		ch.writeUInt32LE(offset, 42);
		central.push(ch, nameBytes);
		offset += 30 + nameBytes.length + data.length;
	}
	const cd = Buffer.concat(central);
	const end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50, 0);
	end.writeUInt16LE(Object.keys(files).length, 8);
	end.writeUInt16LE(Object.keys(files).length, 10);
	end.writeUInt32LE(cd.length, 12);
	end.writeUInt32LE(offset, 16);
	return new Uint8Array(Buffer.concat([...locals, cd, end]));
}

export const docx = (blocks: TestBlock[]) =>
	zip({ '[Content_Types].xml': '<Types/>', 'word/document.xml': documentXml(blocks) });

/** A placeholder Traditional order of worship shaped like the planner's real one. */
export const SAMPLE_ORDER: TestBlock[] = [
	{ center: ' ' },
	{ center: 'November 22, 2026' },
	{ center: '9:30 Traditional Worship in the Main Sanctuary' },
	{ center: 'Placeholder 1:1-5 - Neighbors' },
	{ center: 'Pastor Sam Example, preaching' },
	'ON-LINE INTRO\t\t\t     Pat Example\t',
	'WELCOME VIDEO\t   \t\t                     \t\tScreens\t',
	'PREPARATION MUSIC     \t     A Placeholder Tune\t\t        Jordan Example',
	{ center: 'Words to be sung, line one' },
	'',
	'WELCOME\t\t\t\t      Sam Example',
	'CALL TO WORSHIP (From Psalm 1)\t\t\t      Sam Example',
	'Leader: Placeholder words.\tALL: Placeholder answer.',
	'ALL: More placeholder answer.',
	'PRAYER OF INVOCATION',
	'RESPONSE OF PRAISE(809)        \t\tDoxology\t\t\t  Choir + ALL\t',
	{ center: 'Praise line one' },
	'ANTHEM OF PRAISE\t  A Placeholder Anthem                  Chancel Choir',
	'PRAYER OF CONFESSION\t\t\t                    Pat Example',
	'Leader:\tPlaceholder.',
	'afraid.”',
	'SONG OF PRAISE(374)           Placeholder Hymn Of Thanks\t\t               Choir + All',
	{ center: 'SCRIPTURE AND SERMON\t\t\t             \t\t      Sam Example' },
	'Placeholder Sermon: Neighbors\t\t\t',
	'Placeholder 1:1-5',
	'SERMON MEDITATION\t\t\t\t        Jordan Example',
	'PRAYERS OF THE PEOPLE                                                              \t      Sam Example',
	'HYMN OF RESPONSE(376)        \tWe Gather For Placeholders\t\t\t  \t      All',
	'BLESSING\t\t\t\t\t\t\t\t                 Sam Example',
	'CLOSING MUSIC\t\tA Placeholder Tune\t      \t        Jordan Example',
	{ center: '……………………………………………' },
	{ center: 'REMINDER: NEXT SUNDAY will be different. Choir call - 10:20' }
];

export const SAMPLE_BLOCKING: TestBlock[] = [
	{
		table: [
			['WHAT', ' ', 'WHERE', 'DETAILS', 'CAMERA', 'AUDIO'],
			['On-Line Welcome', 'PAT', 'side area by AV', '', '', ''],
			['Welcome Video', 'ProPresenter', '', '', '', ''],
			['Preparation Music', 'Jordan Example', 'Organ', 'A Placeholder Tune', '', ''],
			['Welcome', 'Sam', 'Pulpit', '', '', ''],
			['Song of Praise', 'Chancel Choir', 'Loft, Piano', 'A Placeholder Anthem', '', ''],
			['Scripture- Message', 'Sam', 'Pulpit', 'Placeholder', '', ''],
			['Closing Music', 'Jordan', 'Organ', '', '', '']
		]
	}
];
