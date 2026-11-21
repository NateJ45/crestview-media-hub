// The rota Sheet's "changed" ping (docs/sheet-contract.md). Verify the HMAC, answer 204,
// then pull a fresh snapshot into D1 and tell the realtime room.
import { env, waitUntil } from 'cloudflare:workers';
import { handleHook } from '#lib/server/sync.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = ({ request }) => handleHook(env, request, waitUntil);
