<script lang="ts">
	// The Practice page body (DESIGN.md "Practice drills"). One shelf a job area (Sound, Slides,
	// Stream and camera, Photo and video, For every job), each with that job's practice screens and
	// quick rounds together, and the job you are on next first, with the page's one solid button.
	// Rail (from 1024px; under the shelves on a phone): "Your rounds", only the drills you have
	// played, with your own best as a bar and a word. Nothing asks anyone to play: no "not tried
	// yet" list, no daily goal, no streak, no count of what is left.
	// Picks: Brilliant's practice shelves by topic, Duolingo's practice hub, Khan Academy's skill
	// list with your own mastery beside it.
	import SuggestFix from '../feedback/SuggestFix.svelte';
	import { Card } from '../ui/index.js';
	import PracticeShelf from './PracticeShelf.svelte';
	import { DRILLS, passed } from '#lib/practice/drills.js';
	import {
		drillShelves,
		nextWords,
		ownFirst,
		shelfOf,
		shelfScreens,
		type ShelfPanel
	} from '#lib/practice/shelves.js';
	import type { RailSunday } from '#lib/top-rail.js';

	type Result = { drill: string; best: number; last: number; plays: number };
	let {
		results,
		panels,
		next = null
	}: {
		results: Result[];
		panels: readonly ShelfPanel[];
		/** The next date you are on, from the frame. */
		next?: RailSunday | null;
	} = $props();

	const own = $derived(shelfOf(next?.role));
	const shelves = $derived(ownFirst(drillShelves(), own));

	const played = $derived(
		DRILLS.map((d) => ({ d, r: results.find((x) => x.drill === d.id) })).filter((x) => !!x.r)
	);
	const rounds = $derived(results.reduce((n, r) => n + r.plays, 0));
</script>

<div class="hub">
	<div class="main">
		<div class="shelves">
			{#each shelves as shelf, i (shelf.id)}
				<PracticeShelf
					{shelf}
					{results}
					screens={shelfScreens(shelf, panels)}
					next={next && shelf.id === own ? nextWords(next) : null}
					tour={i === 0}
				/>
			{/each}
		</div>
	</div>

	<aside class="rail" aria-label="Your practice">
		<Card title="Your rounds" sem="progress" pad="md">
			{#if played.length}
				<ul class="bars">
					{#each played as { d, r } (d.id)}
						{#if r}
							<li>
								<span class="nm">{d.title}</span>
								<span class="bar" role="img" aria-label="{d.title}, your best {r.best} of 100">
									<i style:width="{r.best}%"></i>
								</span>
								<span class="n">{r.best}</span>
								<span class="w">{passed(r.best) ? 'Passed' : 'Tried'}</span>
							</li>
						{/if}
					{/each}
				</ul>
				<p class="fine">
					{rounds}
					{rounds === 1 ? 'round' : 'rounds'} played in all. Only you see these.
				</p>
			{:else}
				<p class="fine">Nothing yet. After a round your best shows here, and only you see it.</p>
			{/if}
		</Card>
		<SuggestFix doing="Words on the Practice page" />
	</aside>
</div>

<style>
	.hub {
		display: grid;
		gap: var(--gutter);
		grid-template-columns: minmax(0, 1fr);
		align-items: start;
	}
	.main,
	.rail {
		display: grid;
		gap: var(--gutter);
		min-width: 0;
	}
	.main {
		container: shelves / inline-size;
	}
	.shelves {
		display: grid;
		gap: var(--s-6);
		min-width: 0;
	}
	/* Room for two shelves side by side: read down the first column, then the second. */
	@container shelves (min-width: 64rem) {
		.shelves {
			display: block;
			columns: 2;
			column-gap: var(--gutter);
		}
		.shelves > :global(*) {
			padding-bottom: var(--s-6);
		}
	}
	@media (min-width: 1024px) {
		.hub {
			grid-template-columns: minmax(0, 1fr) minmax(17rem, 21rem);
		}
		.rail {
			position: sticky;
			top: calc(var(--rail-top) + var(--s-4));
		}
	}
	.bars {
		display: grid;
		gap: var(--s-3);
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.bars li {
		display: grid;
		grid-template-columns:
			minmax(0, 1fr)
			4.5rem 2ch auto; /* raw-ok: a short bar and a two-digit best */
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
	}
	.nm {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.bar {
		height: var(--s-2);
		border-radius: var(--r-pill);
		background: var(--sf2);
		box-shadow: var(--ring-firm);
		overflow: hidden;
	}
	.bar i {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--sky);
	}
	.n {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.w {
		color: var(--ink2);
		min-width: 4.5ch; /* raw-ok: "Passed" and "Tried" line up */
	}
	.fine {
		margin: var(--s-3) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.bars + .fine {
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
	}
</style>
