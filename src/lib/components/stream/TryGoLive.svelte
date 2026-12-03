<script lang="ts">
	// Try it, going live (DESIGN.md "Stream trainer"): the pre-flight in a sensible order, a
	// deliberate start, the far end checked before it counts, then a clean finish. A step out of
	// order changes nothing and says calmly what comes first. No clock to beat: the only wait is
	// the far end arriving, as on a Sunday (shortened).
	import { onDestroy } from 'svelte';
	import Icon from '../Icon.svelte';
	import { Button } from '../ui/index.js';
	import FarEnd from './FarEnd.svelte';
	import StreamScreen from './StreamScreen.svelte';
	import { FINISH, PREFLIGHT, type SetupId, type Step } from '#lib/content/stream-trainer.js';
	import { farEnd, nextStep, practiceDelay, tapStep } from '#lib/stream-trainer.js';
	import { shuffled } from '#lib/practice/drills.js';
	import { appear } from '#lib/motion.js';

	let { setup }: { setup: SetupId } = $props();

	let round = $state(1);
	let phase = $state<'pre' | 'during' | 'finish' | 'done'>('pre');
	let done = $state<string[]>([]);
	let line = $state('');
	let sentAt = $state<number | null>(null);
	let stoppedAt = $state<number | null>(null);
	let now = $state(Date.now());
	const delayMs = $derived(practiceDelay(round));

	const steps = $derived<readonly Step[]>(phase === 'finish' ? FINISH : PREFLIGHT[setup]);
	const shown = $derived(shuffled(steps, round * 13 + (phase === 'finish' ? 7 : 0)));
	const far = $derived(farEnd({ sentAt, stoppedAt, delayMs, now }));

	$effect.pre(() => {
		void setup;
		reset();
	});

	let tick: ReturnType<typeof setInterval> | null = null;
	$effect(() => {
		const moving = far === 'arriving' || far === 'ending';
		if (moving && !tick) tick = setInterval(() => (now = Date.now()), 250);
		if (!moving && tick) {
			clearInterval(tick);
			tick = null;
		}
	});
	onDestroy(() => tick && clearInterval(tick));

	function reset() {
		phase = 'pre';
		done = [];
		line = '';
		sentAt = null;
		stoppedAt = null;
		now = Date.now();
	}

	function press(key: string) {
		if (phase === 'during' || phase === 'done') return;
		const want = nextStep(steps, done);
		if (want?.key === 'far-end' && key === 'far-end' && far !== 'live') {
			line = 'Still on its way. Give it a moment: home is a little behind the room.';
			return;
		}
		if (want?.key === 'far-end-ended' && key === 'far-end-ended' && far !== 'ended') {
			line = 'Home is still showing it for a moment. Wait until it ends there too.';
			return;
		}
		const t = tapStep(steps, done, key);
		if (!t.ok) {
			line = t.line;
			return;
		}
		done = t.done;
		line = '';
		now = Date.now();
		if (key === 'start') sentAt = now;
		if (key === 'stop') stoppedAt = now;
		if (!nextStep(steps, done)) {
			if (phase === 'pre') phase = 'during';
			else phase = 'done';
		}
	}

	function ended() {
		phase = 'finish';
		done = [];
		line = '';
	}

	function again() {
		round += 1;
		reset();
	}

	// What the practice screen shows at each point.
	const program = $derived.by(() => {
		if (phase === 'finish' && done.includes('end-card')) return 'holding' as const;
		if (phase === 'finish' || phase === 'done')
			return phase === 'done' ? 'holding' : setup === 'trad' ? 'wide' : 'slides';
		if (phase === 'during') return setup === 'trad' ? 'wide' : 'slides';
		if (done.includes('scene') || done.includes('holding')) return 'holding' as const;
		return setup === 'trad' ? 'pulpit' : 'slides';
	});
	const closing = $derived(phase === 'done' || (phase === 'finish' && done.includes('end-card')));
	const sending = $derived(sentAt !== null && stoppedAt === null);
