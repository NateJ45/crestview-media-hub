// Files in team chat (build A2, docs/CHAT-NEXT-PLAN.md 1d, docs/REFERENCE.md "Team chat"): the pure rules,
// shared by the browser and the server. Up to MAX_FILES a message, MAX_FILE_BYTES each and a daily
// total per person. A file is let in only when BOTH its name's extension is on the list below AND
// its first bytes say the same kind of thing; program and script files are refused by name and by
// bytes. There is no virus scanning on Workers, so every non-picture is served as a download
// (`Content-Disposition: attachment`, `nosniff`, sandboxed); pictures, audio, video and PDF also
// open inline. Voice messages are audio files of their own kind, recorded in the message bar.

export const MAX_FILES = 10;
export const MAX_FILE_BYTES = 50 * 1024 * 1024;
/** A person's total uploads in any 24 hours. */
export const DAILY_FILE_BYTES = 300 * 1024 * 1024;
/** A voice message is at most this long; the recorder stops itself here. */
export const MAX_VOICE_MS = 3 * 60_000;
/** Whisper transcripts on request: at most this many a day across the hub. */
export const MAX_TRANSCRIPTS_PER_DAY = 200;
export const MAX_TRANSCRIPT = 4000;

export type FileKind = 'picture' | 'video' | 'audio' | 'voice' | 'document' | 'archive';

/** What the first bytes say a file is. */
export type Sniffed =
	| 'pdf'
	| 'zip'
	| 'ole'
	| 'jpeg'
	| 'png'
	| 'webp'
	| 'gif'
	| 'isobmff'
	| 'wav'
	| 'mp3'
	| 'webm'
	| 'ogg'
	| 'text'
	| 'program';

interface FileType {
	kind: FileKind;
	mime: string;
	sniff: readonly Sniffed[];
}

/** Every extension chat takes, the type it is served as, and what its bytes must look like. */
export const FILE_TYPES: Readonly<Record<string, FileType>> = {
	pdf: { kind: 'document', mime: 'application/pdf', sniff: ['pdf'] },
	doc: { kind: 'document', mime: 'application/msword', sniff: ['ole'] },
	xls: { kind: 'document', mime: 'application/vnd.ms-excel', sniff: ['ole'] },
	ppt: { kind: 'document', mime: 'application/vnd.ms-powerpoint', sniff: ['ole'] },
	docx: {
		kind: 'document',
		mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
		sniff: ['zip']
	},
	xlsx: {
		kind: 'document',
		mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
		sniff: ['zip']
	},
	pptx: {
		kind: 'document',
		mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
		sniff: ['zip']
	},
	txt: { kind: 'document', mime: 'text/plain', sniff: ['text'] },
	csv: { kind: 'document', mime: 'text/csv', sniff: ['text'] },
	mp3: { kind: 'audio', mime: 'audio/mpeg', sniff: ['mp3'] },
	m4a: { kind: 'audio', mime: 'audio/mp4', sniff: ['isobmff'] },
	wav: { kind: 'audio', mime: 'audio/wav', sniff: ['wav'] },
	mp4: { kind: 'video', mime: 'video/mp4', sniff: ['isobmff'] },
	mov: { kind: 'video', mime: 'video/quicktime', sniff: ['isobmff'] },
	jpg: { kind: 'picture', mime: 'image/jpeg', sniff: ['jpeg'] },
	jpeg: { kind: 'picture', mime: 'image/jpeg', sniff: ['jpeg'] },
	png: { kind: 'picture', mime: 'image/png', sniff: ['png'] },
	webp: { kind: 'picture', mime: 'image/webp', sniff: ['webp'] },
	zip: { kind: 'archive', mime: 'application/zip', sniff: ['zip'] }
};

/** What a voice message may be: the recorder's own formats (Chrome and Firefox webm/ogg, Safari mp4). */
export const VOICE_TYPES: Readonly<Record<string, FileType>> = {
	webm: { kind: 'voice', mime: 'audio/webm', sniff: ['webm'] },
	ogg: { kind: 'voice', mime: 'audio/ogg', sniff: ['ogg'] },
	m4a: { kind: 'voice', mime: 'audio/mp4', sniff: ['isobmff'] },
	mp4: { kind: 'voice', mime: 'audio/mp4', sniff: ['isobmff'] }
};

