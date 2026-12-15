// Moved: the order page's use counts are now `/my/schedule/<date>/use`. A POST keeps its method and
// body on a 308, so a page that was open during the switch still counts.
import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = () => {
	redirect(308, '/my/schedule/next/use');
};
