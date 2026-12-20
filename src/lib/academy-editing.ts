// Academy editing (/admin/wiki): the kinds on the page and who may open each. Pure, so the page
// and the server share one list. Each kind is the list page it came from and keeps its own
// capability (docs/FEATURE-RULES.md "Academy editing").
import { can, type AnyRole } from './capabilities.js';

/** The kinds, in the order the "Show" menu lists them (`all` comes first, on its own). */
export const ACADEMY_KINDS = [
	'guides',
	'courses',
	'paths',
	'checklists',
	'documents',
	'links',
	'questions'
] as const;
export type AcademyKind = (typeof ACADEMY_KINDS)[number];

/** What the "Show" menu calls each kind. */
export const ACADEMY_KIND_WORDS: Record<AcademyKind | 'all', string> = {
	all: 'Everything',
	guides: 'Guides',
	courses: 'Courses',
	paths: 'Learning paths',
	checklists: 'Checklists',
	documents: 'Documents',
	links: 'Training links',
	questions: 'Questions to check'
};

/** Which kinds a person may open: one capability each, as on the old pages. */
export function academyParts(roles: readonly AnyRole[]): Record<AcademyKind, boolean> {
	return {
		guides: can(roles, 'worship.guides'),
		courses: can(roles, 'training.edit'),
		paths: can(roles, 'training.edit'),
		checklists: can(roles, 'checklists.edit'),
		documents: can(roles, 'library.manage'),
		links: can(roles, 'training.edit'),
		questions: can(roles, 'courses.review')
	};
}
export type AcademyParts = ReturnType<typeof academyParts>;
