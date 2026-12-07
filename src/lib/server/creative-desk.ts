// The Creative Leaders desk's Today (docs/CREATIVE-SPLIT-PLAN.md step 1): the Needs you rows that
// are Creative work and already exist (shoots stuck on a step, sermon clips waiting for the
// preacher's OK, enquiries that picked Photo or Video or "Not sure yet") plus the hub-wide rows
// (requests, prep, chat, feedback). Nothing here reads the AV rota, the Roster, the Training tab,
// under-18 detail or anyone's contacts but an enquiry's (enquiries.read for Creative). The fuller
// Creative desk (schedule, rota, sign-offs, cover) is step 2.
import { adminQueue, forDesk, type QueueInput, type QueueItem } from '#lib/admin-queue.js';
import { can, type AnyRole, type LeaderTeam } from '#lib/capabilities.js';
import { asksForQueue, reportsForQueue, type ChatViewer } from './chat.js';
import { enquiryJobLine, enquiryTeams, listEnquiries, type Enquiry } from './enquiries.js';
import { eventsForQueue } from './events.js';
import { countNewFeedback } from './feedback.js';
import { newRequestsForQueue } from './media-requests.js';
import { needsForQueue } from './prep.js';
import { shootsForQueue } from './shoot-pipeline.js';
import { countClipsWaiting } from './social-clips.js';
import { youthQueueFor } from './social-youth.js';

/** An event's desk: Creative events are Creative's; every other event stays on the AV desk. */
export const eventDesk = (team: string): LeaderTeam => (team === 'creative' ? 'creative' : 'av');

/** Only the enquiries for this desk (decision 12: by the jobs picked, "Not sure yet" to both). */
export function enquiriesFor<T extends Pick<Enquiry, 'job' | 'jobs'>>(
	list: T[],
	desk: LeaderTeam
): T[] {
	return list.filter((e) => enquiryTeams(e).includes(desk));
}

export interface CreativeDesk {
	items: QueueItem[];
	/** The enquiries behind the rows, for the decision sheet (contact included: leaders only). */
	enquiries: {
		id: string;
		name: string;
		contact: string;
		job: string;
		question: string | null;
		when: string;
		emailed: Enquiry['notify'];
	}[];
}

/** The Creative Today's rows. `roles` must lead Creative (the page checks `requireLead`). */
export async function creativeDesk(
	db: D1Database,
	roles: readonly AnyRole[],
	viewer: ChatViewer,
	today: string,
	day: (iso: string) => string = (iso) => iso
): Promise<CreativeDesk> {
	const quiet = <T>(p: Promise<T>, fallback: T) => p.catch(() => fallback);
	const [waiting, clips, shoots, requests, events, prep, feedback, chatReports, chatAsks, youthQ] =
		await Promise.all([
			can(roles, 'enquiries.read', 'creative')
				? quiet(listEnquiries(db, { status: 'new', limit: 50 }), [])
				: [],
			can(roles, 'clips.approve') ? quiet(countClipsWaiting(db), 0) : 0,
			quiet(shootsForQueue(db, roles, today), []),
			can(roles, 'requests.manage') ? quiet(newRequestsForQueue(db), []) : [],
			quiet(eventsForQueue(db, roles, today), []),
			can(roles, 'prep.manage') ? quiet(needsForQueue(db, new Date(), today), []) : [],
			can(roles, 'feedback.triage') ? quiet(countNewFeedback(db), 0) : 0,
			quiet(reportsForQueue(db, viewer), []),
			quiet(asksForQueue(db, viewer), []),
			quiet(youthQueueFor(db, roles), { waiting: [], endedPosted: 0 })
		]);
	const mine = enquiriesFor(waiting, 'creative').slice(0, 20);
	const input: QueueInput = {
		cant: [],
		asked: 0,
		offers: [],
		weeks: [],
		signOffs: [],
		sync: 'ok',
		enquiries: mine.map((e) => ({
			id: String(e.id),
			name: e.name,
			job: enquiryJobLine(e),
			when: e.createdAt
		})),
		clips,
		shoots,
		requests,
		events: events
			.filter((e) => eventDesk(e.team) === 'creative')
			.map((e) => ({ ...e, day: day(e.date) })),
		prep: prep.map((p) => ({ ...p, day: day(p.sunday) })),
		feedback,
		chatReports,
		chatAsks,
		youth: { waiting: youthQ.waiting.map((w) => w.from), endedPosted: youthQ.endedPosted }
	};
	return {
		items: forDesk(adminQueue(input), 'creative'),
		enquiries: mine.map((e) => ({
			id: String(e.id),
			name: e.name,
			contact: e.contact,
			job: enquiryJobLine(e),
			question: e.question,
			when: e.createdAt,
			emailed: e.notify
		}))
	};
}
