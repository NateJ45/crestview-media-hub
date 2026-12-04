<script lang="ts">
	// The slides trainer, Try it (DESIGN.md "Slides trainer"): follow a practice service. The
	// leader's line moves at speaking or singing pace and the learner changes the slide on the last
	// word, with a calm word after each change. Pause, Slower and Step by step (the default under
	// reduced motion, and the screen-reader path) are always there. No score and nothing saved: the
	// round ends with counts only. Rules and judgement are pure, in #lib/slides.ts.
	import { onDestroy, onMount } from 'svelte';
	import Icon from '../Icon.svelte';
	import { Button, Segmented } from '#lib/components/ui/index.js';
	import SlidesScreen from './SlidesScreen.svelte';
	import PhoneToolbar from '#lib/components/ui/PhoneToolbar.svelte';
	import { FOLLOW_PARTS, MOMENT_HINTS, type FollowPart } from '#lib/content/slides-trainer.js';
	import {
		act,
		BAND_WORDS,
		bandLine,
		buildScript,
		changeSteps,
		liveOf,
		newFollow,
		onLive,
		onReach,
		SLOWER,
		startScreen,
		stepStarts,
		tally,
		WORD_MS,
		wordsOf,
		type Band,
		type Follow,
		type Judged,
		type Screen,
		type ScreenAction
	} from '#lib/slides.js';

	let partId = $state<FollowPart['id']>('opening');
	let speed = $state<'normal' | 'slower' | 'step'>('normal');
	const part = $derived(FOLLOW_PARTS.find((p) => p.id === partId)!);
	const steps = $derived(buildScript(partId));
	const starts = $derived(stepStarts(steps));
	const changes = $derived(changeSteps(steps));
	const total = $derived(starts[starts.length - 1]);

	let screen = $state<Screen>(startScreen(FOLLOW_PARTS[0]));
	let follow = $state<Follow>(newFollow());
	let phase = $state<'ready' | 'playing' | 'paused' | 'done'>('ready');
	/** Where the leader is, in words from the start of the part. */
	let pos = $state(0);
	let last = $state<{ step: number; judged: Judged } | null>(null);

	const step = $derived(
		Math.min(
			steps.length - 1,
			starts.findLastIndex((s) => s <= pos)
		)
	);
	const cur = $derived(steps[step]);
	const words = $derived(wordsOf(cur.say));
	const wordAt = $derived(speed === 'step' ? words.length : Math.floor(pos - starts[step]));
	const upcoming = $derived(steps[step + 1]);
	const hint = $derived(
		phase !== 'done' && upcoming?.moment
			? MOMENT_HINTS[upcoming.moment]
			: cur.moment
				? MOMENT_HINTS[cur.moment]
				: null
	);
	const lastLine = $derived(speed === 'step' && changes.includes(step + 1));
	const counts = $derived(tally(follow));

	onMount(() => {
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) speed = 'step';
	});

	function reset() {
		stop();
		screen = startScreen(part);
		follow = newFollow();
		pos = speed === 'step' ? starts[1] - 1 : 0;
		last = null;
		phase = 'ready';
	}

	/** Notes the newest judgement, so its calm word shows. */
	function record(next: Follow) {
		for (const k of Object.keys(next.results).map(Number))
			if (!(k in follow.results)) last = { step: k, judged: next.results[k] };
		follow = next;
	}

	function onact(s: Screen) {
		if (phase === 'ready' || phase === 'done') return;
		record(onLive(follow, steps, liveOf(s), step, pos));
	}

	// The clock: words move at the step's own pace.
	let raf = 0;
	let then = 0;
	function frame(t: number) {
		const dt = then ? t - then : 0;
		then = t;
		const before = step;
		const ms = WORD_MS[cur.pace] * (speed === 'slower' ? SLOWER : 1);
		pos = Math.min(total, pos + dt / ms);
		if (step !== before || pos >= total) reach(pos >= total ? steps.length : step);
		if (pos >= total) return finish();
		raf = requestAnimationFrame(frame);
	}
	function stop() {
		if (raf) cancelAnimationFrame(raf);
		raf = 0;
		then = 0;
	}

	function reach(s: number) {
		record(onReach(follow, steps, liveOf(screen), s));
	}

	function finish() {
		stop();
		reach(steps.length);
		phase = 'done';
	}

	function play() {
		if (phase === 'done') reset();
		if (speed === 'step') {
			if (phase === 'ready') pos = starts[1] - 1;
			phase = 'playing';
			return;
		}
		phase = 'playing';
		raf = requestAnimationFrame(frame);
	}

	function pause() {
		stop();
		phase = 'paused';
	}

	/** Step by step: the leader moves on one line. */
	function nextLine() {
		if (phase !== 'playing') return;
		if (step + 1 >= steps.length) return finish();
		pos = starts[step + 2] - 1;
		reach(step);
	}

	function press(a: ScreenAction) {
		screen = act(screen, a);
		onact(screen);
	}

	function key(e: KeyboardEvent) {
		const t = e.target as HTMLElement;
		if (t.closest('input, textarea, select, [role="radiogroup"], [role="slider"]')) return;
		if (e.key === 'ArrowRight' || (e.key === ' ' && !t.closest('button, a'))) {
			e.preventDefault();
			press({ type: 'next' });
		} else if (e.key === 'ArrowLeft') {
			e.preventDefault();
			press({ type: 'previous' });
		}
	}

	const PARTS = FOLLOW_PARTS.map((p) => ({ value: p.id, label: p.title }));
	const SPEEDS = [
		{ value: 'normal', label: 'Normal' },
		{ value: 'slower', label: 'Slower' },
		{ value: 'step', label: 'Step by step' }
	];
	const BAND_ICON: Record<Band, 'arrow-left' | 'check' | 'arrow-right'> = {
		early: 'arrow-left',
		ontime: 'check',
		late: 'arrow-right'
	};

	onDestroy(stop);