/** Program and script files: refused by name with their own sentence (bytes are checked too). */
export const REFUSED_EXTENSIONS: ReadonlySet<string> = new Set([
	'exe', 'msi', 'msix', 'msp', 'appx', 'bat', 'cmd', 'com', 'scr', 'pif', 'cpl', 'dll', 'sys',
	'ps1', 'psm1', 'psd1', 'vbs', 'vbe', 'js', 'mjs', 'cjs', 'jse', 'ts', 'wsf', 'wsh', 'hta',
	'jar', 'class', 'apk', 'aab', 'ipa', 'app', 'dmg', 'pkg', 'deb', 'rpm', 'sh', 'bash', 'zsh',
	'csh', 'ksh', 'command', 'run', 'bin', 'py', 'pyc', 'rb', 'pl', 'php', 'asp', 'aspx', 'jsp',
	'html', 'htm', 'xhtml', 'shtml', 'mht', 'mhtml', 'svg', 'svgz', 'xml', 'xsl', 'lnk', 'url',
	'reg', 'inf', 'iso', 'img', 'vhd', 'vhdx', 'so', 'dylib', 'elf', 'msc', 'gadget', 'docm',
	'xlsm', 'pptm', 'dotm', 'xltm', 'potm', 'xlam', 'ppam', 'chm', 'library-ms', 'scf', 'action'
]); // prettier-ignore

export const isAttachId = (v: unknown): v is string =>
	typeof v === 'string' && /^f_[a-f0-9]{16}$/.test(v);

/** Where a file is served. `download` asks for the save-as answer even for a picture or video. */
export const attachUrl = (id: string, download = false) =>
	`/my/chat/attach/${id}${download ? '?download=1' : ''}`;

/** The extension of a cleaned name, lower case ('' for none). */
export const extOf = (name: string): string => {
	const m = /\.([a-z0-9]{1,12})$/i.exec(name);
	return m ? m[1].toLowerCase() : '';
};

/**
 * A file name as people see it and as the download is saved: the last part only (never a path),
 * no control or path characters, at most 100 characters with its extension kept.
 */
export function cleanFileName(raw: unknown): string {
	let s = typeof raw === 'string' ? raw : '';
	s = s.split(/[\\/]/).pop() ?? '';
	// eslint-disable-next-line no-control-regex
	s = s
		.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
	s = s.replace(/^\.+/, '');
	if (s.length > 100) {
		const ext = extOf(s);
		const keep = ext ? `.${ext}` : '';
		s = s.slice(0, 100 - keep.length).trimEnd() + keep;
	}
	return s || 'file';
}

const startsWith = (b: Uint8Array, bytes: readonly number[], at = 0) =>
	bytes.every((x, i) => b[at + i] === x);
const ascii = (b: Uint8Array, at: number, n: number) =>
	String.fromCharCode(...b.subarray(at, Math.min(b.length, at + n)));

/** Does this look like readable text (no NUL, valid UTF-8 in the first part)? */
function isText(b: Uint8Array): boolean {
	const head = b.subarray(0, 8192);
	if (head.includes(0)) return false;
	try {
		// A cut through the middle of a character at the end of the window is fine.
		new TextDecoder('utf-8', { fatal: true }).decode(
			head.subarray(0, Math.max(0, head.length - 4))
		);
		return true;
	} catch {
		return false;
	}
}

/** Text that a browser would run or draw as a page: refused like a program. */
const PAGE_LIKE = /^\s*(<!doctype\s+html|<html|<script|<svg|<\?xml|<\?php|<%|<body|<iframe)/i;

