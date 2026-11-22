// The rota Apps Script sends each worship document attachment here, signed (docs/sheet-contract.md,
// "Worship documents"). Nothing is written before the signature checks out.
import { env } from 'cloudflare:workers';
import { handleWorshipUpload } from '#lib/server/worship-docs.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = ({ request }) => handleWorshipUpload(env, request);
