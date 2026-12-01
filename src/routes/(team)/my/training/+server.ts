// The training form lives on the job page now (docs/ACADEMY-PLAN.md phase 4): "Already know
// this job? Tell us" opens it. Old links (For you, emails) land there with the form open.
import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => redirect(308, '/my/learn/paths?tell=1');
