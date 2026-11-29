<script lang="ts">
	// The drill cards (DESIGN.md "Practice drills"): one equal tile each, filling the width, with
	// only your own best and last. No daily goal, no streak, nothing that asks you to come back.
	import Icon from '../Icon.svelte';
	import { DRILLS, passed, type Drill } from '#lib/practice/drills.js';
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

<ul class="grid">
	{#each drills as d, i (d.id)}
		{@const r = of(d.id)}
		<li use:reveal={{ index: i }}>
			<a href="/my/learn/practice/{d.id}" style:--c="var(--game-{d.hue})">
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

<style>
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
