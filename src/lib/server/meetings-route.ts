// The leaders' Meetings view of /my/events (it was /admin/meetings; that address forwards here and
// still exports the action). Meetings: every meeting and rehearsal with its day and who has answered. "New meeting" asks
// for a title, starts a draft and opens its editor. Archived ones are listed apart.
// Layout guards do not cover form actions, so the action checks the capability again.
import { env } from 'cloudflare:workers';
import { fail, redirect } from '@sveltejs/kit';
import { audienceWords } from '#lib/announcements.js';
import { MEETING_KIND, readMeetingMeta, timeRange } from '#lib/meetings.js';
import { todayIso } from '#lib/server/db.js';
import { DOC_PROBLEM_WORDS, listDocuments } from '#lib/server/documents.js';
import { requireCan } from '#lib/server/guards.js';
import { createMeeting, rsvpCounts } from '#lib/server/meetings.js';
import { can } from '#lib/capabilities.js';
import { minorsNow } from '#lib/server/minors.js';
import type { Action, Actions } from '@sveltejs/kit';

export async function meetingsDesk(locals: App.Locals) {
	const today = todayIso();
	const [docs, answers, minors] = await Promise.all([
		listDocuments(env.DB, MEETING_KIND, { includeArchived: true }),
		rsvpCounts(env.DB),
		// Who gets the under-18 marker beside their answer (minors.read only).
		can(locals.roles, 'minors.read') ? minorsNow(env.DB, today) : null
	]);
	const items = docs.map((d) => {
		const m = readMeetingMeta(d.published?.meta ?? d.meta);
		const a = answers.get(d.slug) ?? { yes: [], no: [] };
		return {
			slug: d.slug,
			title: d.published?.title ?? d.title,
			state:
				d.status === 'archived'
					? ('archived' as const)
					: d.status === 'draft'
						? ('draft' as const)
						: d.hasChanges
							? ('changes' as const)
							: ('live' as const),
			date: m.date,
			past: !!m.date && m.date < today,
			times: m.start && m.end ? timeRange(m) : '',
			place: m.place,
			audience: audienceWords(m.audience),
			yes: a.yes,
			no: a.no
		};
	});
	// Soonest first; a draft with no day yet leads.
	items.sort((a, b) => a.date.localeCompare(b.date));
	return {
		under18: minors ? [...minors.keys()] : [],
		upcoming: items.filter((i) => i.state !== 'archived' && !i.past),
		past: items.filter((i) => i.state !== 'archived' && i.past).reverse(),
		archived: items.filter((i) => i.state === 'archived')
	};
}

export type MeetingsDesk = Awaited<ReturnType<typeof meetingsDesk>>;

/** The old /admin/meetings load: its own refusal, then the desk. */
export async function meetingsDeskForPage(locals: App.Locals, url: URL) {
	requireCan(locals, 'meetings.edit', url);
	return meetingsDesk(locals);
}

/** One writer for both addresses: a title, a draft, and the editor opens. */
export const startMeeting: Action = async ({ request, locals, url }) => {
	const { rota } = requireCan(locals, 'meetings.edit', url);
	const title = String((await request.formData()).get('title') ?? '')
		.replace(/\s+/g, ' ')
		.trim();
	if (!title) return fail(400, { message: 'Give it a short title first.', title });
	if (title.length > 120) return fail(400, { message: 'Keep the title under 120 letters.', title });
	const r = await createMeeting(env.DB, title, rota);
	if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem], title });
	redirect(303, `/admin/meetings/${r.doc.slug}`);
};

/** The old /admin/meetings actions, kept for a tab left open on the old build. */
export const meetingActions: Actions = { start: startMeeting };
