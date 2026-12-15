// Band setup moved into Rota setup (docs/FLEXIBLE-SERVICES-PLAN.md step 9): the seats are the
// Worship jobs and the numbers are on the service types. Old bookmarks land there.
import { redirect } from '@sveltejs/kit';

export const GET = () => redirect(308, '/admin/setup');
