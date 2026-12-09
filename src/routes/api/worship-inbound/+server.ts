// Resend's `email.received` event for the worship orders, Svix-signed (worship-inbound.ts).
// Nothing is written before the signature checks out.
import { env } from 'cloudflare:workers';
import { handleWorshipInbound } from '#lib/server/worship-inbound.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = ({ request }) => handleWorshipInbound(env, request);
