<script lang="ts">
	// Try it, watching it (DESIGN.md "Stream trainer"): a short simulated service where the sound
	// or the picture goes wrong, and the learner picks the response. Every pick gets a calm
	// explanation; a wrong one says what would have happened. No score is kept here.
	import Icon from '../Icon.svelte';
	import { Button } from '../ui/index.js';
	import FarEnd from './FarEnd.svelte';
	import StreamScreen from './StreamScreen.svelte';
	import { RESPONSES, type ResponseId, type SetupId } from '#lib/content/stream-trainer.js';
	import { judgeResponse, watchRound } from '#lib/stream-trainer.js';
	import { appear } from '#lib/motion.js';

	let { setup }: { setup: SetupId } = $props();

	let round = $state(1);
	const list = $derived(watchRound(setup, round * 17 + (setup === 'trad' ? 1 : 2)));
	let at = $state(0);
	let picks = $state<ResponseId[]>([]);
	let firstTime = $state(0);

	$effect.pre(() => {
		void setup;
		at = 0;
		picks = [];
		firstTime = 0;
	});

	const f = $derived(list[at]);
	const solved = $derived(!!f && picks.includes(f.answer));
	const last = $derived(picks.length ? judgeResponse(f, picks[picks.length - 1]) : null);
	const finished = $derived(at >= list.length);

	function pick(r: ResponseId) {
		if (solved || picks.includes(r)) return;
		picks = [...picks, r];
		if (r === f.answer && picks.length === 1) firstTime += 1;
	}
	function next() {
		at += 1;
		picks = [];
	}
	function again() {
		round += 1;
		at = 0;
		picks = [];
		firstTime = 0;
	}

	const program = $derived(
		!f
			? setup === 'trad'
				? 'wide'
				: 'slides'
			: setup === 'trad'
				? f.picture === 'wrong'
					? 'choir'
					: 'pulpit'
				: 'slides'
	);
	const picture = $derived(f && f.picture !== 'wrong' ? f.picture : 'good');
</script>

<div class="watch">
	<div class="stage">
		<StreamScreen
			{setup}
			{program}
			preview={setup === 'trad' ? 'wide' : 'slides'}
			{picture}
			meter={f?.meter ?? 'good'}
			cleared={f?.picture === 'black'}
			sending
			busy
		/>
		<FarEnd state="live" scene={program} {picture} />
	</div>

	<div class="side">
		{#if finished}
			<div class="msg" in:appear>
				<p>
					<Icon name="check" size={18} /> <strong>Service over.</strong>
					{firstTime} of {list.length} picked first time. The stream stayed up all through.
				</p>
				<Button variant="secondary" icon="resume" onclick={again}>Watch another</Button>
			</div>
		{:else}
			<p class="count">Moment {at + 1} of {list.length}</p>
			<p class="notice"><Icon name="alert" size={18} /> {f.notice}</p>
			<p class="ask">What do you do?</p>
			<ul>
				{#each RESPONSES as r (r.id)}
					<li>
						<button
							type="button"
							class:right={picks.includes(r.id) && r.id === f.answer}
							class:not={picks.includes(r.id) && r.id !== f.answer}
							aria-pressed={picks.includes(r.id)}
							onclick={() => pick(r.id)}
						>
							{r.label}
							{#if picks.includes(r.id)}
								<span class="mark">{r.id === f.answer ? 'Right' : 'Not this time'}</span>
							{/if}
						</button>
					</li>
				{/each}
			</ul>
			<div aria-live="polite" class="said">
				{#if last}
					{#each last.lines as l, i (i)}<p in:appear>{l}</p>{/each}
				{/if}
			</div>
			{#if solved}
				<Button iconEnd="arrow-right" onclick={next}>
					{at + 1 >= list.length ? 'End of the service' : 'Keep watching'}
				</Button>
			{/if}
		{/if}
	</div>
</div>

<style>
	.watch {
		display: grid;
		gap: var(--gutter);
	}
	.stage {
		display: grid;
		gap: var(--gutter);
		min-width: 0;
	}
	@media (min-width: 1024px) {
		.watch {
			grid-template-columns: minmax(0, 1fr) minmax(18rem, 22rem);
		}
	}
	.side {
		display: grid;
		gap: var(--s-3);
		align-content: start;
		justify-items: start;
	}
	p {
		margin: 0;
	}
	.count {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.notice {
		display: flex;
		gap: var(--s-1h);
		font-weight: var(--w-bold);
	}
	.notice :global(svg) {
		flex: none;
		margin-top: var(--s-1);
	}
	ul {
		display: grid;
		gap: var(--s-2);
		width: 100%;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	ul button {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		width: 100%;
		min-height: var(--btn-h, 44px);
		padding: var(--s-1h) var(--s-3);
		border: 2px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		font-weight: var(--w-semi);
		text-align: left;
		cursor: pointer;
	}
	ul button.right {
		border-color: var(--game-sky);
		background: color-mix(in srgb, var(--game-sky) 10%, var(--sf));
	}
	ul button.not {
		border-style: dashed;
		color: var(--ink2);
	}
	.mark {
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	.said {
		display: grid;
		gap: var(--s-2);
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
</style>
