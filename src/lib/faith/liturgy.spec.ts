import { describe, expect, it } from 'vitest';
import {
	blockWords,
	classifyHeading,
	isDoxology,
	isTitle,
	joinWraps,
	liturgyBlocks,
	officePart,
	splitAmen,
	splitCite
} from './liturgy.js';

// Placeholder words only: the shapes of a prayer book, never its text.
const same = (text: string) =>
	text
		.replace(/\s*\*\s*/g, ' * ')
		.replace(/\s+/g, ' ')
		.trim();

describe('liturgyBlocks sorts lines without losing a word', () => {
	it('reads speaker lines and marks the response', () => {
		const b = liturgyBlocks('Officiant: Alpha beta gamma.\nPeople: Delta epsilon.');
		expect(b).toEqual([
			{
				kind: 'speaker',
				who: 'Officiant',
				mark: 'Officiant:',
				text: 'Alpha beta gamma.',
				response: false
			},
			{ kind: 'speaker', who: 'People', mark: 'People:', text: 'Delta epsilon.', response: true }
		]);
	});

	it('reads versicles and responses', () => {
		const b = liturgyBlocks('V. Alpha beta;\nR. Gamma delta.');
		expect(b.map((x) => (x.kind === 'speaker' ? [x.who, x.response] : x.kind))).toEqual([
			['V.', false],
			['R.', true]
		]);
	});

	it('gives the line under a lone speaker name to that speaker', () => {
		const b = liturgyBlocks('Officiant\nAlpha beta.\nPeople\nGamma delta.');
		expect(b).toEqual([
			{
				kind: 'speaker',
				who: 'Officiant',
				mark: 'Officiant',
				text: 'Alpha beta.',
				response: false
			},
			{ kind: 'speaker', who: 'People', mark: 'People', text: 'Gamma delta.', response: true }
		]);
	});

	it('splits a verse at the asterisk and joins its wrapped halves', () => {
		const b = liturgyBlocks('Alpha beta gamma delta,\nepsilon zeta; *\neta theta\niota kappa.', {
			psalm: true
		});
		expect(b).toEqual([
			{ kind: 'verse', a: 'Alpha beta gamma delta, epsilon zeta;', b: 'eta theta iota kappa.' }
		]);
	});

	it('starts a new verse at a capitalised line after a second half', () => {
		const b = liturgyBlocks('Alpha beta *\ngamma delta.\nEpsilon zeta *\neta theta.', {
			psalm: true
		});
		expect(b.map((x) => x.kind)).toEqual(['verse', 'verse']);
	});

	it('reads a verse with the asterisk in the middle of one line', () => {
		expect(liturgyBlocks('Alpha beta * gamma delta.')).toEqual([
			{ kind: 'verse', a: 'Alpha beta', b: 'gamma delta.' }
		]);
	});

	it('keeps a capitalised wrap of a second half with its verse', () => {
		const b = liturgyBlocks('Alpha beta, *\ngamma delta,\nO Epsilon zeta.\nEta theta *\niota.', {
			psalm: true
		});
		expect(b).toEqual([
			{ kind: 'verse', a: 'Alpha beta,', b: 'gamma delta, O Epsilon zeta.' },
			{ kind: 'verse', a: 'Eta theta', b: 'iota.' }
		]);
	});

	it('reads a psalm title with its number and incipit', () => {
		expect(liturgyBlocks('Psalm 42 Alpha beta\nGamma delta *\nepsilon.')[0]).toEqual({
			kind: 'psalm',
			n: '42',
			incipit: 'Alpha beta'
		});
	});

	it('reads a section heading inside a psalm', () => {
		expect(liturgyBlocks('Aleph Alpha beta\nGamma *\ndelta.', { psalm: true })[0]).toEqual({
			kind: 'section',
			text: 'Aleph Alpha beta'
		});
	});

	it('reads rubric lines and a citation on its own line', () => {
		const b = liturgyBlocks('Alpha beta gamma.\nMark 1:2\nA hymn may be sung.');
		expect(b.map((x) => x.kind)).toEqual(['para', 'cite', 'rubric']);
	});

	it('reads a short heading inside the text', () => {
		const b = liturgyBlocks('The Song of Alpha\nGamma delta epsilon.');
		expect(b[0]).toEqual({ kind: 'title', text: 'The Song of Alpha' });
	});

	it('joins hard-wrapped prose but keeps short lines apart', () => {
		const long = 'Alpha beta gamma delta epsilon zeta eta theta iota kappa lambda';
		const b = liturgyBlocks(`${long}\nmu nu xi.\nOmicron pi,\nRho sigma.`);
		expect(b).toEqual([
			{ kind: 'para', lines: [`${long} mu nu xi.`, 'Omicron pi,', 'Rho sigma.'] }
		]);
	});

	it('keeps every word of a mixed text, in order', () => {
		const text = [
			'Officiant: Alpha beta.',
			'People: Gamma delta.',
			'A psalm is said.',
			'Psalm 7 Alpha beta',
			'Gamma delta, *',
			'epsilon zeta.',
			'Glory to the Father: *',
			'eta theta. Amen.',
			'Unplaced line with odd marks ~ 123',
			'V. Iota;',
			'R. Kappa.'
		].join('\n');
		expect(same(blockWords(liturgyBlocks(text)))).toBe(same(text));
	});

	it('draws anything it cannot place as a plain paragraph', () => {
		expect(liturgyBlocks('lowercase start ~ odd 12')).toEqual([
			{ kind: 'para', lines: ['lowercase start ~ odd 12'] }
		]);
	});

	it('never returns an empty block for blank input', () => {
		expect(liturgyBlocks('\n\n')).toEqual([]);
	});
});

