// The Sheet's script asks who stopped an email and for their stop link (docs/sheet-contract.md,
// "Email choices"). Signed like /api/links; read only.
import { env } from 'cloudflare:workers';
import { handleMailPrefs } from '#lib/server/mail-prefs-api.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = ({ request }) => handleMailPrefs(env, request);
