// One month of the rota on a page that prints (replaces the old monthly poster PDF). The old
// address of `/my/schedule/month`: the same loader (src/lib/server/many-weeks.ts), the same cut as
// the full rota (`fullRota`): first names and jobs, never contacts, away dates or training.
import { loadMonth } from '#lib/server/many-weeks.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => loadMonth(locals, url, 'team.enter');
