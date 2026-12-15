<script lang="ts">
	// "On cue": words light up as they would be sung; move the slide a little before the next
	// line. Learn mode has no clock (you step the words yourself). Space, Enter, Right arrow or
	// the button. Only highlights change, so reduced motion loses nothing.
	import { onDestroy } from 'svelte';
	import Icon from '../Icon.svelte';
	import { Button } from '../ui/index.js';
	import {
		BAND_WORDS,
		bandForOffset,
		bandForWord,
		CUE_TEXTS,
		lineMs,
		scoreCue,
		wordMs,
		wordsOf,
		type CueBand
	} from '#lib/practice/on-cue.js';
	import { changed } from '#lib/motion.js';
	import { playSound } from '#lib/sound.js';

	let {
		learn,
		round,
		finish
	}: { learn: boolean; round: number; finish: (score: number, notes?: string[]) => void } =
		$props();

	const text = $derived(CUE_TEXTS[round % CUE_TEXTS.length]);
	/** The moment each line ends, in ms from the start. */
	const ends = $derived(
		text.lines.reduce<number[]>((a, _, i) => [...a, (a[i - 1] ?? 0) + lineMs(text, i)], [])
	);

	let running = $state(false);
	let line = $state(0);
	let word = $state(0);
	/** The slide on the screen. */
	let slide = $state(0);
	let band = $state<CueBand | null>(null);
	let offsets: number[] = [];
	let started = 0;
	let raf = 0;
	let lastPress = 0;
	let over = false;

	const words = $derived(wordsOf(text.lines[line] ?? ''));
	const last = $derived(text.lines.length - 1);

	function frame(now: number) {
		const t = now - started;
		let i = 0;
		while (i < last && t >= ends[i]) i++;
		line = i;
		const from = i ? ends[i - 1] : 0;
		word = Math.min(wordsOf(text.lines[i]).length - 1, Math.floor((t - from) / wordMs(text.kind)));
		// A slide nobody moved goes on by itself, counted as late.
		if (offsets.length < last && t - ends[offsets.length] > 2000) record(2000);
		if (t >= ends[last]) return end();
		raf = requestAnimationFrame(frame);
	}

	function record(offset: number) {
		offsets = [...offsets, offset];
		slide = offsets.length;
		band = bandForOffset(offset);
	}

	function start() {
		offsets = [];
		slide = 0;
		line = 0;
		word = 0;
		band = null;
		over = false;
		running = true;
		started = performance.now();
		raf = requestAnimationFrame(frame);
	}

	function end() {
		if (over) return;
		over = true;
		cancelAnimationFrame(raf);
		running = false;
		while (offsets.length < last) record(2000);
		const s = scoreCue(offsets);
		finish(s.score, [
			`${s.counts.ontime} on time, ${s.counts.early} early, ${s.counts.late} late.`
		]);
	}

	function next() {
		const now = performance.now();
		if (now - lastPress < 300) return;
		lastPress = now;
		if (learn) {
			band = bandForWord(word, words.length);
			playSound('tick');
			if (line < last) {
				line += 1;
				word = 0;
				slide = line;
			}
			return;
		}
		if (!running || offsets.length >= last) return;
		record(now - started - ends[offsets.length]);
		playSound('tick');
	}

	function stepWord() {
		if (word < words.length - 1) word += 1;
		else if (line < last) {
			// Sung past the line without moving: that is what late looks like.
			band = 'late';
			line += 1;
			word = 0;
			slide = line;
		}
	}

	function restartLearn() {
		line = 0;
		word = 0;
		slide = 0;
		band = null;
	}

	function key(e: KeyboardEvent) {
		const el = e.target as HTMLElement;
		const onControl = !!el.closest?.('button, a, input, summary, [role="radio"]');
		if (
			e.key === 'ArrowRight' ||
			e.key === 'PageDown' ||
			(!onControl && (e.key === ' ' || e.key === 'Enter'))
		) {
			if (!learn && !running) return;
			e.preventDefault();
			next();
		} else if (learn && e.key === 'ArrowDown') {
			e.preventDefault();
			stepWord();
		}
	}

	onDestroy(() => typeof cancelAnimationFrame === 'function' && cancelAnimationFrame(raf));

	const bandIcon = { early: 'arrow-left', ontime: 'check', late: 'arrow-right' } as const;
</script>

<svelte:window onkeydown={key} />