</script>

<div class="go">
	<div class="stage">
		<StreamScreen
			{setup}
			{program}
			preview={setup === 'trad' ? 'holding' : 'slides'}
			meter={done.includes('sound') || phase !== 'pre' ? 'good' : 'off'}
			{sending}
			{closing}
			busy
		/>
		<FarEnd state={far} scene={program} {closing} />
	</div>

	<div class="steps">
		{#if phase === 'during'}
			<div class="msg" in:appear>
				<p>
					<Icon name="check" size={18} /> <strong>It is out.</strong> The service is under way and home
					can see and hear it.
				</p>
				<Button iconEnd="arrow-right" onclick={ended}>The service has ended</Button>
			</div>
		{:else if phase === 'done'}
			<div class="msg" in:appear>
				<p>
					<Icon name="check" size={18} /> <strong>A clean finish.</strong> Started on purpose, checked
					at home, ended calmly.
				</p>
				<Button variant="secondary" icon="resume" onclick={again}>Go again</Button>
			</div>
		{:else}
			<p class="ask">
				{phase === 'pre'
					? 'The service starts soon. Do these in the order you would on a Sunday.'
					: 'The last words are said. Finish in a sensible order.'}
			</p>
			<ul>
				{#each shown as s (s.key)}
					<li>
						<button
							type="button"
							class:done={done.includes(s.key)}
							aria-pressed={done.includes(s.key)}
							onclick={() => press(s.key)}
						>
							<span class="tick" aria-hidden="true">
								{#if done.includes(s.key)}<Icon name="check" size={16} />{/if}
							</span>
							<span class="lbl">{s.label}</span>
							{#if done.includes(s.key)}<span class="said-done">Done</span>{/if}
						</button>
						{#if done.includes(s.key)}<p class="why">{s.why}</p>{/if}
					</li>
				{/each}
			</ul>
			<p class="line" aria-live="polite">{line}</p>
		{/if}
	</div>
</div>

<style>
	.go {
		display: grid;
		gap: var(--gutter);
	}
	.stage {
		display: grid;
		gap: var(--gutter);
		min-width: 0;
	}
	@media (min-width: 1024px) {
		.go {
			grid-template-columns: minmax(0, 1fr) minmax(18rem, 22rem);
		}
	}
	.steps {
		display: grid;
		gap: var(--s-3);
		align-content: start;
	}
	p {
		margin: 0;
	}
	.ask {
		font-weight: var(--w-semi);
	}
	ul {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		gap: var(--s-1);
	}
	ul button {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		width: 100%;
		min-height: var(--btn-h, 44px);
		padding: var(--s-1h) var(--s-3);
		border: 2px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			border-color var(--dur-2) var(--ease-out),
			transform var(--dur-1) var(--press);
	}
	ul button:active {
		transform: scale(0.99);
	}
	ul button.done {
		border-color: var(--game-sky);
		background: color-mix(in srgb, var(--game-sky) 10%, var(--sf));
	}
	.tick {
		display: grid;
		place-items: center;
		flex: none;
		width: 1.4rem;
		height: 1.4rem;
		border: 2px solid var(--ln2);
		border-radius: 50%;
	}
	.lbl {
		flex: 1;
		font-weight: var(--w-semi);
	}
	.said-done {
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	.why {
		padding-left: calc(
			1.4rem + var(--s-2) + var(--s-3)
		); /* raw-ok: lines the text up under the 1.4rem icon */
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.line {
		min-height: 1.5em;
		color: var(--warn);
		font-weight: var(--w-semi);
	}
	.msg {
		display: grid;
		gap: var(--s-3);
		justify-items: start;
		padding: var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
	}
	.msg p {
		display: flex;
		gap: var(--s-1h);
		align-items: baseline;
		flex-wrap: wrap;
	}
	@media (prefers-reduced-motion: reduce) {
		ul button {
			transition: none;
		}
	}
</style>
