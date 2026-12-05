// One chat file (build A2, docs/REFERENCE.md "Team chat" "Files"). Signed-in people who may open the
// file's room RIGHT NOW (`accessForRoom`, inside `chatAttachment`); a taken-down or hidden
// message's files for leaders only; a file whose message was never sent is never served. There is
// no virus scanning on Workers, so every non-picture is a download (`attachment`), and everything
// is `nosniff` and sandboxed; pictures, audio, video and PDF may also open inline (`?download=1`
// asks for the download). Byte ranges for audio and video players. Every refusal is a plain 404.
import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { opensInline } from '#lib/chat-attach.js';
import { requireCan } from '#lib/server/guards.js';
import { chatAttachment, viewerOf } from '#lib/server/chat.js';
import type { RequestHandler } from './$types';

export const prerender = false;

/** `bytes=a-b`, `bytes=a-` or nothing. Suffix ranges are rare in players and are ignored. */
function rangeOf(h: string | null): { offset: number; length?: number } | undefined {
	const m = /^bytes=(\d+)-(\d*)$/.exec(h?.trim() ?? '');
	if (!m) return undefined;
	const offset = Number(m[1]);
	const end = m[2] ? Number(m[2]) : null;
	if (end !== null && end < offset) return undefined;
	return end === null ? { offset } : { offset, length: end - offset + 1 };
}

/** A download name the browser keeps as typed: plain ASCII fallback plus the UTF-8 form. */
function disposition(kind: 'inline' | 'attachment', name: string): string {
	const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
	return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

export const GET: RequestHandler = async ({ locals, params, request, url }) => {
	if (!locals.role) error(404, 'Not found');
	requireCan(locals, 'chat.read', url);
	const range = rangeOf(request.headers.get('range'));
	const f = await chatAttachment(env.DB, env.MEDIA, viewerOf(locals), params.id, range);
	if (!f) error(404, 'Not found');
	const inline = opensInline(f.kind, f.mime) && url.searchParams.get('download') !== '1';
	const headers: Record<string, string> = {
		'content-type': f.mime,
		'content-disposition': disposition(inline ? 'inline' : 'attachment', f.name),
		// Private and short: a hidden message's file should leave a phone's cache soon.
		'cache-control': 'private, max-age=600',
		'x-content-type-options': 'nosniff',
		'content-security-policy': "default-src 'none'; sandbox",
		'accept-ranges': 'bytes'
	};
	if (f.range) {
		headers['content-range'] =
			`bytes ${f.range.offset}-${f.range.offset + f.range.length - 1}/${f.size}`;
		headers['content-length'] = String(f.range.length);
		return new Response(f.body, { status: 206, headers });
	}
	headers['content-length'] = String(f.size);
	return new Response(f.body, { headers });
};
