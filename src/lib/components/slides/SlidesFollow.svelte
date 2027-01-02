<script lang="ts">
	// The slides trainer, Try it (DESIGN.md "Slides trainer"): follow a practice service. The
	// leader's line moves at speaking or singing pace and the learner changes the slide on the last
	// word, with a calm word after each change. Pause, Slower and Step by step (the default under
	// reduced motion, and the screen-reader path) are always there. A missed change is put right for
	// the learner, so one miss never makes every later press wrong; after two in a row the leader
	// waits once on the word to change on, with the button marked. No score and nothing saved: the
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
		catchUp,
		changeSteps,
		liveOf,
		matches,
		missedRunning,
		newFollow,
		onLive,
		onReach,
		pressFor,
		settle,
		SHOW_AFTER,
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
	import { prefersReducedMotion } from '#lib/motion.js';
	import { sem } from '#lib/semantics.js';

	let partId = $state<FollowPart['id']>('opening');
	let speed = $state<'normal' | 'slower' | 'step'>('normal');
	const part = $derived(FOLLOW_PARTS.find((p) => p.id === partId)!);
	const steps = $derived(buildScript(partId));
	const starts = $derived(stepStarts(steps));
	const changes = $derived(changeSteps(steps));
	const total = $derived(starts[starts.length - 1]);

	let screen = $state<Screen>(startScreen(FOLLOW_PARTS[0]));
	let follow = $state<Follow>(newFollow());
	let phase = $state<'ready' | 'playing' | 'paused' | 'show' | 'done'>('ready');
	/** The moment has been shown this round, and the learner has just made that press. */
	let shown = $state(false);
	let praise = $state(false);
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
	/** The word the leader waits on, without the line's full stop: it is quoted in a sentence. */
	const waitWord = $derived((words.at(-1) ?? '').replace(/[.,;:!?]+$/, ''));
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
	const missed = $derived(Object.values(follow.results).filter((r) => r.missed).length);
	/** While the leader waits: the one press that is right, and the word it goes with. */
	const due = $derived(phase === 'show' ? pressFor(screen, steps[step + 1].expect) : null);
	const dueWords = $derived(
		!due
			? ''
			: due.type === 'next'
				? sem('slides-next').label
				: due.type === 'clear'
					? sem('slides-clear').label
					: 'the slide marked below'
	);

	onMount(() => {
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) speed = 'step';
	});

	function reset() {
		stop();
		screen = startScreen(part);
		follow = newFollow();
		pos = speed === 'step' ? starts[1] - 1 : 0;
		last = null;
		shown = praise = false;
		phase = 'ready';
	}

	/** Notes the newest judgement, so its calm word shows. */
	function record(next: Follow) {
		for (const k of Object.keys(next.results).map(Number))
			if (!(k in follow.results)) {
				last = { step: k, judged: next.results[k] };
				praise = false;
				// A helper beside you would put it right, so the next press is right again.
				if (next.results[k].missed) screen = catchUp(screen, steps[k].expect);
			}
		follow = next;
	}

	/** Two misses in a row: the next change is shown, once a round (unless they have just made it). */
	const teach = $derived(!shown && !follow.early && missedRunning(follow) >= SHOW_AFTER);

	/** The leader waits on the last word before the change after this step. */
	function show() {
		stop();
		record(settle(follow, steps, step));
		pos = starts[step + 1] - 1;
		// A slide out of order is pressed in the grid: bring its item up, so the mark is in sight.
		const to = pressFor(screen, steps[step + 1].expect);
		if (to.type === 'pick') screen = { ...screen, view: to.item };
		phase = 'show';
	}

	let beat: ReturnType<typeof setTimeout> | undefined;
	/** The press while the leader waits: the right one carries the round on, any other is put back. */
	function onshow(s: Screen) {
		if (!matches(liveOf(s), steps[step + 1].expect)) {
			screen = catchUp(s, steps[step].expect);
			return;
		}
		record(onLive(follow, steps, liveOf(s), step, pos));
		carryOn();
		praise = true;
	}
	function carryOn() {
		shown = true;
		phase = 'playing';
		if (speed !== 'step') beat = setTimeout(() => (raf = requestAnimationFrame(frame)), 900);
	}

	function onact(s: Screen) {
		if (phase === 'ready' || phase === 'done') return;
		if (phase === 'show') return onshow(s);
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
		const to = Math.min(total, pos + dt / ms);
		// The word to change on: where the leader waits when the moment is being shown.
		if (teach && changes.includes(step + 1) && to >= starts[step + 1] - 1) return show();
		pos = to;
		if (step !== before || pos >= total) reach(pos >= total ? steps.length : step);
		if (pos >= total) return finish();
		raf = requestAnimationFrame(frame);
	}
	function stop() {
		if (raf) cancelAnimationFrame(raf);
		clearTimeout(beat);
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

	/** On a phone the leader's line goes to the top as it starts, so the buttons are all in view too. */
	let cue = $state<HTMLElement>();
	function inView() {
		if (matchMedia('(max-width: 719.98px)').matches)
			cue?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
	}

	function play() {
		if (phase === 'done') reset();
		if (phase === 'ready') inView();
		if (speed === 'step') {
			if (phase === 'ready') pos = starts[1] - 1;
			phase = 'playing';
			return;
		}
		phase = 'playing';
		raf = requestAnimationFrame(frame);
	}

	/** Too fast for a first round: the same part again at the slower pace. */
	function slower() {
		speed = 'slower';
		reset();
		play();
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
		if (teach && changes.includes(step + 1)) show();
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

	<section class="cue" aria-label="The leader" bind:this={cue}>
		<div class="cue-head">
			<span class="who">
				<Icon name={cur.pace === 'sung' ? 'music' : 'mic'} size={16} />
				{cur.pace === 'sung' ? 'Singing' : 'Speaking'}
			</span>
			<div class="go">
				{#if phase === 'show'}
					<Button variant="quiet" onclick={carryOn}>Carry on without</Button>
				{:else if phase === 'playing' && speed === 'step'}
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
			{#if phase === 'show'}
				<p class="show">
					<Icon name="bulb" size={20} />
					<span>
						<strong>This is the moment.</strong> The leader is waiting on “{waitWord}”. Press
						<strong>{dueWords}</strong> now.
					</span>
				</p>
			{:else if praise}
				<p class="show">
					<Icon name="check" size={20} />
					<span><strong>That is it.</strong> On the last word, every time.</span>
				</p>
			{:else if last}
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
				{#if missed >= SHOW_AFTER && speed === 'normal'}
					<Button variant="secondary" icon="play" onclick={slower}>Go again, slower</Button>
				{/if}
			</div>
		{/if}
	</section>

	<SlidesScreen
		bind:screen
		{onact}
		point={due}
		running={phase === 'playing' || phase === 'paused' || phase === 'show'}
	>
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
	/* The quiet "Start over" on the dark face: the face's own ink, so it keeps AA contrast, under the
	   pointer too (the light theme's own hover is a light fill). */
	.go :global(.btn.quiet) {
		color: var(--faceink);
	}
	.go :global(.btn.quiet:hover) {
		background: color-mix(in srgb, var(--faceink) 16%, transparent);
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
		min-height: var(--tap);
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
	/* The moment, shown once: larger than a hint, on the face itself. */
	.show {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--s-3);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: color-mix(in srgb, var(--faceink) 22%, transparent);
		font-size: var(--t-md);
		line-height: var(--lh-snug);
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
