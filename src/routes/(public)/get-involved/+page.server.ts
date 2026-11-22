// The page's blocks: the published page document, or the code default (public-pages.ts).
import { env } from 'cloudflare:workers';
import { loadPage } from '#lib/server/public-pages.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => loadPage(env.DB, 'get-involved');
