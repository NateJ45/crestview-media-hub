// The registry of everything a coordinator, editor or worship leader can change in the hub.
// It feeds the All content list (/admin/content) and the small "Edit" links on the things
// themselves (components/content/EditThis.svelte). Pure: no server imports.
//
// To add a line for a new editable kind (phase 2 of docs/CONTENT-PLAN.md, or any later one):
//   1. add one object to CONTENT_REGISTRY: a short id, the plain name, a one-line hint, the
//      group it sits in, the admin URL (a page in admin-nav.ts) and the capability that
//      lets someone edit it;
//   2. set `status` to say where "last edited" is read from: { from: 'documents', kind } for
//      a `documents` kind, { from: 'wiki' }, { from: 'media' }, { from: 'gear' }, or null;
//   3. nothing else: the list, its status line and the Edit links pick it up, and
//      content-registry.spec.ts checks the URL and the capability exist.
// Never put people data (contacts, away dates, minors) in a hint or a status.
import { can, type AnyRole, type Capability } from '#lib/capabilities.js';

export type ContentGroup = 'public' | 'booth' | 'academy' | 'team' | 'emails' | 'settings';

/** The headings of the All content list, in order. */
export const CONTENT_GROUPS: { key: ContentGroup; label: string }[] = [
	{ key: 'public', label: 'Public site' },
	{ key: 'booth', label: 'Sundays in the booth' },
	{ key: 'academy', label: 'Academy' },
	{ key: 'team', label: 'Team' },
	{ key: 'emails', label: 'Emails' },
	{ key: 'settings', label: 'Settings' }
];

/** Where "last edited" is read from (src/lib/server/content-status.ts). */
export type ContentStatusSource =
	{ from: 'documents'; kind: string } | { from: 'wiki' } | { from: 'media' } | { from: 'gear' };

export interface ContentItem {
	id: string;
	name: string;
	/** One plain line on what it is. */
	hint: string;
	group: ContentGroup;
	/** The admin page where it is edited. */
	href: string;
	/** Who may edit it (the page's own load checks the same capability). */
	cap: Capability;
	status: ContentStatusSource | null;
}

