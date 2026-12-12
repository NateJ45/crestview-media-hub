// The message menu keeps one order: reactions row, Reply group, copies, keep-for-later, Edit,
// the room's own items, Report, then the danger items (moved last by menuGroups).
import { describe, expect, it } from 'vitest';
import { menuGroups, type CtxItem } from './context-menu.js';
import { messageMenuGroups } from './chat-menu.js';

const item = (label: string, danger = false): CtxItem => ({ label, danger });

describe('the message menu order', () => {
	const all = [
		'Take down',
		'Report to the leaders',
		'Mark as announcement',
		'Edit',
		'Mark unread from here',
		'Pin to the room',
		'Copy link to message',
		'Save message',
		'Copy text',
		'Forward',
		'Hide'
	].map((l) => item(l, l === 'Take down' || l === 'Hide'));

	it('sorts items into the groups, whatever order they arrive in', () => {
		const g = messageMenuGroups(all);
		expect(g.forward.map((i) => i.label)).toEqual(['Forward']);
		expect(g.copies.map((i) => i.label)).toEqual(['Copy link to message', 'Copy text']);
		expect(g.keep.map((i) => i.label).sort()).toEqual(
			['Mark unread from here', 'Pin to the room', 'Save message'].sort()
		);
		expect(g.edits.map((i) => i.label)).toEqual(['Edit']);
		expect(g.rest.map((i) => i.label)).toEqual(['Take down', 'Mark as announcement', 'Hide']);
		expect(g.report.map((i) => i.label)).toEqual(['Report to the leaders']);
	});

	it('draws reactions first, Reply and friends next, and the danger items last', () => {
		const g = messageMenuGroups(all);
		const groups = menuGroups({
			label: 'Message from Sam',
			groups: [
				[
					{ label: 'React with 👍', emoji: '👍' },
					{ label: 'More reactions', row: true }
				],
				[item('Reply'), item('Reply in thread'), ...g.forward],
				g.copies,
				g.keep,
				g.edits,
				g.rest,
				g.report
			]
		});
		const names = groups.map((x) => x.map((i) => i.label));
		expect(names[0][0]).toBe('React with 👍');
		expect(names[1]).toEqual(['Reply', 'Reply in thread', 'Forward']);
		expect(names[2]).toEqual(['Copy link to message', 'Copy text']);
		expect(names.at(-1)).toEqual(['Take down', 'Hide']);
		expect(names.at(-2)).toEqual(['Report to the leaders']);
		// Mark unread from here sits with Save and Pin, before Edit.
		const at = (l: string) => names.findIndex((x) => x.includes(l));
		expect(at('Mark unread from here')).toBeLessThan(at('Edit'));
		expect(at('Save message')).toBe(at('Mark unread from here'));
	});
});
