<script lang="ts">
	// The end of a lesson: one lead button that marks it done and moves on (next lesson or the
	// quiz), then quiet ways back. What to do rides in the action's address, so no hidden fields.
	import Icon from '#lib/components/Icon.svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Button } from '#lib/components/ui/index.js';

	let {
		base,
		done,
		next,
		prev,
		hasCheck = false
	}: {
		base: string;
		done: boolean;
		next: { id: string } | null;
		prev: { id: string; n: number } | null;
		/** The lesson has a check: passing it ticks the lesson, so there is no reading tick. */
		hasCheck?: boolean;
	} = $props();

	const go = $derived(next ? next.id : 'quiz');
	const lead = $derived(
		next
			? done
				? 'Next lesson'
				: 'Mark done, next lesson'
			: done
				? 'On to the quiz'
				: 'Mark done, on to the quiz'
	);
	let busy = $state(false);
</script>

<div class="foot">
	{#if !hasCheck}
		<form
			method="POST"
			action="?/mark&done=1&go={encodeURIComponent(go)}"
			use:busyEnhance={{ busy: (b) => (busy = b), reset: false }}
		>
			<Button type="submit" size="lg" iconEnd="arrow-right" {busy}>{lead}</Button>
		</form>
	{:else if done}
		<p class="isdone"><Icon name="check" size={18} stroke={2.5} /> Done. You passed the check.</p>
		<div>
			<Button href="{base}/{go}" size="lg" iconEnd="arrow-right">
				{next ? 'Next lesson' : 'On to the final exam'}
			</Button>
		</div>
	{/if}
	<div class="sub">
		{#if prev}
			<Button href="{base}/{prev.id}" variant="quiet">Back to lesson {prev.n}</Button>
		{/if}
		{#if done && !hasCheck}
			<form method="POST" action="?/mark&done=0" use:busyEnhance={{ reset: false }}>
				<Button type="submit" variant="quiet">Take the tick off</Button>
			</form>
		{/if}
		<Button href={base} variant="quiet">All lessons</Button>
	</div>
</div>

<style>
	.foot {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding-top: var(--s-4);
		border-top: 1px solid var(--ln);
	}
	.isdone {
		margin: 0;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		color: var(--ok);
		font-weight: var(--w-semi);
	}
	.sub {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
</style>
