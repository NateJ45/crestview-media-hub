// A picture uploaded into a guide. Team only. Stored in D1, served with a long private
// cache (the id is a hash of the bytes, so a given address never changes) and locked down:
// no sniffing, and an SVG is sandboxed so it can never run script.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { getAsset } from '#lib/server/wiki.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, locals, url }) => {
	requireCan(locals, 'guides.read', url);
	const asset = await getAsset(env.DB, params.id);
	if (!asset) error(404, 'That picture is not here.');
	const headers: Record<string, string> = {
		'content-type': asset.mime,
		'content-length': String(asset.bytes.byteLength),
		'cache-control': 'private, max-age=31536000, immutable',
		'x-content-type-options': 'nosniff'
	};
	if (asset.mime === 'image/svg+xml') {
		headers['content-security-policy'] = "sandbox; default-src 'none'; style-src 'unsafe-inline'";
	}
	const { buffer, byteOffset, byteLength } = asset.bytes;
	return new Response(buffer.slice(byteOffset, byteOffset + byteLength) as ArrayBuffer, {
		headers
	});
};