</script>

<svelte:window onkeydown={key} />

<div class="follow">
	<!-- The mode tabs are a phone's one row of chips: the part and the speed sit behind "Filter". -->
	<PhoneToolbar
		label="Part and speed"
		sheetTitle="Part and speed"
		active={(partId !== FOLLOW_PARTS[0].id ? 1 : 0) + (speed !== 'normal' ? 1 : 0)}
	>
		{#snippet controls()}
			<Segmented
				name="follow-part"
				legend="Which part of the service"
				options={PARTS}
				bind:value={partId}
				onchange={reset}
			/>
			<Segmented
				name="follow-speed"
				legend="How fast the leader goes"
				options={SPEEDS}
				bind:value={speed}
				onchange={reset}
			/>
		{/snippet}
	</PhoneToolbar>
	<p class="what">{part.what}</p>

	<section class="cue" aria-label="The leader">
		<div class="cue-head">
			<span class="who">
				<Icon name={cur.pace === 'sung' ? 'music' : 'mic'} size={16} />
				{cur.pace === 'sung' ? 'Singing' : 'Speaking'}
			</span>
			<div class="go">
				{#if phase === 'playing' && speed === 'step'}
					<Button iconEnd="arrow-down" onclick={nextLine}>Next line</Button>
				{:else if phase === 'playing'}
					<Button variant="secondary" icon="pause" onclick={pause}>Pause</Button>
				{:else}
					<Button icon="play" onclick={play}>
						{phase === 'paused' ? 'Carry on' : phase === 'done' ? 'Go again' : 'Start'}
					</Button>
				{/if}
				{#if phase !== 'ready'}
					<Button variant="quiet" icon="history" onclick={reset}>Start over</Button>
				{/if}
			</div>
		</div>
		<p class="line" class:direction={cur.say.startsWith('(')}>
			{#if phase === 'ready'}
				<span class="wait">Press Start. The leader begins when you are ready.</span>
			{:else}
				{#each words as w, i (i)}
					<span class:said={i < wordAt} class:now={i === wordAt}>{w}</span>{' '}
				{/each}
			{/if}
		</p>
		{#if phase !== 'ready' && upcoming}
			<p class="then">Then: {upcoming.say}</p>
		{/if}
		<div class="say" aria-live="polite">
			{#if phase === 'playing' && speed === 'step'}
				<p class="visually-hidden">The leader says: {cur.say}</p>
			{/if}
			{#if lastLine && phase === 'playing'}
				<p class="hint">
					<Icon name="bulb" size={16} />
					{cur.expect.kind === 'rest'
						? 'The next words are about to start.'
						: 'The leader has reached the last line of this slide.'}
				</p>
			{/if}
			{#if hint && phase !== 'ready'}
				<p class="hint"><Icon name="bulb" size={16} /> {hint}</p>
			{/if}
			{#if last}
				<p class="band band-{last.judged.band}">
					<span class="word">
						<Icon name={BAND_ICON[last.judged.band]} size={16} />
						{last.judged.missed ? 'Missed that one' : BAND_WORDS[last.judged.band]}
					</span>
					<span>
						{bandLine(last.judged.band, steps[last.step - 1]?.pace ?? 'read', last.judged.missed)}
					</span>
				</p>
			{/if}
		</div>
		{#if phase === 'done'}
			<div class="done">
				<h3>That part is done</h3>
				<p>
					On time {counts.ontime}, a little early {counts.early}, a little late {counts.late}.
					Nothing is saved: have another go, or try another part.
				</p>
			</div>
		{/if}
	</section>

	<SlidesScreen bind:screen {onact} running={phase === 'playing' || phase === 'paused'}>
		{#snippet lead()}
			<span class="dock-line">
				{#each words as w, i (i)}
					<span class:said={i < wordAt} class:now={i === wordAt}>{w}</span>{' '}
				{/each}
			</span>
			{#if phase === 'playing' && speed === 'step'}
				<button type="button" class="dock-next" tabindex="-1" onclick={nextLine}>Next line</button>
			{/if}
		{/snippet}
	</SlidesScreen>
	<p class="keys kbd-only">
		Right arrow or Space: next slide. Left arrow: previous slide. The real slides computer uses the
		arrow keys.
	</p>
	<p class="rule">
		On time for words means changing on the last word of a slide, so the next words are up before
		anyone sings or says them.
	</p>
</div>

<style>
	.follow {
		display: grid;
		gap: var(--s-3);
	}
	.what,
	.rule,
	.keys {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.cue {
		display: grid;
		gap: var(--s-2);
		padding: var(--s-4);
		border-radius: var(--r-lg);
		background: var(--face);
		color: var(--faceink);
	}
	/* The quiet "Start over" on the dark face: the face's own ink, so it keeps AA contrast. */
	.go :global(.btn.quiet) {
		color: var(--faceink);
	}
	.cue-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
	}
	.who {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		text-transform: uppercase;
		letter-spacing: var(--track-caps);
	}
	.go {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.line {
		min-height: 3.2em;
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		line-height: var(--lh-body);
	}
	.line span {
		opacity: 0.55;
		transition: opacity var(--dur-1) var(--ease-out);
	}
	.line span.said {
		opacity: 1;
	}
	.line span.now {
		opacity: 1;
		text-decoration: underline;
		text-decoration-thickness: 3px;
		text-underline-offset: 6px;
	}
	/* The leader's line again in the docked action row on a phone run (SlidesScreen). */
	.dock-line span {
		color: var(--ink2);
	}
	.dock-line span.said,
	.dock-line span.now {
		color: var(--ink);
	}
	.dock-line span.now {
		text-decoration: underline;
		text-decoration-thickness: 2px;
		text-underline-offset: 4px;
	}
	.dock-next {
		margin-left: var(--s-2);
		min-height: 36px;
		padding: 0 var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink);
		font: inherit;
		font-weight: var(--w-semi);
	}
	.line.direction {
		font-style: italic;
	}
	.line .wait {
		opacity: 1;
		font-weight: var(--w-medium);
		font-size: var(--t-md);
	}
	.then {
		margin: 0;
		font-size: var(--t-sm);
		opacity: 0.8;
	}
	.say {
		display: grid;
		gap: var(--s-2);
	}
	.say p,
	.then,
	.done p,
	.done h3 {
		margin: 0;
		color: var(--faceink);
	}
	.hint,
	.band {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-xs);
		background: color-mix(in srgb, var(--faceink) 12%, transparent);
		font-size: var(--t-sm);
	}
	.band .word {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		font-weight: var(--w-bold);
	}
	.done h3 {
		margin: 0 0 var(--s-1);
		font-size: var(--t-md);
	}
	.done p {
		margin: 0;
	}
	@media (prefers-reduced-motion: reduce) {
		.line span {
			transition: none;
		}
	}
</style>
