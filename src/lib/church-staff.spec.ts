// Church staff list rules: an empty default, the field checks and what the directory gets.
// Placeholder names and example.com addresses only.
import { describe, expect, it } from 'vitest';
import {
	defaultStaffItems,
	filterStaff,
	isEmail,
	resolveStaff,
	toStaff,
	cleanStaffItems,
	staffPhotoFor,
	staffPhotoSrc,
	validateStaffItems
} from './church-staff';

const sam = { id: 'a', name: 'Sam Example', title: 'Office manager', email: 'sam@example.com' };
const pat = { id: 'b', name: 'Pat Example', title: 'Director of Music', email: '' };

describe('staffPhotoFor', () => {
	const s = (name: string, photo = 'b'.repeat(32)) => ({
		id: name,
		name,
		title: '',
		email: '',
		photo
	});
	it('matches by surname and the rota or first name, skipping titles', () => {
		expect(staffPhotoFor({ rota: 'Sam', full: 'Samantha Example' }, [s('Sam Example')])).toBe(
			'b'.repeat(32)
		);
		expect(staffPhotoFor({ rota: 'Sam', full: 'Sam Example' }, [s('Pastor Sam Example')])).toBe(
			'b'.repeat(32)
		);
	});
	it('gives nothing for no match, two matches, no photo or no surname', () => {
		expect(staffPhotoFor({ rota: 'Sam', full: 'Sam Example' }, [s('Pat Example')])).toBe('');
		expect(
			staffPhotoFor({ rota: 'Sam', full: 'Sam Example' }, [s('Sam Example'), s('Sam  Example')])
		).toBe('');
		expect(staffPhotoFor({ rota: 'Sam', full: 'Sam Example' }, [s('Sam Example', '')])).toBe('');
		expect(staffPhotoFor({ rota: 'Sam', full: 'Sam' }, [s('Sam Example')])).toBe('');
	});
	it('with no full name, matches a two-word rota name inside one staff name', () => {
		const one = [s('Pastor Sam Jo Example')];
		expect(staffPhotoFor({ rota: 'Sam Jo', full: '' }, one)).toBe('b'.repeat(32));
		expect(staffPhotoFor({ rota: 'Sam Jo', full: '' }, [...one, s('Sam Jo Other')])).toBe('');
		expect(staffPhotoFor({ rota: 'Sam Jo', full: '' }, [s('Sam Jo')])).toBe('');
	});
});

describe('church staff list', () => {
	it('starts empty, so the directory shows no section', () => {
		expect(defaultStaffItems()).toEqual([]);
		expect(resolveStaff(undefined)).toEqual([]);
		expect(resolveStaff(null)).toEqual([]);
		expect(resolveStaff({ items: 'nope' })).toEqual([]);
	});

	it('accepts an empty list and a valid one', () => {
		expect(validateStaffItems([]).ok).toBe(true);
		const r = validateStaffItems([sam, pat]);
		expect(r.ok && r.items.map((i) => i.name)).toEqual(['Sam Example', 'Pat Example']);
	});

	it('refuses a missing name and a bad email, beside the field', () => {
		const r = validateStaffItems([{ id: 'x', name: '', title: 'Pastor', email: 'not an email' }]);
		expect(r.ok).toBe(false);
		if (!r.ok) {
			expect(r.problems.x.name).toBeTruthy();
			expect(r.problems.x.email).toBe('Check the email address.');
		}
		expect(validateStaffItems('nope').ok).toBe(false);
	});

	it('checks emails plainly', () => {
		expect(isEmail('sam@example.com')).toBe(true);
		for (const bad of ['sam', 'sam@', '@example.com', 'sam @example.com', 'a@b', '<a@b.c>'])
			expect(isEmail(bad)).toBe(false);
	});

	it('gives the directory live people with a name, in the list order, and drops unknown keys', () => {
		const out = toStaff([
			{ ...sam, phone: '555' } as never,
			{ ...pat, archived: true },
			{ id: 'c', name: 'Jordan Example', title: '', email: '' }
		]);
		expect(out).toEqual([
			{
				id: 'a',
				name: 'Sam Example',
				title: 'Office manager',
				email: 'sam@example.com',
				photo: ''
			},
			{ id: 'c', name: 'Jordan Example', title: '', email: '', photo: '' }
		]);
		expect(resolveStaff({ items: [{ id: 'z', name: '', email: 'bad' }] })).toEqual([]);
	});

	it('filters by name or job title', () => {
		const staff = toStaff([sam, pat]);
		expect(filterStaff(staff, '').length).toBe(2);
		expect(filterStaff(staff, 'music').map((s) => s.id)).toEqual(['b']);
		expect(filterStaff(staff, 'SAM').map((s) => s.id)).toEqual(['a']);
		expect(filterStaff(staff, 'nobody')).toEqual([]);
	});

	it('keeps a valid photo id and drops anything else', () => {
		const good = 'a'.repeat(32);
		const out = cleanStaffItems([
			{ ...sam, photo: good },
			{ ...pat, photo: '../../avatars/x' },
			{ id: 'c', name: 'Jordan Example', photo: 'A'.repeat(32) },
			{ id: 'd', name: 'Alex Example', photo: 42 }
		]);
		expect(out.map((i) => i.photo)).toEqual([good, undefined, undefined, undefined]);
		expect(toStaff(out).map((s) => s.photo)).toEqual([good, '', '', '']);
	});

	it('serves photos from the staff route at the avatar sizes', () => {
		const id = 'b'.repeat(32);
		expect(staffPhotoSrc(id, 56)).toBe(`/staff-photo/${id}/256`);
		expect(staffPhotoSrc(id, 32)).toBe(`/staff-photo/${id}/96`);
	});
});
