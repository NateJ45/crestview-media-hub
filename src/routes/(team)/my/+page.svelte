<script lang="ts">
	// Home (calmer hub step 2, docs/CALMER-HUB-TAKE.md): one calm page for a person across all their
	// teams, in this order: Needs your answer (a card per date, whichever team asked), Coming up (the
	// dates they are on), Open to take (only when trained for some), then one quiet row each for away
	// dates and for anything new. From 1024px two columns, the answers and coming up on the left and a
	// month with their dates on the right; from 1280px the left splits again (answers, then coming up
	// and open places). Everything that used to sit here lives on its own page (docs/REFERENCE.md
	// "Home"): the next-Sunday ticket and the day's tools on This Sunday, learning in the Academy,
	// news and the rest in For you, help on /my/help. The logic is `src/lib/home/my-home.ts`.
	import { invalidate } from '$app/navigation';
	import { PageHeader } from '#lib/components/ui/index.js';
	import AnswerCards from '#lib/components/home/AnswerCards.svelte';
	import ComingUp from '#lib/components/home/ComingUp.svelte';
	import MonthCalendar from '#lib/components/home/MonthCalendar.svelte';
	import OpenPlaces from '#lib/components/home/OpenPlaces.svelte';
	import {
		answerCards,
		comingUp,
		homeLine,
		marks,
		type AnswerCard,
		type HomeIn
	} from '#lib/home/my-home.js';
	import { dashBuild } from '#lib/dash-build.js';
	import type { SundayCard } from '#lib/server/team-sundays.js';
	import CantMakeItSheet from './CantMakeItSheet.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	// Builds in on the first visit this session (DESIGN.md "Dashboards build in").
	dashBuild();

	const AWAY = '/my/availability';
	const input = $derived<HomeIn>({
		from: data.from,
		cards: data.cards,
		handed: data.handed,
		band: data.band,
		choir: data.choir,
		requests: data.requests,
		events: data.events
	});
	const cards = $derived(answerCards(input));
	const coming = $derived(comingUp(input));
	const marked = $derived(marks(cards, coming, data.away));
	const empty = $derived(!cards.length && !coming.length && !data.openJobs.length);
	// Anything to put beside the answers (Coming up, Open to take, or the one calm line)?
	const hasMid = $derived(coming.length > 0 || data.openJobs.length > 0);
	const line = $derived(homeLine(cards.length, coming.length));

	// "I can't" for an AV or Creative job opens the leaders' form; the other teams' answers go out
	// once it has been sent.
	let sheetFor = $state<SundayCard | null>(null);
	let after: (() => Promise<void>) | null = null;
	function oncant(c: AnswerCard, then: () => Promise<void>) {
		after = then;
		sheetFor = c.av;
	}
	async function sent() {
		const then = after;
		after = null;
		await then?.();
		await invalidate('rota:data');
	}

	const awayWords = $derived(
		data.awayItems.length > 2
			? `${data.awayItems.slice(0, 2).join(', ')} and ${data.awayItems.length - 2} more`
			: data.awayItems.join(', ')
	);
</script>

<svelte:head><title>Home · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col home">
	<PageHeader title="{data.hello}, {data.name}" status={line || undefined} />

	<div class="grid">
		<div class="main" class:has-cards={cards.length > 0 && hasMid}>
			{#if cards.length}
				<div class="answers" data-tour="home-answers">
					<AnswerCards {cards} {oncant} wide={cards.length > 1 && !hasMid} />
				</div>
			{/if}
			<div class="mid">
				{#if coming.length}
					<div data-tour="home-coming">
						<ComingUp rows={coming} awayHref={AWAY} />
					</div>
				{/if}
				{#if data.openJobs.length}
					<div data-tour="home-open"><OpenPlaces jobs={data.openJobs} /></div>
				{/if}
				{#if empty}
					<p class="calm">
						Nothing is on for you yet. When the leaders put you on the rota, it shows here.
					</p>
				{/if}
			</div>
		</div>

		<div class="side">
			<div class="wide-only" data-tour="home-calendar">
				<MonthCalendar today={data.today} {marked} awayHref={AWAY} />
			</div>
			{#if data.awayItems.length || data.fresh}
				<ul class="quiet" aria-label="Away dates and what is new">
					{#if data.awayItems.length}
						<li>
							<a href={AWAY}>
								<span class="t">Away</span>
								<span class="m">{awayWords}</span>
							</a>
						</li>
					{/if}
					{#if data.fresh}
						<li>
							<a href={data.fresh.href}>
								<span class="t">{data.fresh.title}</span>
								<span class="m">{data.fresh.meta}</span>
							</a>
						</li>
					{/if}
				</ul>
			{/if}
		</div>
	</div>
</div>

<CantMakeItSheet
	bind:card={sheetFor}
	coordinators={data.coordinators}
	cover={data.cover}
	onsent={sent}
/>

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
		.grid {
			grid-template-columns: minmax(0, 1fr) minmax(16rem, 21rem);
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
			grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr));
			align-items: start;
			gap: var(--gutter);
		}
	}
</style>
