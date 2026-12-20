// The quiet Edit links where the words show (step 11, part 4): each goes only to people who may
// edit that list, and each place really carries its link. Placeholder roles only.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { can, type AnyRole } from './capabilities.js';
import { editLinkFor } from './content-registry.js';

const roles = (...r: AnyRole[]): AnyRole[] => r;
const who = {
	volunteer: roles('volunteer'),
	pastor: roles('guest', 'pastor'),
	viewer: roles('guest', 'viewer'),
	creativeMember: roles('volunteer', 'creative:member'),
	creativeLead: roles('volunteer', 'creative:lead'),
	youthLead: roles('volunteer', 'youth:lead'),
	coordinator: roles('volunteer', 'coordinator'),
	admin: roles('volunteer', 'admin')
};
const src = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

describe('who gets each Edit link', () => {
	it('shoot templates and reminders: shoots.manage', () => {
		for (const id of ['shoot-templates', 'shoot-reminders']) {
			for (const k of ['creativeLead', 'coordinator', 'admin'] as const)
				expect(editLinkFor(id, who[k])).toBe(`/admin/content/${id}`);
			for (const k of ['volunteer', 'pastor', 'viewer', 'creativeMember', 'youthLead'] as const)
				expect(editLinkFor(id, who[k])).toBeNull();
		}
	});

	it('church staff: staff.edit, and the consent words: minors.manage', () => {
		for (const [id, cap] of [
			['staff', 'staff.edit'],
			['minor-words', 'minors.manage']
		] as const)
			for (const k of Object.keys(who) as (keyof typeof who)[])
				expect(editLinkFor(id, who[k]) !== null).toBe(can(who[k], cap));
		expect(editLinkFor('staff', who.volunteer)).toBeNull();
		expect(editLinkFor('minor-words', who.pastor)).toBeNull();
	});

	it('social lists: main lists with social.manage, youth lists with social.youth.approve', () => {
		for (const k of Object.keys(who) as (keyof typeof who)[]) {
			expect(editLinkFor('social', who[k]) !== null).toBe(can(who[k], 'social.manage'));
		}
		expect(can(who.youthLead, 'social.youth.approve')).toBe(true);
		expect(can(who.volunteer, 'social.youth.approve')).toBe(false);
		expect(editLinkFor('social', who.youthLead)).toBeNull();
	});
});

describe('each place carries its link, gated by the registry or the capability', () => {
	const places: [string, RegExp[]][] = [
		[
			'src/lib/components/shoots/ShootFields.svelte',
			[/editLinkFor\('shoot-templates'/, /<EditThis/]
		],
		[
			'src/routes/(team)/my/shoots/+page.svelte',
			[/editLinkFor\('shoot-reminders'/, /menu=\{reminderEdit/]
		],
		[
			'src/lib/components/profile/StaffList.svelte',
			[/editLinkFor\('staff'/, /<EditThis/, /preview \? null/]
		],
		[
			'src/lib/components/safeguarding/Under18Desk.svelte',
			[/editLinkFor\('minor-words'/, /menu: wordsEdit/]
		],
		[
			'src/routes/(team)/my/social/[id]/+page.svelte',
			[
				/editLinkFor\('social'/,
				/can\(page\.data\.myRoles, 'social\.youth\.approve'\)/,
				/editHooks=/,
				/edit=\{/
			]
		],
		[
			'src/lib/components/social/CaptionHelp.svelte',
			[/<EditThis href=\{editHooks\}/, /<EditThis href=\{editCaptions\}/]
		],
		['src/lib/components/social/PostChecklist.svelte', [/<EditThis href=\{edit\}/]]
	];
	for (const [file, patterns] of places)
		it(file, () => {
			const s = src(file);
			for (const p of patterns) expect(s).toMatch(p);
		});
});
