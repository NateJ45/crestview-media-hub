<script lang="ts">
	// One job's shelf on the Practice page (DESIGN.md "Practice drills"): one card with the job's
	// practice screen as a picture you press and its quick rounds beside it, under it on a phone.
	// The shelf of the job you are on next comes first, says so (`next`), and holds the page's one
	// solid button. Until a leader has checked a screen at the booth it says so, in quiet words.
	import { page } from '$app/state';
	import { Button, SectionHeader } from '../ui/index.js';
	import { CHECKING_SHORT } from '#lib/trainers.js';
	import type { Drill } from '#lib/practice/drills.js';
	import type { Shelf, ShelfScreen } from '#lib/practice/shelves.js';
	import TrainerThumb from '../trainers/TrainerThumb.svelte';
	import PracticeGrid from './PracticeGrid.svelte';

	let {
		shelf,
		screens,
		results,
		next = null,
		tour = false
	}: {
		shelf: Shelf & { drills: Drill[] };
		screens: ShelfScreen[];
		results: { drill: string; best: number; last: number; plays: number }[];
		/** "You are on Sound on Sunday, January 10.", on the one shelf that is yours. */
		next?: string | null;
		tour?: boolean;
	} = $props();

	const n = $derived(shelf.drills.length);
</script>

{#snippet words(s: ShelfScreen)}
	<span class="words">
		<strong>{s.title}</strong>
		<span class="line">{s.line}</span>
		{#if !page.data.settings.checked[s.key]}<span class="line">{CHECKING_SHORT}</span>{/if}
	</span>
{/snippet}

<section class="shelf" aria-labelledby="shelf-{shelf.id}">
	<SectionHeader
		id="shelf-{shelf.id}"
		title={shelf.title}
		count="{n} quick {n === 1 ? 'round' : 'rounds'}"
		lede={next ?? undefined}
	/>
	<div class="card" class:pictured={screens.length > 0} class:many={screens.length > 1}>
		{#if screens.length}
			<ul class="screens">
				{#each screens as s, i (s.key)}
					<li>
						{#if next && i === 0}
							<!-- The button names it and opens it, so the picture is only a bigger place to press. -->
							<div class="open">
								<a class="pic" href={s.href} tabindex="-1" aria-hidden="true">
									<TrainerThumb id={s.picture} />
								</a>
								{@render words(s)}
							</div>
							<div class="go">
								<Button href={s.href} iconEnd="arrow-right" full>{s.action}</Button>
							</div>
						{:else}
							<a class="open" href={s.href}>
								<span class="pic"><TrainerThumb id={s.picture} /></span>
								{@render words(s)}
							</a>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
		<PracticeGrid {results} drills={shelf.drills} named={shelf.jobs.length > 1} {tour} />
	</div>
</section>

<style>
	.shelf {
		container: shelf / inline-size;
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	.card {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		border-radius: var(--r-lg);
		background: var(--card);
		box-shadow: var(--ring-firm);
		overflow: hidden;
	}
	.screens {
		display: grid;
		margin: 0;
		padding: 0;
		border-bottom: 1px solid var(--ln);
		list-style: none;
	}
	li + li {
		border-top: 1px solid var(--ln);
	}
	.open {
		display: grid;
		grid-template-columns: 7.5rem minmax(0, 1fr);
		gap: var(--s-3);
		align-items: center;
		padding: var(--s-3) var(--card-pad);
		color: var(--ink);
		text-decoration: none;
		transition: background var(--dur-2) var(--ease-out);
	}
	a.open:hover {
		background: var(--sf2);
	}
	.pic {
		display: block;
		aspect-ratio: 16 / 10;
		border-radius: var(--r-sm);
		overflow: hidden;
	}
	.pic :global(svg) {
		transition: transform var(--dur-3) var(--ease-out);
	}
	.words {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	strong {
		line-height: var(--lh-head);
	}
	.line {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.go {
		padding: 0 var(--card-pad) var(--s-4);
	}
	@container shelf (min-width: 36rem) {
		.pictured {
			grid-template-columns: minmax(13rem, 18rem) minmax(0, 1fr);
		}
		.screens {
			align-content: start;
			border-right: 1px solid var(--ln);
			border-bottom: 0;
		}
		.open {
			grid-template-columns: minmax(0, 1fr);
			padding: var(--card-pad);
		}
		.go {
			padding: 0 var(--card-pad) var(--card-pad);
		}
	}
	/* Room for two pictures side by side. */
	@container shelf (min-width: 64rem) {
		.many {
			grid-template-columns: 36rem minmax(0, 1fr);
		}
		.many .screens {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.many li + li {
			border-top: 0;
			border-left: 1px solid var(--ln);
		}
	}
	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		.open:hover .pic :global(svg) {
			transform: scale(1.04);
		}
	}
</style>
