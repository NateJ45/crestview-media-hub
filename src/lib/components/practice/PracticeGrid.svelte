<script lang="ts">
	// The drill rows (DESIGN.md "Practice drills", calmer hub 2026-12-15): quiet rows in one flat
	// list, each a plain icon, the name, the job with one line, then your own state. The rows fill
	// the width, so no slot is left empty. Only your own best; no daily goal, no streak, nothing
	// that asks you to come back.
	import Icon from '../Icon.svelte';
	import { DRILLS, drillCard, passed, type Drill } from '#lib/practice/drills.js';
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
	const of = (id: string) => results.find((r) => r.drill === id);
</script>

<ul class="list" data-tour={tour ? 'drills' : undefined}>
	{#each cards as d, i (d.id)}
		{@const r = of(d.id)}
		<li use:reveal={{ index: i }} data-tour={tour && i === 0 ? 'drill' : undefined}>
			<a href={d.href}>
				<span class="ico"><Icon name={d.icon} size={20} /></span>
				<span class="txt">
					<span class="nm">{d.name}</span>
					<span class="skill">{d.job}. {d.line}</span>
				</span>
				<span class="state">
					{#if r}
						<span class="st">
							<Icon name={passed(r.best) ? 'check' : 'play'} size={14} />
							{passed(r.best) ? 'Passed' : 'Tried'}
						</span>
						<span class="num">Best {r.best}</span>
					{:else}
						<span class="st"><Icon name="play" size={14} /> {d.action}</span>
					{/if}
				</span>
			</a>
		</li>
	{/each}
</ul>

<style>
	.list {
		margin: 0;
		padding: 0;
		list-style: none;
		border-radius: var(--r-lg);
		background: var(--card);
		box-shadow: var(--ring-firm);
		overflow: hidden;
	}
	li + li {
		border-top: 1px solid var(--ln);
	}
	a {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		column-gap: var(--s-3);
		min-height: var(--row-list);
		padding: var(--s-3) var(--card-pad);
		color: var(--ink);
		text-decoration: none;
		transition: background var(--dur-2) var(--ease-out);
	}
	a:hover {
		background: var(--sf2);
	}
	.ico {
		display: grid;
		color: var(--ink2);
	}
	.txt,
	.state {
		display: grid;
	}
	.txt {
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
