<script lang="ts">
	// "Close to earning": the badges you have started on, nearest first, each with the real
	// numbers ("3 of 5 Sundays") and a bar. Above the shelf of everything else. Your own
	// numbers only; nothing is ranked or compared. Never red, and a bar is always beside words.
	import BadgeEmblem from './BadgeEmblem.svelte';
	import { badgeById, type BadgeGoal } from '#lib/badges.js';

	let { goals, bare = false }: { goals: BadgeGoal[]; bare?: boolean } = $props();
	const rows = $derived(
		goals.flatMap((g) => {
			const badge = badgeById(g.id);
			return badge ? [{ ...g, badge, left: g.need - g.have }] : [];
		})
	);
</script>

{#if rows.length}
	<section class="close" class:bare aria-labelledby="close-h">
		<!-- bare: the card around it already says "Close to earning", so the heading is for screen readers only. -->
		<h3 id="close-h" class:visually-hidden={bare}>Close to earning</h3>
		<ul>
			{#each rows as r (r.id)}
				<li>
					<BadgeEmblem badge={r.badge} state="locked" size={40} />
					<div class="t">
						<strong>{r.badge.name}</strong>
						<p class="n">{r.have} of {r.need} {r.unit}</p>
						<div
							class="bar"
							role="progressbar"
							aria-label="{r.badge.name}: {r.have} of {r.need} {r.unit}"
							aria-valuemin={0}
							aria-valuemax={r.need}
							aria-valuenow={r.have}
						>
							<span style:width="{Math.round((r.have / r.need) * 100)}%"></span>
						</div>
						<p class="how">{r.badge.how}</p>
					</div>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	.close {
		container: close / inline-size;
		display: grid;
		gap: var(--s-3);
		padding-bottom: var(--s-4);
		margin-bottom: var(--s-4);
		border-bottom: 1px solid var(--ln);
	}
	/* In a card of its own nothing follows it, so nothing closes it off. */
	.bare {
		padding-bottom: 0;
		margin-bottom: 0;
		border-bottom: 0;
	}
	h3 {
		margin: 0;
		font-size: var(--t-base);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-4);
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	.t {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: var(--s-1);
	}
	.t p {
		margin: 0;
	}
	/* Room for two and two: the badge and how to get it, then how far you are and its bar. */
	@container close (min-width: 32rem) {
		.t {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			column-gap: var(--s-5);
			align-items: center;
		}
		.how {
			grid-area: 2 / 1;
		}
		.bar {
			grid-area: 2 / 2;
		}
	}
	.n {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	.bar {
		height: 8px;
		border-radius: var(--r-pill);
		background: var(--sf2);
		box-shadow: var(--ring);
		overflow: hidden;
	}
	.bar span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--acc);
		transition: width var(--dur-3, var(--dur-3)) var(--ease-out);
	}
	.how {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	@media (prefers-reduced-motion: reduce) {
		.bar span {
			transition: none;
		}
	}
</style>
