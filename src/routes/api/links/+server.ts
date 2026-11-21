// Builds one-tap links for future emails (docs/sheet-contract.md, "links"). Signed like
// /api/hook; reads D1 and never writes.
import { env } from 'cloudflare:workers';
import { handleLinks } from '#lib/server/go-api.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = ({ request }) => handleLinks(env, request);
