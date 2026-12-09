// The mail service's bounce and spam-complaint events, Svix-signed (mail-events.ts).
// Nothing is written before the signature checks out.
import { env } from 'cloudflare:workers';
import { handleMailEvents } from '#lib/server/mail-events.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = ({ request }) => handleMailEvents(env, request);
