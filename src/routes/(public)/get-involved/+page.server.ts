// The page's blocks (code defaults for now; src/lib/server/public-pages.ts).
import { loadPage } from '#lib/server/public-pages.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => loadPage('get-involved');
