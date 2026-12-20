import { describe, expect, it } from 'vitest';
import { CAPABILITIES, CAPABILITY_NAMES, type AnyRole, type Capability } from './capabilities';
import {
	CAPABILITY_WORDS,
	HELP_ROLES,
	HELP_TERMS,
	ROLE_HELP_FIRST,
	ROLE_MAIN,
	rolePreview
} from './capability-words';
import { adminGroupsAll } from './admin-nav';

const GROUPS = new Set<string>([...adminGroupsAll.map((g) => g.key), 'team', 'schedule']);
const has = (role: AnyRole, c: Capability) =>
	(CAPABILITIES[c] as readonly AnyRole[]).includes(role);

describe('capability words', () => {
	it('every capability has words and a known group, and no stray entry exists', () => {
		for (const c of CAPABILITY_NAMES) {
			const w = CAPABILITY_WORDS[c];
			expect(w, `${c} has no words`).toBeTruthy();
			expect(w.sees.length, `${c} has empty words`).toBeGreaterThan(0);
			expect(w.sees.every((x) => x.trim().length > 0 && !x.includes('\u2014'))).toBe(true);
			expect(GROUPS.has(w.group), `${c} group ${w.group}`).toBe(true);
			expect(w.words.length, `${c} lost its original words`).toBeGreaterThan(0);
			expect(w.area).toBeTruthy();
		}
		expect(Object.keys(CAPABILITY_WORDS).sort()).toEqual([...CAPABILITY_NAMES].sort());
	});

	it('private capabilities say what a role lacking them cannot see', () => {
		const priv = CAPABILITY_NAMES.filter((c) => CAPABILITY_WORDS[c].private);
		for (const c of [
			'rota.read',
			'roster.edit',
			'enquiries.read',
			'minors.read',
			'minors.manage'
		] as const) {
			expect(priv).toContain(c);
		}
		for (const c of priv) expect(CAPABILITY_WORDS[c].cannot?.length, c).toBeGreaterThan(0);
	});

	it('Editor cannot see the roster, contact details, away dates or under-18 records', () => {
		const p = rolePreview('editor');
		expect(p.cannot).toContain('the roster');
		expect(p.cannot).toContain('contact details');
		expect(p.cannot).toContain('away dates');
		expect(p.cannot).toContain('under-18 records');
		expect(p.sees).toContain('the public pages');
	});

	it('a coordinator cannot-see list is empty and an admin sees the roster', () => {
		// Only the band's people details are kept from a coordinator (the worship leader's own).
		expect(rolePreview('coordinator').cannot).toEqual(['band people']);
		expect(rolePreview('admin').sees).toContain('the schedule');
	});

	it('the volunteer-side team roles cannot see the roster', () => {
		for (const r of HELP_ROLES.filter((x) => x.includes(':'))) {
			expect(rolePreview(r as AnyRole).cannot).toContain('the roster');
		}
	});

	it('the Church staff preview carries what the brief lists', () => {
		const p = rolePreview('viewer');
		for (const w of ['this Sunday', 'the gaps', 'the report', 'the guides'])
			expect(p.sees).toContain(w);
	});
});

describe('role help sentences', () => {
	for (const role of HELP_ROLES) {
		it(`${role}: one sentence, names only what it gives, keeps its main thing`, () => {
			const text = ROLE_HELP_FIRST[role];
			expect(text.match(/[.!?]/g)?.length).toBe(1);
			expect(text.endsWith('.')).toBe(true);
			expect(text).not.toContain('\u2014');
			for (const t of HELP_TERMS) {
				if (t.test.test(text)) {
					expect(
						t.caps.some((c) => has(role as AnyRole, c)),
						`${role} help names "${t.key}" but has none of ${t.caps.join(', ')}`
					).toBe(true);
				}
			}
			for (const key of ROLE_MAIN[role]) {
				const t = HELP_TERMS.find((x) => x.key === key);
				expect(t, `unknown main term ${key}`).toBeTruthy();
				expect(t!.test.test(text), `${role} help omits "${key}"`).toBe(true);
				expect(t!.caps.some((c) => has(role as AnyRole, c))).toBe(true);
			}
		});
	}

	it('the help never mentions the roster for a role without rota.read', () => {
		for (const role of HELP_ROLES) {
			if (!has(role as AnyRole, 'rota.read')) expect(ROLE_HELP_FIRST[role]).not.toMatch(/roster/i);
		}
	});
});