/** What the first bytes say. `program` for anything a computer would run. */
export function sniffFile(b: Uint8Array): Sniffed | null {
	if (b.length < 4) return isText(b) && b.length ? 'text' : null;
	// Programs: Windows (MZ), Linux (ELF), Mac (Mach-O, fat), Java class, and scripts with #!.
	if (startsWith(b, [0x4d, 0x5a])) return 'program';
	if (startsWith(b, [0x7f, 0x45, 0x4c, 0x46])) return 'program';
	for (const m of [
		[0xfe, 0xed, 0xfa, 0xce],
		[0xfe, 0xed, 0xfa, 0xcf],
		[0xce, 0xfa, 0xed, 0xfe],
		[0xcf, 0xfa, 0xed, 0xfe],
		[0xca, 0xfe, 0xba, 0xbe]
	])
		if (startsWith(b, m)) return 'program';
	if (startsWith(b, [0x23, 0x21])) return 'program';
	if (ascii(b, 0, 5) === '%PDF-') return 'pdf';
	if (startsWith(b, [0x50, 0x4b, 0x03, 0x04]) || startsWith(b, [0x50, 0x4b, 0x05, 0x06]))
		return 'zip';
	if (startsWith(b, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return 'ole';
	if (startsWith(b, [0xff, 0xd8, 0xff])) return 'jpeg';
	if (startsWith(b, [0x89, 0x50, 0x4e, 0x47])) return 'png';
	if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'webp';
	if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WAVE') return 'wav';
	if (/^GIF8[79]a$/.test(ascii(b, 0, 6))) return 'gif';
	if (b.length >= 12 && ascii(b, 4, 4) === 'ftyp') return 'isobmff';
	if (startsWith(b, [0x1a, 0x45, 0xdf, 0xa3])) return 'webm';
	if (ascii(b, 0, 4) === 'OggS') return 'ogg';
	if (ascii(b, 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return 'mp3';
	if (isText(b)) {
		const head = new TextDecoder().decode(b.subarray(0, 512)).replace(/^﻿/, '');
		return PAGE_LIKE.test(head) ? 'program' : 'text';
	}
	return null;
}

export type FileProblem =
	| 'program'
	| 'type'
	| 'mismatch'
	| 'big'
	| 'empty'
	| 'daily'
	| 'many'
	| 'closed'
	| 'unread'
	| 'voice';

export const FILE_WORDS: Record<FileProblem, string> = {
	program: 'Programs and scripts (like .exe, .js or .html) can’t be shared in chat.',
	type: 'That kind of file can’t be shared here. Documents, audio, video, pictures and ZIP files can.',
	mismatch: 'That file isn’t what its name says, so it can’t be shared.',
	big: 'Files can be up to 50 MB each.',
	empty: 'That file is empty.',
	daily: 'You’ve shared a lot of files today. You can share more tomorrow.',
	many: 'Up to 10 files in one message.',
	closed: 'Files are not open to you in this room.',
	unread: 'That file could not be read. Try again.',
	voice: 'That voice message could not be saved. Try recording it again.'
};

export type FileCheck =
	{ ok: true; kind: FileKind; mime: string; ext: string } | { ok: false; problem: FileProblem };

/** Is this name and these bytes a file chat takes? Both must agree; programs never pass. */
export function checkFile(name: string, bytes: Uint8Array, voice = false): FileCheck {
	if (!bytes.length) return { ok: false, problem: 'empty' };
	if (bytes.length > MAX_FILE_BYTES) return { ok: false, problem: 'big' };
	const ext = extOf(name);
	// Any refused extension anywhere in the name ("photo.exe.jpg" is a trick, not a picture).
	const parts = name.toLowerCase().split('.').slice(1);
	if (parts.some((p) => REFUSED_EXTENSIONS.has(p))) return { ok: false, problem: 'program' };
	const sniffed = sniffFile(bytes);
	if (sniffed === 'program') return { ok: false, problem: 'program' };
	const type = (voice ? VOICE_TYPES : FILE_TYPES)[ext];
	if (!type) return { ok: false, problem: 'type' };
	if (!sniffed || !type.sniff.includes(sniffed)) return { ok: false, problem: 'mismatch' };
	return { ok: true, kind: type.kind, mime: type.mime, ext };
}

/** Kinds that also open in the page (everything else is a download only). */
export const opensInline = (kind: FileKind, mime: string): boolean =>
	kind === 'picture' ||
	kind === 'video' ||
	kind === 'audio' ||
	kind === 'voice' ||
	mime === 'application/pdf';

/** What the browser may preview before sending (pictures only; HEIC is turned into JPEG first). */
export const isHeicName = (name: string) => /\.(heic|heif)$/i.test(name);

/** "820 KB", "4.2 MB". */
export function sizeWords(bytes: number): string {
	if (bytes < 1024) return `${bytes} bytes`;
	if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
	if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
	return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/** "0:42", "2:05". */
export function durationWords(ms: number): string {
	const s = Math.max(0, Math.round(ms / 1000));
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** One file as a screen gets it. */
export interface ChatFileView {
	id: string;
	kind: FileKind;
	name: string;
	mime: string;
	bytes: number;
	width: number;
	height: number;
	durationMs: number;
	url: string;
	download: string;
	/** A voice message's words, once someone asked for them (Whisper, "may be wrong"). */
	transcript?: string;
	/** May this reader ask for a transcript (voice, not a DM, none yet)? */
	mayTranscribe?: boolean;
}

/** The words a screen reader hears for a file, and the label of its download button. */
export function fileLabel(f: Pick<ChatFileView, 'kind' | 'name' | 'bytes' | 'durationMs'>): string {
	if (f.kind === 'voice') return `Voice message, ${durationWords(f.durationMs)}`;
	return `${f.name}, ${sizeWords(f.bytes)}`;
}

/** The kind's word and icon (DESIGN.md "Files in chat"). */
type FileIcon = 'image' | 'video' | 'music' | 'mic' | 'doc' | 'archive';
export const FILE_KIND_WORDS: Record<FileKind, { word: string; icon: FileIcon }> = {
	picture: { word: 'Picture', icon: 'image' },
	video: { word: 'Video', icon: 'video' },
	audio: { word: 'Audio', icon: 'music' },
	voice: { word: 'Voice message', icon: 'mic' },
	document: { word: 'Document', icon: 'doc' },
	archive: { word: 'ZIP file', icon: 'archive' }
};

/** What the file picker offers (the server checks again). */
export const ACCEPT_FILES = [...Object.keys(FILE_TYPES).map((e) => `.${e}`), '.heic', '.heif'].join(
	','
);
