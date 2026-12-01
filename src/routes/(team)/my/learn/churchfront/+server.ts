// Churchfront is a Library filter now (docs/ACADEMY-PLAN.md phase 3): the same "how to join and
// use it" words show under the Churchfront chip. Old links (the invitation email) land there.
import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => redirect(308, '/my/learn/library?kind=churchfront');
