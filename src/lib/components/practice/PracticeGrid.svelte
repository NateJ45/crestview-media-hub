<script lang="ts">
	// The drill cards (DESIGN.md "Practice drills"): one equal tile each with the same anatomy
	// (`drillCard`: icon, name, job, one line, action), in columns that divide the number of
	// drills evenly so no row is left with an orphan. Only your own best and last. No daily goal,
	// no streak, nothing that asks you to come back.
	import Icon from '../Icon.svelte';
	import { DRILLS, drillCard, drillColumns, passed, type Drill } from '#lib/practice/drills.js';
	import { reveal } from '#lib/motion.js';

	let {
		results,
		drills = DRILLS,
		tour = true
	}: {
		results: { drill: string; best: number; last: number; plays: number }[];
		drills?: readonly Drill[];
		/** Carry the tour anchors (the first shelf only, so a key is on the page once). */
		tour?: boolean;
	} = $props();

	const cards = $derived(drills.map(drillCard));
	const cols = $derived(drillColumns(cards.length));
	const of = (id: string) => results.find((r) => r.drill === id);
</script>

<div class="wrap">
	<ul
		class="grid"
		style:--mid={cols.mid}
		style:--wide={cols.wide}
		data-tour={tour ? 'drills' : undefined}
	>
		{#each cards as d, i (d.id)}
			{@const r = of(d.id)}
			<li use:reveal={{ index: i }} data-tour={tour && i === 0 ? 'drill' : undefined}>
				<a href={d.href} style:--c="var(--game-{d.hue})">
					<span class="head">
						<span class="tile"><Icon name={d.icon} size={22} /></span>
						<span>
							<strong>{d.name}</strong>
							<small>{d.job}</small>
						</span>
					</span>
					<span class="skill">{d.line}</span>
					<span class="foot">
						{#if r}
							<span class="state">
								<Icon name={passed(r.best) ? 'check' : 'play'} size={14} />
								{passed(r.best) ? 'Passed' : 'Tried'}
							</span>
							<span class="num">Best <b>{r.best}</b></span>
							<span class="num last">Last <b>{r.last}</b></span>
						{:else}
							<span class="state"><Icon name="play" size={14} /> {d.action}</span>
						{/if}
					</span>
				</a>
			</li>
		{/each}
	</ul>
</div>

<style>
	.wrap {
		container-type: inline-size;
	}
	.grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-auto-rows: 1fr;
		gap: var(--gutter);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		min-width: 0;
	}
	/* One column on a phone, then the even counts from drillColumns. */
	@container (min-width: 34rem) {
		.grid {
			grid-template-columns: repeat(var(--mid), minmax(0, 1fr));
		}
	}
	@container (min-width: 60rem) {
		.grid {
			grid-template-columns: repeat(var(--wide), minmax(0, 1fr));
		}
	}
	a {
		display: grid;
		grid-template-rows: auto 1fr auto;
		gap: var(--s-3);
		min-height: 10.5rem;
		padding: var(--card-pad);
		border-radius: var(--r-lg);
		border-top: 4px solid var(--c);
		background: var(--card);
		box-shadow: var(--e-1);
		color: var(--ink);
		text-decoration: none;
		transition: transform var(--dur-2) var(--ease-out);
	}
	a:hover {
		transform: translateY(var(--lift));
	}
	a:active {
		transform: scale(0.99);
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.head > span:last-child {
		display: grid;
		min-width: 0;
	}
	strong {
		font-size: var(--t-md);
	}
	small {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.tile {
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		flex: none;
		border-radius: var(--r-sm);
		background: color-mix(in srgb, var(--c) 14%, var(--sf));
		color: var(--c);
	}
	.skill {
		color: var(--ink2);
	}
	.foot {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
		font-size: var(--t-sm);
	}
	.state {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		margin-right: auto;
		color: var(--c);
		font-weight: var(--w-bold);
	}
	.num {
		color: var(--ink3);
		font-variant-numeric: tabular-nums;
	}
	.num b {
		color: var(--ink);
	}
	/* A phone: one compact row each (icon tile, title, skill, state word, best), no last. */
	@container (max-width: 33.99rem) {
		.grid {
			grid-auto-rows: auto;
			gap: var(--s-2);
		}
		a {
			grid-template-rows: none;
			grid-template-columns: auto minmax(0, 1fr) auto;
			align-items: center;
			column-gap: var(--s-3);
			row-gap: 0;
			min-height: var(--tap);
			padding: var(--s-3);
		}
		.head {
			display: contents;
		}
		.head small,
		.num.last {
			display: none;
		}
		.tile {
			grid-row: 1 / span 2;
		}
		.head > span:last-child {
			grid-column: 2;
			grid-row: 1;
		}
		.skill {
			grid-column: 2;
			grid-row: 2;
			font-size: var(--t-sm);
		}
		.foot {
			grid-column: 3;
			grid-row: 1 / span 2;
			flex-direction: column;
			align-items: flex-end;
			gap: var(--s-1);
			padding-top: 0;
			border-top: 0;
		}
		.state {
			margin-right: 0;
		}
	}
</style>