<div class="cue">
	<p class="title">{text.title}</p>
	<div class="screen" aria-label="On the screen now">
		<span class="tag">On the screen: slide {slide + 1} of {text.lines.length}</span>
		<p use:changed>{text.lines[slide]}</p>
	</div>
	<div class="sung">
		<span class="tag">{text.kind === 'sung' ? 'Being sung' : 'Being read'}</span>
		<p aria-hidden="true">
			{#each words as w, i (`${line}:${i}`)}
				<span
					class:past={(running || learn) && i < word}
					class:on={(running || learn) && i === word}
				>
					{w}
				</span>{' '}
			{/each}
		</p>
		<p class="visually-hidden" aria-live={learn ? 'polite' : 'off'}>
			Line {line + 1}: {text.lines[line]}. Word {word + 1} of {words.length}.
		</p>
		<p class="then">Next line: {text.lines[line + 1] ?? 'the end'}</p>
	</div>

	<p class="band {band ?? ''}" role="status">
		{#if band}
			<Icon name={bandIcon[band]} size={16} />
			{BAND_WORDS[band]}
		{:else}
			<span>Move the slide during the last words of a line.</span>
		{/if}
	</p>

	<div class="row">
		{#if learn}
			<Button variant="secondary" onclick={stepWord} icon="arrow-right">Next word</Button>
			<Button onclick={next} icon="slides" disabled={line >= last}>Next slide</Button>
			<Button variant="quiet" onclick={restartLearn}>Start over</Button>
		{:else if running}
			<button
				type="button"
				class="big"
				onpointerdown={next}
				onclick={(e) => e.detail === 0 && next()}
			>
				<Icon name="slides" size={22} />
				Next slide
			</button>
		{:else}
			<Button onclick={start} icon="play" size="lg">Start</Button>
		{/if}
	</div>
	<p class="keys kbd-only">
		{learn
			? 'Down arrow: next word. Right arrow or Space: next slide.'
			: 'Space, Enter or Right arrow: next slide.'}
	</p>
</div>

<style>
	.cue {
		display: grid;
		gap: var(--s-3);
		min-height: 22rem;
		align-content: start;
	}
	p {
		margin: 0;
	}
	.title,
	.keys,
	.then {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	.tag {
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
	}
	.screen {
		display: grid;
		gap: var(--s-2);
		align-content: space-between;
		min-height: 9rem;
		padding: var(--s-3) var(--s-4) var(--s-6);
		border-radius: var(--r-lg);
		background: var(--chrome);
		color: var(--side-ink-strong);
		text-align: center;
	}
	.screen .tag {
		color: var(--side-ink);
		text-align: left;
	}
	.screen p {
		font-size: clamp(
			1.25rem,
			2.6vw,
			2rem
		); /* raw-ok: fluid size of the cue word on the pretend screen */
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.sung {
		text-align: left; /* the words keep one even space, whatever the page sets */
		display: grid;
		gap: var(--s-2);
		padding: var(--s-3) var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
	}
	.sung .tag {
		color: var(--ink3);
	}
	.sung p:first-of-type {
		font-size: var(--t-lg);
		line-height: var(--lh-read);
	}
	.sung p span {
		padding: var(--s-h) 0;
		border-radius: var(--r-hair);
		border-bottom: 3px solid transparent;
		transition:
			background var(--dur-1) linear,
			border-color var(--dur-1) linear;
	}
	.sung p span.past {
		color: var(--ink3);
	}
	.sung p span.on {
		background: color-mix(in srgb, var(--game-iris) 18%, transparent);
		border-bottom-color: var(--game-iris);
	}
	.band {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-2);
		min-height: 1.8rem;
		font-weight: var(--w-bold);
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.band.ontime {
		color: var(--game-iris);
		font-size: var(--t-md);
	}
	.band.early,
	.band.late {
		color: var(--warn);
		font-size: var(--t-md);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--s-3);
	}
	.big {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-3);
		width: min(100%, 28rem);
		min-height: 4.5rem;
		border: 0;
		border-radius: var(--r-lg);
		background: var(--acc);
		color: var(--sf);
		font: inherit;
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		cursor: pointer;
		touch-action: manipulation;
		transition: transform var(--dur-1) var(--press);
	}
	.big:active {
		transform: scale(0.98);
	}
	.keys {
		text-align: center;
	}
</style>
