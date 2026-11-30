<script lang="ts">
	// The drill cards (DESIGN.md "Practice drills"): one equal tile each, filling the width, with
	// only your own best and last. No daily goal, no streak, nothing that asks you to come back.
	import Icon from '../Icon.svelte';
	import { DRILLS, drillHref, passed, type Drill } from '#lib/practice/drills.js';
	import { reveal } from '#lib/motion.js';

	let {
		results,
		drills = DRILLS
	}: {
		results: { drill: string; best: number; last: number; plays: number }[];
		drills?: readonly Drill[];
	} = $props();

	const of = (id: string) => results.find((r) => r.drill === id);
</script>

<div class="wrap">
	<ul
		class="grid"
		class:five={drills.length === 5}
		class:six={drills.length === 6}
		class:seven={drills.length === 7}
		class:eight={drills.length === 8}
		data-tour="drills"
	>
		{#each drills as d, i (d.id)}
			{@const r = of(d.id)}
			<li use:reveal={{ index: i }} data-tour={i === 0 ? 'drill' : undefined}>
				<a href={drillHref(d)} style:--c="var(--game-{d.hue})">
					<span class="head">
						<span class="tile"><Icon name={d.icon} size={22} /></span>
						<span>
							<strong>{d.title}</strong>
							<small>{d.job}</small>
						</span>
					</span>
					<span class="skill">{d.skill}</span>
					<span class="foot">
						{#if r}
							<span class="state">
								<Icon name={passed(r.best) ? 'check' : 'play'} size={14} />
								{passed(r.best) ? 'Passed' : 'Tried'}
							</span>
							<span class="num">Best <b>{r.best}</b></span>
							<span class="num">Last <b>{r.last}</b></span>
						{:else}
							<span class="state"><Icon name="play" size={14} /> Have a go</span>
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
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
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
	/* Five cards never leave one alone: five across, else three over two. */
	@container (min-width: 40rem) {
		.grid.five {
			grid-template-columns: repeat(6, minmax(0, 1fr));
		}
		.grid.five li {
			grid-column: span 2;
		}
		.grid.five li:nth-child(n + 4) {
			grid-column: span 3;
		}
	}
	/* Six make two even rows of three (never five and one). */
	@container (min-width: 40rem) {
		.grid.six {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	/* Eight: two across, then four over four. */
	@container (min-width: 40rem) {
		.grid.eight {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@container (min-width: 62rem) {
		.grid.eight {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	/* Seven: three over two over two, then four over three; no row is left with one. */
	@container (min-width: 40rem) {
		.grid.seven {
			grid-template-columns: repeat(6, minmax(0, 1fr));
		}
		.grid.seven li {
			grid-column: span 3;
		}
		.grid.seven li:nth-child(-n + 3) {
			grid-column: span 2;
		}
	}
	@container (min-width: 62rem) {
		.grid.seven {
			grid-template-columns: repeat(12, minmax(0, 1fr));
		}
		.grid.seven li {
			grid-column: span 4;
		}
		.grid.seven li:nth-child(-n + 4) {
			grid-column: span 3;
		}
	}
	@container (min-width: 62rem) {
		.grid.five {
			grid-template-columns: repeat(5, minmax(0, 1fr));
		}
		.grid.five li:nth-child(n) {
			grid-column: span 1;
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
		gap: 4px;
		margin-right: auto;
		color: var(--c);
		font-weight: 700;
	}
	.num {
		color: var(--ink3);
		font-variant-numeric: tabular-nums;
	}
	.num b {
		color: var(--ink);
	}
</style>