export const CONTENT_REGISTRY: ContentItem[] = [
	{
		id: 'pages',
		name: 'Public pages',
		hint: 'The pages everyone sees, from Home to Try a Sunday.',
		group: 'public',
		href: '/admin/pages',
		cap: 'pages.edit',
		status: { from: 'documents', kind: 'page' }
	},
	{
		id: 'privacy',
		name: 'Privacy page',
		hint: 'What the hub keeps about people and why. Not public until an admin publishes it.',
		group: 'public',
		href: '/admin/content/privacy',
		cap: 'pages.edit',
		status: { from: 'documents', kind: 'privacy' }
	},
	{
		id: 'media',
		name: 'Pictures',
		hint: 'Photos and clips, with their releases and who approved them.',
		group: 'public',
		href: '/admin/media',
		cap: 'media.upload',
		status: { from: 'media' }
	},
	{
		id: 'checklists',
		name: 'Checklists',
		hint: 'The steps for each job on a Sunday.',
		group: 'booth',
		href: '/admin/wiki?kind=checklists',
		cap: 'checklists.edit',
		status: { from: 'documents', kind: 'checklist' }
	},
	{
		id: 'order',
		name: 'Usual order of service',
		hint: 'How each service usually goes, and what each job does at each point.',
		group: 'booth',
		href: '/admin/content/order',
		cap: 'order.edit',
		status: { from: 'documents', kind: 'order' }
	},
	{
		id: 'panic',
		name: "Something's wrong cards",
		hint: 'What an operator opens mid-service when something breaks.',
		group: 'booth',
		href: '/my/help?view=manage',
		cap: 'panic.edit',
		status: { from: 'documents', kind: 'panic' }
	},
	{
		id: 'gear',
		name: 'Gear',
		hint: "The team's equipment and what each thing is for.",
		group: 'booth',
		href: '/my/gear',
		cap: 'gear.manage',
		status: { from: 'gear' }
	},
	{
		id: 'guides',
		name: 'Guides',
		hint: "The team's written guides, with every change kept.",
		group: 'academy',
		href: '/admin/wiki',
		cap: 'worship.guides',
		status: { from: 'wiki' }
	},
	{
		id: 'courses',
		name: 'Courses',
		hint: 'Lessons and a short final exam for each topic.',
		group: 'academy',
		href: '/admin/wiki?kind=courses',
		cap: 'training.edit',
		status: { from: 'documents', kind: 'course' }
	},
	{
		id: 'paths',
		name: 'Job paths',
		hint: 'The steps someone takes to learn each job.',
		group: 'academy',
		href: '/admin/wiki?kind=paths',
		cap: 'training.edit',
		status: { from: 'documents', kind: 'path' }
	},
	{
		id: 'links',
		name: 'Training links',
		hint: 'The free videos and courses we point people to: Learn, Creative lessons, Brush up and Churchfront.',
		group: 'academy',
		href: '/admin/wiki?kind=links',
		cap: 'training.edit',
		status: { from: 'documents', kind: 'links' }
	},
	{
		id: 'glossary',
		name: 'Glossary terms',
		hint: 'Words with a dotted underline in guides and lessons, and the short meaning a tap shows.',
		group: 'academy',
		href: '/admin/content/terms',
		cap: 'glossary.edit',
		status: { from: 'documents', kind: 'glossary' }
	},
	// The daily verse is on no screen, so it is not offered here. Its page, words and
	// documents are kept (/admin/content/verses).
	{
		id: 'staff',
		name: 'Church staff',
		hint: 'The church staff listed under the team in the team directory: name, job title and work email.',
		group: 'team',
		href: '/admin/content/staff',
		cap: 'staff.edit',
		status: { from: 'documents', kind: 'staff' }
	},
	{
		id: 'shoot-templates',
		name: 'Shoot templates',
		hint: 'The starting points on Post a shoot: Christmas Eve, Easter, a baptism and more, each with a shot list.',
		group: 'team',
		href: '/admin/content/shoot-templates',
		cap: 'shoots.manage',
		status: { from: 'documents', kind: 'shoot-template' }
	},
	{
		id: 'shoot-reminders',
		name: 'Shoot reminders',
		hint: 'The notes people get before and after a shoot they hold a spot on: a few days out, how to prepare, time to go, back up, upload and kit.',
		group: 'team',
		href: '/admin/content/shoot-reminders',
		cap: 'shoots.manage',
		status: { from: 'documents', kind: 'shoot-reminder' }
	},
	{
		id: 'social',
		name: 'Social lists',
		hint: 'Checklists, hooks, caption formulas, posting rules, the format library and the playbook for the social desk.',
		group: 'team',
		href: '/admin/content/social',
		cap: 'social.manage',
		status: { from: 'documents', kind: 'social-list' }
	},
	{
		id: 'brand',
		name: 'Brand kit',
		hint: 'Logos, colours, fonts, templates, do and don’t and the voice note for anyone making a graphic.',
		group: 'team',
		href: '/admin/content/brand',
		cap: 'brand.edit',
		status: { from: 'documents', kind: 'brand-list' }
	},
	{
		id: 'news',
		name: 'Team news',
		hint: 'Short updates that show on My Sundays.',
		group: 'team',
		href: '/my/news?manage=1',
		cap: 'news.write',
		status: { from: 'documents', kind: 'announcement' }
	},
	{
		id: 'note',
		name: 'Leaders note',
		hint: "One short note on everyone's home. It opens once for each person, then folds to one line.",
		group: 'team',
		href: '/admin/content/note',
		cap: 'news.edit',
		status: { from: 'documents', kind: 'note' }
	},
	{
		id: 'invites',
		name: 'Invitations',
		hint: 'The "Try something new" cards on home: who is looking for people, and what Social says.',
		group: 'team',
		href: '/admin/content/invites',
		cap: 'pages.edit',
		status: { from: 'documents', kind: 'invite' }
	},
	{
		id: 'first-sunday',
		name: 'First Sunday pack',
		hint: 'What a newcomer reads before they come.',
		group: 'team',
		href: '/admin/first-sunday',
		cap: 'firstSunday.edit',
		status: { from: 'documents', kind: 'first-sunday' }
	},
	{
		id: 'meetings',
		name: 'Meetings',
		hint: 'Team meetings and rehearsals.',
		group: 'team',
		href: '/my/events?tab=meetings',
		cap: 'meetings.edit',
		status: { from: 'documents', kind: 'meeting' }
	},
	{
		id: 'library',
		name: 'Documents and manuals',
		hint: "The team's document library: manuals, wiring and procedures.",
		group: 'team',
		href: '/admin/wiki?kind=documents',
		cap: 'library.manage',
		status: null
	},
	{
		id: 'teams',
		name: 'Teams',
		hint: 'Add a team, rename it, retire it or bring it back. Its people and leaders are set in Roles.',
		group: 'team',
		href: '/admin/people/roles?view=teams',
		cap: 'teams.manage',
		status: null
	},
	{
		id: 'emails',
		name: 'Emails',
		hint: 'Words, picture, send time and on or off for each email the hub sends.',
		group: 'emails',
		href: '/admin/emails',
		cap: 'emails.edit',
		status: { from: 'documents', kind: 'email' }
	},
	{
		id: 'settings',
		name: 'Links and checks',
		hint: 'The Watch page player, and which trainers still say "Being checked".',
		group: 'settings',
		href: '/admin/content/settings',
		cap: 'settings.edit',
		status: { from: 'documents', kind: 'settings' }
	},
	{
		id: 'field-cards',
		name: 'Field cards',
		hint: 'The Photo and Video recipe cards for people who have never held a camera.',
		group: 'team',
		href: '/admin/content/field-cards',
		cap: 'fieldcards.edit',
		status: { from: 'documents', kind: 'field-card' }
	},
	{
		id: 'minor-words',
		name: 'Under-18 consent words',
		hint: 'One plain sentence under each consent switch on the under-18 card: what the hub does with each answer.',
		group: 'settings',
		href: '/admin/content/minor-words',
		cap: 'minors.manage',
		status: { from: 'documents', kind: 'minor-words' }
	},
	{
		id: 'jobs',
		name: 'Job wording',
		hint: 'What each job says on the public site: what it is, when, what you need, the button.',
		group: 'public',
		href: '/admin/content/jobs',
		cap: 'pages.edit',
		status: { from: 'documents', kind: 'job' }
	}
];

/** The registry rows these roles may edit, in registry order. */
export function contentFor(roles: readonly AnyRole[]): ContentItem[] {
	return CONTENT_REGISTRY.filter((c) => can(roles, c.cap));
}

/** The admin URL for an item, or null when these roles may not edit it (so no link shows). */
export function editLinkFor(
	id: string,
	roles: readonly AnyRole[] | null | undefined
): string | null {
	const item = CONTENT_REGISTRY.find((c) => c.id === id);
	return item && can(roles, item.cap) ? item.href : null;
}
