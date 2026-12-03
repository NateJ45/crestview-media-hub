<script lang="ts">
	// One marked question: Right or Not this time (neutral, never red), then what was right.
	// one: the choices with the right one marked and your own pick beside it. many: each right
	// choice marked and your picks tagged. order: "Right order" and "Your order" side by side.
	// `reveal` false (a lesson check that missed) shows only the mark: no answer, no why.
	import Icon from '#lib/components/Icon.svelte';
	import { Badge } from '#lib/components/ui/index.js';
	import type { MarkedQuestion, PublicQuestion } from '#lib/courses.js';

	let {
		q,
		r,
		label,
		reveal = true
	}: {
		q: PublicQuestion;
		r: MarkedQuestion | undefined;
		label: string;
		reveal?: boolean;
	} = $props();

	const rightSet = $derived(
		q.type === 'one'
			? [r?.answer as number]
			: q.type === 'many'
				? ((r?.answer as number[] | undefined) ?? [])
				: []
	);
	const mine = $derived(
		q.type === 'one'
			? r?.chosen == null
				? []
				: [r.chosen as number]
			: q.type === 'many'
				? ((r?.chosen as number[] | null | undefined) ?? [])
				: []
	);
	const rightOrder = $derived(
		q.type === 'order' ? ((r?.answer as string[] | undefined) ?? []) : []
	);
	const myOrder = $derived(
		q.type === 'order' ? ((r?.chosen as string[] | null | undefined) ?? []) : []
	);
</script>

<div class="stack">
	<p class="qn">
		{label}
		<Badge tone={r?.right ? 'ok' : 'neutral'}>{r?.right ? 'Right' : 'Not this time'}</Badge>
	</p>
	<p class="prompt">{q.prompt}</p>
	{#if reveal}
		{#if q.type === 'order'}
			<div class="orders">
				<div>
					<p class="cap">Right order</p>
					<ol class="answers" role="list">
						{#each rightOrder as w, i (w)}
							<li class="right">
								<span class="pos" aria-hidden="true">{i + 1}</span><span>{w}</span>
							</li>
						{/each}
					</ol>
				</div>
				{#if !r?.right}
					<div>
						<p class="cap">Your order</p>
						{#if myOrder.length}
							<ol class="answers" role="list">
								{#each myOrder as w, i (w)}
									<li class:mine={w !== rightOrder[i]}>
										<span class="pos" aria-hidden="true">{i + 1}</span><span>{w}</span>
									</li>
								{/each}
							</ol>
						{:else}
							<p class="small">You left this one blank.</p>
						{/if}
					</div>
				{/if}
			</div>
		{:else}
			<ul class="answers" role="list">
				{#each q.choices as c, ci (ci)}
					{@const isRight = rightSet.includes(ci)}
					{@const isMine = mine.includes(ci)}
					<li class:right={isRight} class:mine={isMine && !isRight}>
						{#if isRight}<Icon name="check" size={18} />{/if}
						<span>{c}</span>
						{#if isRight && isMine}
							<span class="tag">Right, and you picked it</span>
						{:else if isRight}
							<span class="tag">Right answer</span>
						{:else if isMine}
							<span class="tag">Your answer</span>
						{/if}
					</li>
				{/each}
			</ul>
			{#if !mine.length}<p class="small">You left this one blank.</p>{/if}
		{/if}
		{#if r?.why}<p class="why">{r.why}</p>{/if}
	{/if}
</div>

<style>
	.qn {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.prompt {
		margin: 0;
		font-weight: var(--w-semi);
		font-size: var(--t-md);
	}
	.cap {
		margin: 0 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.small {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.orders {
		display: grid;
		gap: var(--s-4);
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
	}
	.answers {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: var(--s-2);
	}
	.answers li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		border: 1px solid var(--ln);
		color: var(--ink2);
	}
	.answers li.right {
		border-color: var(--ok);
		background: var(--okbg);
		color: var(--ink);
	}
	.answers li.mine {
		border-style: dashed;
		color: var(--ink);
	}
	.pos {
		flex: none;
		font-variant-numeric: tabular-nums;
		font-weight: var(--w-semi);
		min-width: 1.25em;
	}
	.tag {
		margin-left: auto;
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.why {
		margin: 0;
		padding-left: var(--s-3);
		border-left: 3px solid var(--ln);
	}
</style>
