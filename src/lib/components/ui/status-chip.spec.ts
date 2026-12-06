import { describe, expect, it } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import StatusChip from './StatusChip.svelte';
import StatusMark from './StatusMark.svelte';
import TrainingChip from './TrainingChip.svelte';

const words = (text: string) => createRawSnippet(() => ({ render: () => `<span>${text}</span>` }));

describe('StatusChip markup', () => {
	it("reads a key's word and hides its glyph from a screen reader", () => {
		const { body } = render(StatusChip, { props: { state: 'state-not-yet' } });
		expect(body).toContain('Not yet');
		expect(body).toMatch(/class="gl[^"]*" aria-hidden="true"/);
		expect(body).toContain('data-state="state-not-yet"');
		expect(body).toMatch(/class="sc chip[^"]*outline/);
		// A broken ring, never a whole hollow circle that reads as an empty radio button.
		expect(body).toContain('M8.56 3.69');
		expect(body).not.toContain('M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z');
	});

	it("lets a label replace the key's word", () => {
		const { body } = render(StatusChip, {
			props: { state: 'state-cant', label: "Sam can't make it", variant: 'text' }
		});
		expect(body).toContain("Sam can't make it");
		expect(body).not.toContain('>Can&#39;t make it<');
		expect(body).toMatch(/class="sc text[^"]*bad/);
	});

	it('takes a free label with a tone and no key', () => {
		const { body } = render(StatusChip, { props: { label: 'Swap', tone: 'info' } });
		expect(body).toContain('Swap');
		expect(body).toContain('data-hue="blue"');
		expect(body).not.toContain('class="gl"');
		const warn = render(StatusChip, { props: { label: 'Today', tone: 'warn' } }).body;
		expect(warn).toContain('data-hue="warn"');
	});

	it('draws the three variants', () => {
		expect(render(StatusChip, { props: { state: 'state-done' } }).body).toMatch(/class="sc chip/);
		expect(render(StatusChip, { props: { state: 'state-done', variant: 'text' } }).body).toMatch(
			/class="sc text/
		);
		const dashed = render(StatusChip, { props: { label: 'Needed', variant: 'dashed' } }).body;
		expect(dashed).toMatch(/class="sc dashed/);
		expect(dashed).toContain('Needed');
	});

	it('shows a detail line under the word', () => {
		const { body } = render(StatusChip, {
			props: { state: 'state-waiting', detail: 'Since Sunday' }
		});
		expect(body).toContain('Waiting');
		expect(body).toMatch(/class="detail[^"]*">Since Sunday</);
		expect(body).toContain('detailed');
	});

	it('knows the new keys by their words', () => {
		const keys: Record<string, string> = {
			'state-on-phone': 'Saved on this phone',
			'state-unpublished': 'Changes not published',
			'state-owner-only': 'Only you can change this',
			'state-saved': 'Saved',
			'state-live': 'Live'
		};
		for (const [state, word] of Object.entries(keys)) {
			expect(render(StatusChip, { props: { state } }).body, state).toContain(word);
		}
	});
});

describe('StatusMark and TrainingChip on top of it', () => {
	it('StatusMark keeps its words and tones', () => {
		const ok = render(StatusMark, { props: { children: words('Confirmed') } }).body;
		expect(ok).toContain('Confirmed');
		expect(ok).toMatch(/class="sc text/);
		const bad = render(StatusMark, { props: { tone: 'bad', children: words('Sam is away') } }).body;
		expect(bad).toContain('Sam is away');
		expect(bad).toMatch(/class="sc text[^"]*bad/);
		const quiet = render(StatusMark, {
			props: { tone: 'neutral', children: words('Not yet') }
		}).body;
		expect(quiet).toContain('Not yet');
		expect(quiet).not.toMatch(/bad/);
	});

	it('TrainingChip says Trained, Learning, or its own words', () => {
		expect(render(TrainingChip, { props: { level: 'trained' } }).body).toContain('Trained');
		const learning = render(TrainingChip, { props: { level: 'learning' } }).body;
		expect(learning).toContain('Learning');
		expect(learning).toContain('data-hue="purple"');
		expect(render(TrainingChip, { props: { level: 'none' } }).body).toContain('Not trained');
		expect(
			render(TrainingChip, { props: { level: 'none', words: '2 of 5 steps' } }).body
		).toContain('2 of 5 steps');
	});
});
