// Builds the short emails for the Sheet's script (docs/sheet-contract.md, "Emails"). Signed like
// /api/hook. Dormant: called only by the script's preview functions. Writes one counts-only row.
import { env } from 'cloudflare:workers';
import { handleEmails } from '#lib/server/email-api.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = ({ request }) => handleEmails(env, request);
