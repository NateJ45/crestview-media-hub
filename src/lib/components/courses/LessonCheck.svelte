<script lang="ts">
	// "Check what you learned": the short check at the foot of a lesson. All its questions sit on
	// one card with one button. A pass ticks the lesson: a calm line, the whys, and the lead
	// button on to the next lesson (or the final exam). A miss keeps every answer, marks the
	// right ones (with their why) and leaves only the others to change, with "Try again" right
	// there. No fail screen, nothing red, no counters, no waiting. Nothing about a try is stored.
	import { untrack } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Button, Card } from '#lib/components/ui/index.js';
	import QuestionField from '#lib/components/courses/QuestionField.svelte';
	import QuestionResult from '#lib/components/courses/QuestionResult.svelte';
	import type { Given, Marked, PublicQuestion } from '#lib/courses.js';

	let {
		check,
		marked,
		done = false,
		next,
		message = ''
	}: {
		check: { questions: PublicQuestion[] };
		marked: Marked | null;
		/** The lesson was ticked before (by an earlier pass). */
		done?: boolean;
		/** Where the lead button goes after a pass: the next lesson or the final exam. */
		next: { href: string; label: string };
		message?: string;
	} = $props();

	/** What the person gave, as the field state wants it (blank answers stay unset). */
	function given(m: Marked | null): Record<string, Given | undefined> {
		const out: Record<string, Given | undefined> = {};
		for (const r of m?.results ?? []) if (r.chosen !== null) out[r.id] = r.chosen;
		return out;
	}

	let answers = $state<Record<string, Given | undefined>>(untrack(() => given(marked)));
	let busy = $state(false);
	// A miss: every answer stays where it was, so the person changes only the others.
	$effect(() => {
		if (marked && !marked.passed) answers = given(marked);
	});

	const result = (id: string) => marked?.results.find((r) => r.id === id);
	const passed = $derived(marked?.passed === true);
	const missed = $derived(marked !== null && !marked.passed);
	const total = $derived(check.questions.length);
	const hidden = (id: string) => {
		const g = result(id)?.chosen;
		return g === null || g === undefined ? [] : Array.isArray(g) ? g : [g];
	};
</script>

<Card title="Check what you learned" level={2}>
	<div class="stack">
		{#if message}<p class="calm" role="status">{message}</p>{/if}

		{#if passed}
			<p class="win" role="status">
				<span class="tick" aria-hidden="true"><Icon name="check" size={20} stroke={2.5} /></span>
				<span>All {total === 1 ? 'one' : total} right. This lesson is done.</span>
			</p>
			<ol class="qs" role="list">
				{#each check.questions as x, i (x.id)}
					<li><QuestionResult q={x} r={result(x.id)} label="Question {i + 1}" /></li>
				{/each}
			</ol>
			<div class="row">
				<Button href={next.href} size="lg" iconEnd="arrow-right">{next.label}</Button>
			</div>
		{:else}
			{#if missed && marked}
				<p class="small" role="status">
					{marked.right} of {marked.total} right so far. Change the others and try again.
				</p>
			{:else if done}
				<p class="small">You have done this check. You can answer it again any time.</p>
			{:else}
				<p class="small">
					{total === 1 ? 'One question' : `${total} questions`}, then this lesson is done.
				</p>
			{/if}

			<form
				method="POST"
				action="?/check"
				use:busyEnhance={{ busy: (b) => (busy = b), reset: false }}
				class="stack"
			>
				<ol class="qs" role="list">
					{#each check.questions as x, i (x.id)}
						{@const r = result(x.id)}
						<li>
							{#if missed && r?.right}
								<div class="locked">
									<QuestionResult q={x} {r} label="Question {i + 1}" />
									{#each hidden(x.id) as v, k (k)}
										<input type="hidden" name="q:{x.id}" value={v} />
									{/each}
								</div>
							{:else}
								<QuestionField
									q={x}
									bind:answers
									label={missed && r
										? `Question ${i + 1}. Not this time, have another go.`
										: `Question ${i + 1} of ${total}`}
								/>
							{/if}
						</li>
					{/each}
				</ol>
				<div class="row">
					<Button type="submit" size="lg" {busy}>
						{missed ? 'Try again' : 'Check my answers'}
					</Button>
				</div>
			</form>
		{/if}
	</div>
</Card>

<style>
	.qs {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: var(--s-4);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	.small {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.calm {
		margin: 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.win {
		margin: 0;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		font-weight: var(--w-semi);
	}
	.tick {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		border-radius: 50%;
		background: var(--ok);
		color: var(--sf);
		animation: pop var(--dur-3) var(--ease-out) both;
	}
	.locked {
		padding: var(--card-pad);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
	}
	@keyframes pop {
		0% {
			transform: scale(0.6);
			opacity: 0;
		}
		70% {
			transform: scale(1.08);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.tick {
			animation: none;
		}
	}
</style>
