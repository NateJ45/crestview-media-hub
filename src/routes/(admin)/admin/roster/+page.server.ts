// The Roster is part of People now (2026-12-10): one list, changed where it sits. Old links,
// including the enquiry board's "?from=", land on the same page.
import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => redirect(308, `/admin/people${url.search}`);
