<script lang="ts">
	// Try it, camera shots (Traditional only; DESIGN.md "Stream trainer"): a placeholder service
	// moves on, the learner lines up the scene that fits in preview, then sends it on the breath.
	// "Fine" picks are allowed calmly; nothing is scored here.
	import Icon from '../Icon.svelte';
	import { Button } from '../ui/index.js';
	import StreamScreen from './StreamScreen.svelte';
	import { SHOT_ADVICE, sceneById, type SceneId } from '#lib/content/stream-trainer.js';
	import { judgeShot, shotMoments } from '#lib/stream-trainer.js';
	import { appear } from '#lib/motion.js';

	const moments = shotMoments();
	let at = $state(0);
	let preview = $state<SceneId>('holding');
	let program = $state<SceneId>('holding');
	let picked = $state(false);
	const m = $derived(moments[at]);
	const mark = $derived(picked ? judgeShot(m, preview) : null);
	const finished = $derived(at >= moments.length);

	function scene(s: SceneId) {
		preview = s;
		picked = true;
	}
	function send() {
		if (!mark || mark === 'not') return;
		program = preview;
		at += 1;
		picked = false;
	}
	function again() {
		at = 0;
		preview = 'holding';
		program = 'holding';
		picked = false;
	}

	const WORD = { best: 'Just right', fine: 'That works too', not: 'Not this one' } as const;
</script>

<div class="shots">
	<StreamScreen
		setup="trad"
		{program}
		{preview}
		onscene={finished ? undefined : scene}
		ontransition={mark && mark !== 'not' ? send : undefined}
	/>

	<div class="side">
		{#if finished}
			<div class="msg" in:appear>
				<p>
					<Icon name="check" size={18} /> <strong>The service is over.</strong> Every change went out
					on the breath.
				</p>
				<Button variant="secondary" icon="resume" onclick={again}>Start again</Button>
			</div>
		{:else}
			<p class="count">Moment {at + 1} of {moments.length}</p>
			<p class="what"><Icon name="camera" size={18} /> {m.what}</p>
			<p class="ask">Pick the scene in the list, check it in preview, then press Transition.</p>
			<div aria-live="polite" class="said">
				{#if mark}
					<p in:appear>
						<strong>{WORD[mark]}: {sceneById(preview)?.name}.</strong>
						{mark === 'not' ? `Try another. ${m.why}` : m.why}
					</p>
					{#if mark !== 'not'}
						<p in:appear>Wait for the breath at the end of the sentence, then press Transition.</p>
						<Button iconEnd="arrow-right" onclick={send}>Transition on the breath</Button>
					{/if}
				{/if}
			</div>
		{/if}
		<section class="advice" aria-label="Camera advice">
			<p class="h"><Icon name="bulb" size={16} /> The camera job, in four lines</p>
			<ul>
				{#each SHOT_ADVICE as a (a)}<li>{a}</li>{/each}
			</ul>
		</section>
	</div>
</div>

<style>
	.shots {
		display: grid;
		gap: var(--gutter);
	}
	@media (min-width: 1024px) {
		.shots {
			grid-template-columns: minmax(0, 1fr) minmax(18rem, 24rem);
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
	.what {
		display: flex;
		gap: var(--s-1h);
		font-weight: var(--w-bold);
	}
	.what :global(svg) {
		flex: none;
		margin-top: var(--s-1);
	}
	.said {
		display: grid;
		gap: var(--s-2);
		justify-items: start;
	}
	.advice {
		display: grid;
		gap: var(--s-2);
		width: 100%;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf2);
	}
	.advice .h {
		display: flex;
		align-items: center;
		gap: var(--s-1h);
		font-weight: var(--w-bold);
	}
	.advice ul {
		margin: 0;
		padding-left: 1.2em;
		display: grid;
		gap: var(--s-1);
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
