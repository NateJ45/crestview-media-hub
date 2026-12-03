<script lang="ts">
	// Under the drill cards: your own best per drill as plain bars, and how practice works. Two
	// cards that share the rest of the panel's height. Only your own numbers, nothing compared,
	// no streak. DESIGN.md "Practice drills".
	import SuggestFix from '../feedback/SuggestFix.svelte';
	import { Card } from '../ui/index.js';
	import PracticeScreens from '../trainers/PracticeScreens.svelte';
	import { TRAINERS } from '#lib/trainers.js';
	import { DRILLS, passed } from '#lib/practice/drills.js';

	let { results }: { results: { drill: string; best: number; last: number; plays: number }[] } =
		$props();
	const rows = $derived(DRILLS.map((d) => ({ d, r: results.find((x) => x.drill === d.id) })));
	const tried = $derived(rows.filter((x) => x.r).length);
	const rounds = $derived(results.reduce((n, r) => n + r.plays, 0));
</script>

<div class="two">
	<Card title="Your rounds" sem="progress" figure="{tried} of {DRILLS.length} tried" pad="md">
		<ul class="bars">
			{#each rows as { d, r } (d.id)}
				<li>
					<span class="nm">{d.title}</span>
					{#if r}
						<span class="bar" role="img" aria-label="{d.title}, your best {r.best} of 100">
							<i style:width="{r.best}%"></i>
						</span>
						<span class="n">{r.best}{passed(r.best) ? ', passed' : ''}</span>
					{:else}
						<span class="none">Not tried yet</span>
					{/if}
				</li>
			{/each}
		</ul>
		<SuggestFix doing="Words on the Practice page" />
		<p class="fine">{rounds} {rounds === 1 ? 'round' : 'rounds'} played in all.</p>
	</Card>
	<PracticeScreens trainers={TRAINERS} more={false} />
	<Card title="How practice works" sem="learning" pad="md">
		<ul class="how">
			<li><strong>Play</strong> is one short round with a score only you see.</li>
			<li><strong>Learn</strong> has no clock and no score: step through at your own pace.</li>
			<li>
				A round saves your best and your last. Nothing is compared and nothing asks you to come
				back.
			</li>
			<li>Every drill has the same thing in words, for a screen reader or a quiet moment.</li>
		</ul>
	</Card>
</div>

<style>
	.two {
		display: grid;
		gap: var(--gutter);
		grid-template-columns: minmax(0, 1fr);
		flex: 1 1 auto;
		align-items: stretch;
	}
	@media (min-width: 1024px) {
		.two {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		/* Your rounds runs down the left; the screens and how it works share the right. */
		.two > :global(:first-child) {
			grid-row: span 2;
		}
	}
	@media (min-width: 1280px) {
		.two {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
		.two > :global(:first-child) {
			grid-row: auto;
		}
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.bars {
		display: grid;
		gap: var(--s-1);
	}
	.bars li {
		display: grid;
		grid-template-columns: minmax(5.5rem, 9rem) minmax(3rem, 1fr) auto;
		align-items: center;
		gap: var(--s-3);
		min-height: 2.25rem;
	}
	.nm {
		font-weight: var(--w-semi);
	}
	.bar {
		height: 10px;
		border-radius: var(--r-pill);
		background: var(--sf2);
		overflow: hidden;
	}
	.bar i {
		transition: width var(--dur-move) var(--ease-out);
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--acc);
	}
	@media (prefers-reduced-motion: reduce) {
		.bar i {
			transition: none;
		}
	}
	.n,
	.none {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	.none {
		grid-column: 2 / -1;
	}
	.fine {
		margin: var(--s-3) 0 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.how {
		display: grid;
		gap: var(--s-3);
	}
</style>
