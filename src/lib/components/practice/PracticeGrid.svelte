<script lang="ts">
	// A shelf's quick rounds (DESIGN.md "Practice drills"): quiet rows, each a plain icon, the name,
	// one line and, once you have played it, your own state. Beside a picture the rows share its
	// height; on their own they go two across where there is room. The shelf draws the card. Only your own best; no daily goal, no streak, no word on
	// a round you have not tried, nothing that asks you to come back.
	import Icon from '../Icon.svelte';
	import { DRILLS, drillCard, passed, type Drill } from '#lib/practice/drills.js';
	import { reveal } from '#lib/motion.js';

	let {
		results,
		drills = DRILLS,
		named = false,
		beside = false,
		tour = true
	}: {
		results: { drill: string; best: number; last: number; plays: number }[];
		drills?: readonly Drill[];
		/** Say each round's job: for a shelf of more than one. */
		named?: boolean;
		/** The shelf has a practice screen's picture beside these rows. */
		beside?: boolean;
		/** Carry the tour anchors (the first shelf only, so a key is on the page once). */
		tour?: boolean;
	} = $props();

	const cards = $derived(drills.map(drillCard));
	const of = (id: string) => results.find((r) => r.drill === id);
</script>

<div class="rounds">
	<ul class="list" class:beside data-tour={tour ? 'drills' : undefined}>
		{#each cards as d, i (d.id)}
			{@const r = of(d.id)}
			<li use:reveal={{ index: i }} data-tour={tour && i === 0 ? 'drill' : undefined}>
				<a href={d.href}>
					<span class="ico"><Icon name={d.icon} size={20} /></span>
					<span class="txt">
						<span class="nm">{d.name}</span>
						<span class="skill">{named ? `${d.job}. ` : ''}{d.line}</span>
					</span>
					{#if r}
						<span class="state">
							<span class="st">
								<Icon name={passed(r.best) ? 'check' : 'play'} size={14} />
								{passed(r.best) ? 'Passed' : 'Tried'}
							</span>
							<span class="num">Best {r.best}</span>
						</span>
					{/if}
					<span class="chev" aria-hidden="true"><Icon name="chevron" size={20} /></span>
				</a>
			</li>
		{/each}
	</ul>
</div>

<style>
	.rounds {
		container: rounds / inline-size;
		min-width: 0;
	}
	.list {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
	}
	li + li {
		border-top: 1px solid var(--ln);
	}
	/* The shelf's own width: from here its picture stands beside the rows. */
	@container shelf (min-width: 36rem) {
		.beside {
			grid-auto-rows: 1fr;
			height: 100%;
		}
	}
	@container rounds (min-width: 40rem) {
		.list:not(.beside) {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.list:not(.beside) li:nth-child(2) {
			border-top: 0;
		}
		.list:not(.beside) li:nth-child(even) {
			border-left: 1px solid var(--ln);
		}
		.list:not(.beside) li:last-child:nth-child(odd) {
			grid-column: 1 / -1;
		}
	}
	a {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-list);
		padding: var(--s-3) var(--card-pad);
		color: var(--ink);
		text-decoration: none;
		transition: background var(--dur-2) var(--ease-out);
	}
	a:hover {
		background: var(--sf2);
	}
	.ico,
	.chev {
		display: grid;
		flex: none;
		color: var(--ink2);
	}
	.chev {
		color: var(--ink3);
	}
	.txt,
	.state {
		display: grid;
	}
	.txt {
		flex: 1;
		min-width: 0;
	}
	.skill,
	.state {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.state {
		justify-items: end;
	}
	.st {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		color: var(--ink);
	}
	.num {
		font-variant-numeric: tabular-nums;
	}
</style>
