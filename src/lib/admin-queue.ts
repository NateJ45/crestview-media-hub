// The overview's "Needs you" queue: one line per kind of work waiting on a coordinator, most
// urgent first, each a single link to the place that settles it. Counts come from the data
// the overview already loads; nothing here decides what an open slot or an enquiry is.

export type QueueKey = 'cant' | 'offers' | 'open' | 'enquiries' | 'signoffs' | 'sync';

export interface QueueItem {
	key: QueueKey;
	title: string;
	detail: string;
	href: string;
	icon: 'user' | 'plus' | 'calendar' | 'mail' | 'route' | 'clock';
}

export interface QueueInput {
	/** People who said they can't make it and still need cover: name and the day in words. */
	cant: { person: string; day: string }[];
	/** Asks sent from the hub that nobody has answered yet. */
	asked: number;
	/** Open "I can do this" offers. */
	offers: number;
	/** Sundays with open jobs, soonest first. */
	weeks: { date: string; day: string; open: number }[];
	enquiries: number;
	/** People whose next learning step is a coordinator's sign-off. */
	signOffs: { person: string; job: string }[];
	/** The live connection to the Sheet's copy is down, or there is no copy yet. */
	sync: 'ok' | 'offline' | 'empty';
}

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export function adminQueue(q: QueueInput): QueueItem[] {
	const out: QueueItem[] = [];
	if (q.sync !== 'ok') {
		out.push({
			key: 'sync',
			title:
				q.sync === 'empty' ? 'No rota copy from the Sheet yet' : 'Not hearing from the rota copy',
			detail:
				q.sync === 'empty'
					? 'Nothing below is real until the first sync.'
					: 'Changes in the Sheet may be missing. It keeps trying.',
			href: '/admin/setup',
			icon: 'clock'
		});
	}
	if (q.cant.length) {
		const [first] = q.cant;
		out.push({
			key: 'cant',
			title:
				q.cant.length === 1
					? `${first.person} can't make ${first.day}`
					: `${q.cant.length} people can't make it`,
			detail: q.asked ? `Find cover. ${n(q.asked, 'ask')} waiting for an answer.` : 'Find cover.',
			href: '#cover',
			icon: 'user'
		});
	}
	if (q.offers) {
		out.push({
			key: 'offers',
			title: n(q.offers, 'offer to cover', 'offers to cover'),
			detail: 'Someone says they can do it. Put them in.',
			href: '#cover',
			icon: 'plus'
		});
	}
	if (q.weeks.length) {
		const [soonest] = q.weeks;
		const later = q.weeks.slice(1).reduce((sum, w) => sum + w.open, 0);
		out.push({
			key: 'open',
			title: `${n(soonest.open, 'open job')} on ${soonest.day}`,
			detail: later
				? `${later} more on later Sundays. Open the schedule.`
				: 'Open the schedule to fill it.',
			href: `/admin/schedule#week-${soonest.date}`,
			icon: 'calendar'
		});
	}
	if (q.enquiries) {
		out.push({
			key: 'enquiries',
			title: n(q.enquiries, 'new enquiry', 'new enquiries'),
			detail: 'People asking to try a Sunday.',
			href: '/admin/enquiries',
			icon: 'mail'
		});
	}
	if (q.signOffs.length) {
		const [first] = q.signOffs;
		const one = q.signOffs.length === 1;
		out.push({
			key: 'signoffs',
			title: one
				? `${first.person} is ready for a sign-off`
				: `${q.signOffs.length} sign-offs coming up`,
			detail: one ? `${first.job}. Their next step is yours.` : 'Their next step is yours to tick.',
			href: one
				? `/admin/people/${encodeURIComponent(first.person)}`
				: '/admin/training?view=board',
			icon: 'route'
		});
	}
	return out;
}
