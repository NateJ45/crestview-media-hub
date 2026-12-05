<script lang="ts">
	// The Practice page body (polish 2026-12-05, DESIGN.md "Practice drills"). Fifteen equal cards
	// in one wall read as a chore list; the page is now shelves by job, so a person finds their
	// own job's warm-ups at a glance, with a quiet rail beside them. Main column: the practice
	// screens (the trainers), then one shelf per job area (Sound, Slides, Stream and camera,
	// Photo and video, For every job), each a `PracticeGrid` of that area's drills. Rail (from
	// 1024px; under the shelves on a phone): "Your rounds", only the drills you have played, with
	// your own best as a bar and a word; "How practice works". Nothing asks anyone to play: no
	// "not tried yet" list, no daily goal, no streak, no count of what is left.
	// Picks: Brilliant's practice shelves by topic, Duolingo's practice hub (the trainers first),
	// Khan Academy's skill list with your own mastery beside it.
	import SuggestFix from '../feedback/SuggestFix.svelte';
	import { Card, IconTile } from '../ui/index.js';
	import PracticeGrid from './PracticeGrid.svelte';
	import PracticeScreens from '../trainers/PracticeScreens.svelte';
	import { TRAINERS } from '#lib/trainers.js';
	import { DRILLS, passed } from '#lib/practice/drills.js';
	import { drillShelves } from '#lib/practice/shelves.js';

	type Result = { drill: string; best: number; last: number; plays: number };
	let { results }: { results: Result[] } = $props();

	const shelves = drillShelves();

	const played = $derived(
		DRILLS.map((d) => ({ d, r: results.find((x) => x.drill === d.id) })).filter((x) => !!x.r)
	);
	const rounds = $derived(results.reduce((n, r) => n + r.plays, 0));
</script>

<div class="hub">
	<div class="main">
		<PracticeScreens trainers={TRAINERS} more={false} />
		{#each shelves as s, si (s.id)}
			{@const drills = s.drills}
			<section class="shelf" aria-labelledby="shelf-{s.id}">
				<h2 id="shelf-{s.id}">
					<IconTile sem={s.sem} size="sm" />
					<span>{s.title}</span>
					<small>{drills.length} {drills.length === 1 ? 'drill' : 'drills'}</small>
				</h2>
				<PracticeGrid {results} {drills} tour={si === 0} />
			</section>
		{/each}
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
		<Card title="How practice works" sem="learning" pad="md">
			<ul class="how">
				<li><strong>Play</strong> is one short round with a score only you see.</li>
				<li><strong>Learn</strong> has no clock and no score: step through at your own pace.</li>
				<li>A round keeps your best and your last. Nothing is compared, nothing asks you back.</li>
				<li>Every drill has the same thing in words, for a screen reader or a quiet moment.</li>
			</ul>
			<SuggestFix doing="Words on the Practice page" />
		</Card>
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
	@media (min-width: 1024px) {
		.hub {
			grid-template-columns: minmax(0, 1fr) minmax(17rem, 21rem);
		}
		.rail {
			position: sticky;
			top: calc(var(--rail-top) + var(--s-4));
		}
	}
	.shelf {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	h2 {
		margin: var(--s-3) 0 0;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		font-size: var(--t-lg);
		line-height: var(--lh-head);
		letter-spacing: var(--track-head);
	}
	h2 small {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
		letter-spacing: 0;
	}
	.bars,
	.how {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: var(--s-3);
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
		font-weight: var(--w-semi);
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
		font-weight: var(--w-semi);
	}
	.w {
		color: var(--ink2);
		min-width: 4.5ch; /* raw-ok: "Passed" and "Tried" line up */
	}
	.how {
		margin-bottom: var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.how strong {
		color: var(--ink);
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