describe('office parts and helpers', () => {
	it('sorts a heading into speaker, citation, psalm or rubric', () => {
		expect(classifyHeading('Officiant and People')).toEqual({
			kind: 'label',
			who: 'Officiant and People',
			response: true
		});
		expect(classifyHeading('Luke 1:2-3')?.kind).toBe('cite');
		expect(classifyHeading('Psalm 4 Alpha beta')?.kind).toBe('psalm');
		expect(classifyHeading('A hymn may be sung.')?.kind).toBe('rubric');
		expect(classifyHeading('')).toBeNull();
	});

	it('joins a rubric heading with the line that carries it on', () => {
		const b = officePart(
			'The Officiant begins with one of these,',
			'or with that one.\nAlpha beta.'
		);
		expect(b).toEqual([
			{ kind: 'rubric', text: 'The Officiant begins with one of these, or with that one.' },
			{ kind: 'para', lines: ['Alpha beta.'] }
		]);
	});

	it('splits a closing Amen and a trailing citation without changing words', () => {
		expect(splitAmen('Alpha beta. Amen.')).toEqual(['Alpha beta.', 'Amen.']);
		expect(splitAmen('Alpha beta.')).toEqual(['Alpha beta.', '']);
		expect(splitCite('Alpha beta. Romans 1:2')).toEqual(['Alpha beta.', 'Romans 1:2']);
		expect(splitCite('Alpha beta Romans 1:2')).toEqual(['Alpha beta Romans 1:2', '']);
	});

	it('knows the Gloria and short headings', () => {
		expect(isDoxology('Glory to the Father, alpha')).toBe(true);
		expect(isDoxology('Alpha beta')).toBe(false);
		expect(isTitle('A Collect for Alpha', 'Beta gamma.')).toBe(true);
		expect(isTitle('He was alpha by the beta', 'Gamma.')).toBe(false);
		expect(isTitle('Alpha Beta', 'carries on')).toBe(false);
	});

	it('joins wraps only where a line carries on', () => {
		expect(joinWraps(['Alpha beta', 'gamma.', 'Delta.'])).toEqual(['Alpha beta gamma.', 'Delta.']);
		// a short line set on purpose stays a line, even before a lower-case one
		expect(joinWraps(['Alpha beta,', 'gamma delta,'])).toEqual(['Alpha beta,', 'gamma delta,']);
	});
});
