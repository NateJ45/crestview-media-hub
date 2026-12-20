<script lang="ts">
	// The frame of the calm home (calmer hub step 2): a header, the answers and the dates on the
	// left, the month and the quiet rows on the right from 1024px. From 1280px the left splits in
	// two (answers beside the next date and the list, or the next date beside the list), and the
	// columns share the width in proportion, so nothing stands alone at the far edge and no row is
	// stretched thin (docs/DESIGN.md "Home, the calm page"). It lives here, not in the route, so the
	// page file stays free of local CSS.
	import type { Snippet } from 'svelte';

	interface Quiet {
		title: string;
		meta: string;
		href: string;
	}

	let {
		header,
		today,
		answers,
		lead,
		mid,
		calendar,
		quiet,
		hasCards,
		calm = '',
		hasMid,
		hasLead = false,
		many = false,
		more
	}: {
		header: Snippet;
		/** Something on today that leads the page, the full width (a shoot's checklist). */
		today?: Snippet;
		answers: Snippet;
		/** The next date as a lead card, and a leader's Needs you under it. */
		lead: Snippet;
		mid: Snippet;
		calendar: Snippet;
		quiet: Quiet[];
		/** Any answer cards waiting. */
		hasCards: boolean;
		/** The one calm line when nothing is on. */
		calm?: string;
		/** Anything in the middle column (coming up, open places). */
		hasMid: boolean;
		/** Anything in `lead`: a next date, or a leader's list. */
		hasLead?: boolean;
		/** Three or more answers waiting: on a very wide screen they take two columns of their own. */
		many?: boolean;
		/** The quiet cards under the dates (a row across the whole width). */
		more?: Snippet;
	} = $props();

	// Two columns on the left only when two of the three groups are there; one group takes the width.
	const split = $derived([hasCards, hasLead, hasMid].filter(Boolean).length > 1);
</script>

<div class="page-wrap page-col home">
	{@render header()}
	{#if today}{@render today()}{/if}

	<div class="grid">
		<div class="main" class:split class:has-cards={hasCards} class:has-lead={hasLead} class:many>
			{#if hasCards}
				<div class="answers" data-tour="home-answers">{@render answers()}</div>
			{/if}
			{#if hasLead}
				<div class="lead" data-tour="home-next">{@render lead()}</div>
			{/if}
			{#if hasMid || calm}
				<div class="mid">
					{@render mid()}
					{#if calm}<p class="calm">{calm}</p>{/if}
				</div>
			{/if}
		</div>

		<div class="side">
			<div class="month" id="away" data-tour="home-calendar">{@render calendar()}</div>
			{#if quiet.length}
				<ul class="quiet" aria-label="More for you">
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

	{#if more}{@render more()}{/if}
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
	.lead,
	.mid,
	.side {
		display: flex;
		flex-direction: column;
		gap: var(--s-6);
		min-width: 0;
		align-items: stretch;
	}
	.answers,
	.lead {
		min-width: 0;
	}
	.calm {
		margin: 0;
		padding-inline: var(--s-1);
		color: var(--ink2);
	}
	/* Under the dates on a phone, beside them from 1024px: days away are pressed on it. */
	.month {
		min-width: 0;
		scroll-margin-top: calc(var(--rail-top) + var(--s-4));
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
		.grid {
			grid-template-columns: minmax(0, 1fr) minmax(
					18rem,
					26rem
				); /* raw-ok: the month column grows with the window */
		}
	}
	/* From 1280px the left splits: answers beside the lead and the list, or the lead beside the
	   list, and a group on its own takes the room it has. The columns are proportions, not
	   measures, so the list never ends far from the dates it answers for. */
	@media (min-width: 1280px) {
		.main.split {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: var(--s-6) var(--gutter);
			align-items: start;
		}
		/* The rows on the right keep their own heights; a long run of answers never pushes them apart. */
		.main.split.has-cards {
			grid-template-rows: auto 1fr;
		}
		.main.split.has-cards .answers {
			grid-column: 1;
			grid-row: 1 / span 2;
		}
		.main.split.has-cards .lead {
			grid-column: 2;
			grid-row: 1;
		}
		.main.split.has-cards .mid {
			grid-column: 2;
			grid-row: 2;
		}
		.main.split:not(.has-cards) .lead {
			grid-column: 1;
			grid-row: 1;
		}
		.main.split:not(.has-cards) .mid {
			grid-column: 2;
			grid-row: 1 / span 2;
		}
		/* Lead card and answers alone, or the list alone: the lead takes column 2 beside the cards. */
		.main.split.has-cards:not(.has-lead) .mid {
			grid-row: 1 / span 2;
		}
		.main:not(.split) .mid {
			display: grid;
			grid-template-columns: repeat(
				auto-fit,
				minmax(18rem, 1fr)
			); /* raw-ok: columns share the width */
			align-items: start;
			gap: var(--gutter);
		}
	}
	/* Wide: the month gets two months' worth of room, in proportion to the left, and a long run of
	   answers lies two across above the lead and the list instead of one tall column. */
	/* prettier-ignore */
	@media (min-width: 1600px) { /* raw-ok: first width where two months and the lead fit beside the list; above the 1280 step */
		.grid {
			grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		}
		.main.split.many .answers {
			grid-column: 1 / -1;
			grid-row: 1;
		}
		.main.split.many .answers :global(.cards) {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.main.split.many .answers :global(.card:last-child:nth-child(odd)) {
			grid-column: 1 / -1;
		}
		.main.split.many.has-lead .lead {
			grid-column: 1;
			grid-row: 2;
		}
		.main.split.many .mid {
			grid-column: 2;
			grid-row: 2;
		}
		.main.split.many:not(.has-lead) .mid {
			grid-column: 1 / -1;
			grid-row: 2;
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: var(--gutter);
			align-items: start;
		}
	}
</style>
