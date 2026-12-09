// The two people rows in "Needs you" (serving milestones, safeguarding dates), loaded only for
// those who may see them: `thanks.give` for a milestone (leaders who can say thanks) and
// `safeguarding.manage` for training dates. Used by the overview page and the top rail so the
// two counts agree. Never throws: a failure here is no row, not a broken overview.
import { can, type AnyRole } from '#lib/capabilities.js';
import { problemsForQueue } from './mail-events.js';
import { milestonesComing } from './milestones.js';
import { dueSummary } from './safeguarding.js';

export async function peopleQueueExtras(db: D1Database, roles: readonly AnyRole[], today: string) {
	const [milestones, safeguarding, mailProblems] = await Promise.all([
		can(roles, 'thanks.give')
			? milestonesComing(db, today)
					.then((m) => m.map((x) => ({ first: x.person.split(' ')[0], words: x.words })))
					.catch(() => [])
			: [],
		can(roles, 'safeguarding.manage')
			? dueSummary(db, today)
					.then((d) => ({
						soon: d.soon.map((p) => p.split(' ')[0]),
						lapsed: d.lapsed.map((p) => p.split(' ')[0])
					}))
					.catch(() => ({ soon: [] as string[], lapsed: [] as string[] }))
			: { soon: [] as string[], lapsed: [] as string[] },
		can(roles, 'mail.problems') ? problemsForQueue(db).catch(() => []) : []
	]);
	return { milestones, safeguarding, mailProblems };
}
