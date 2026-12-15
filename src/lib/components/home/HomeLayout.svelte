<script lang="ts">
	// The frame of the calm home (calmer hub step 2): a header, the answers and the dates on the
	// left, the month and the quiet rows on the right from 1024px. It lives here, not in the route,
	// so the page file stays free of local CSS (docs/DESIGN.md "Home, the calm page").
	import type { Snippet } from 'svelte';

	interface Quiet {
		title: string;
		meta: string;
		href: string;
	}

	let {
		header,
		answers,
		mid,
		calendar,
		quiet,
		hasCards,
		calm = '',
		hasMid
	}: {
		header: Snippet;
		answers: Snippet;
		mid: Snippet;
		calendar: Snippet;
		quiet: Quiet[];
		/** Any answer cards waiting. */
		hasCards: boolean;
		/** The one calm line when nothing is on. */
		calm?: string;
		/** Anything in the middle column (coming up, open places). */
		hasMid: boolean;
	} = $props();
</script>

<div class="page-wrap page-col home">
	{@render header()}

	<div class="grid">
		<div class="main" class:has-cards={hasCards && hasMid}>
			{#if hasCards}
				<div class="answers" data-tour="home-answers">{@render answers()}</div>
			{/if}
			<div class="mid">
				{@render mid()}
				{#if calm}<p class="calm">{calm}</p>{/if}
			</div>
		</div>

		<div class="side">
			<div class="wide-only" data-tour="home-calendar">{@render calendar()}</div>
			{#if quiet.length}
				<ul class="quiet" aria-label="Away dates and what is new">
					{#each quiet as q (q.href + q.title)}
						<li>
							<a href={q.href}>
								<span class="t">{q.title}</span>
								<span class="m">{q.meta}</span>
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	</div>
</div>

<style>
	.home {
		gap: var(--s-4);
	}
	.grid {
		display: grid;
		gap: var(--s-6) var(--gutter);
		grid-template-columns: minmax(0, 1fr);
		align-items: start;
	}
	.main,
	.mid,
	.side {
		display: flex;
		flex-direction: column;
		gap: var(--s-6);
		min-width: 0;
	}
	.calm {
		margin: 0;
		padding-inline: var(--s-1);
		color: var(--ink2);
	}
	/* A phone has the dates as rows; the month is for width. */
	.wide-only {
		display: none;
	}
	.quiet {
		list-style: none;
		margin: 0;
		padding: 0;
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow: var(--ring);
		overflow: hidden;
	}
	.quiet li + li {
		border-top: var(--ring-w-1) solid var(--ln);
	}
	.quiet a {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--btn-h-lg);
		padding: var(--s-3) var(--s-4);
		color: var(--ink);
		text-decoration: none;
	}
	.quiet a:hover {
		background: var(--sf2);
	}
	.t {
		font-size: var(--t-base);
	}
	.m {
		font-size: var(--t-sm);
		color: var(--ink2);
		text-align: end;
		overflow-wrap: anywhere;
	}
	@media (min-width: 1024px) {
		/* Coming up and Open to take keep a readable measure, so a date and its answer stay close
		   (docs/DESIGN.md "Home, the calm page"); a phone is left as it is. */
		.mid > :global(*) {
			max-width: 40rem; /* raw-ok: reading measure for dated rows */
		}
		.grid {
			grid-template-columns: minmax(0, 1fr) minmax(
					18rem,
					26rem
				); /* raw-ok: the month column grows with the window */
		}
		.wide-only {
			display: block;
		}
	}
	@media (min-width: 1280px) {
		.main.has-cards {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			gap: var(--gutter);
			align-items: start;
		}
		.main:not(.has-cards) .mid {
			display: grid;
			grid-template-columns: repeat(auto-fit, minmax(18rem, 40rem)); /* raw-ok: same measure */
			align-items: start;
			gap: var(--gutter);
		}
	}
</style>
