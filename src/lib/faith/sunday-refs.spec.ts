import { describe, expect, it } from 'vitest';
import { refsIn, sundayRefs } from './sunday-refs.js';
import type { OrderLine } from '#lib/worship.js';

const line = (p: Partial<OrderLine>): OrderLine => ({
	heading: 'SONG',
	title: '',
	who: '',
	hymn: null,
	notes: [],
	kind: 'song' as OrderLine['kind'],
	...p
});

describe('refsIn', () => {
	it('finds verses, ranges and chapters, and drops what is not a book', () => {
		expect(refsIn('Isaiah 40:1-5; Luke 3:1-6')).toEqual(['Isaiah 40:1-5', 'Luke 3:1-6']);
		expect(refsIn('Psalm 23')).toEqual(['Psalm 23']);
		expect(refsIn('Sunday 12 and Welcome 3')).toEqual([]);
	});
});

describe('sundayRefs', () => {
	it('takes readings first, then the sermon, once each', () => {
		const order = {
			header: ['Sermon: Placeholder, Luke 3:1-6'],
			items: [
				line({
					heading: 'SCRIPTURE READING',
					kind: 'read' as OrderLine['kind'],
					notes: ['Isaiah 40:1-5']
				}),
				line({ heading: 'SERMON', kind: 'word' as OrderLine['kind'], notes: ['Luke 3:1-6'] }),
				line({ heading: 'HYMN', title: 'Placeholder Hymn' })
			]
		};
		expect(sundayRefs(order)).toEqual(['Isaiah 40:1-5', 'Luke 3:1-6']);
	});
	it('gives nothing for no order or no reference', () => {
		expect(sundayRefs(null)).toEqual([]);
		expect(sundayRefs({ header: [], items: [line({ heading: 'WELCOME' })] })).toEqual([]);
	});
});
