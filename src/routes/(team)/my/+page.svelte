<script lang="ts">
	// My Schedule, the first page (calmer hub step 2, docs/CALMER-HUB-TAKE.md): one calm page for a person across all their
	// teams, in this order: Pending (a card per date, whichever team asked), Confirmed (the dates they
	// are on), Open to take (only when trained for some), the month, where days away are pressed, then
	// one quiet row for anything new. The next date they are on is lifted out as a lead card on the branded
	// band ("You are next on"), and a leader has "Needs you" under it (HomeNeeds, streamed).
	// From 1024px two tracks, the page and a month with their dates; from 1280px the page splits into
	// equal columns (answers; the lead card, then coming up and open places); from 1600px two months.
	// Under the dates, up to four quiet cards (learning, team news, this week, links), only with
	// something to say (2026-12-15). Everything that used to sit here lives on its own page (docs/REFERENCE.md
	// "Home"): the next-Sunday ticket and the day's tools on This Sunday, learning in the Academy,
	// news and the rest in For you, help on /my/help. The logic is `src/lib/home/my-home.ts`.
	import { invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import { PageHeader } from '#lib/components/ui/index.js';
	import AnswerCards from '#lib/components/home/AnswerCards.svelte';
	import ComingUp from '#lib/components/home/ComingUp.svelte';
	import EmailLeader from '#lib/components/home/EmailLeader.svelte';
	import HomeLayout from '#lib/components/home/HomeLayout.svelte';
	import HomeNeeds from '#lib/components/home/HomeNeeds.svelte';
	import MonthCalendar from '#lib/components/home/MonthCalendar.svelte';
	import NextDate from '#lib/components/home/NextDate.svelte';
	import ShootDayCard from '#lib/components/home/ShootDayCard.svelte';
	import QuietCards from '#lib/components/home/QuietCards.svelte';
	import OpenPlaces from '#lib/components/home/OpenPlaces.svelte';
	import {
		answerCards,
		comingUp,
		dayPlans,
		homeLine,
		leadOf,
		marks,
		shootsOn,
		type AnswerCard,
		type HomeIn
	} from '#lib/home/my-home.js';
	import { dashBuild } from '#lib/dash-build.js';
	import type { CantState, WorshipAsk } from '#lib/cant-words.js';
	import type { SundayCard } from '#lib/server/team-sundays.js';
	import CantMakeItSheet from './CantMakeItSheet.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	// Builds in on the first visit this session (DESIGN.md "Dashboards build in").
	dashBuild();

	const input = $derived<HomeIn>({
		from: data.from,
		today: data.today,
		cards: data.cards,
		handed: data.handed,
		band: data.band,
		choir: data.choir,
		requests: data.requests,
		events: data.events,
		shoots: data.shoots ?? []
	});
	const cards = $derived(answerCards(input));
	const coming = $derived(comingUp(input));
	const shoots = $derived(shootsOn(data.shoots ?? []));
	const plans = $derived(dayPlans(data.awayMonth?.busy ?? [], cards, coming, data.shoots ?? []));
	const held = $derived(
		new Set((data.awayMonth?.busy ?? []).filter((b) => b.rowId).map((b) => b.date))
	);
	const marked = $derived(
		marks(cards, coming, data.awayMonth?.items.flatMap((a) => a.days) ?? [], held)
	);
	const empty = $derived(!cards.length && !coming.length && !data.openJobs.length);
	// The next date they said yes to is the lead card; the rest of the dates are rows. A lead is
	// only a date they are on (never a request or a handed-back job).
	const leadRow = $derived(leadOf(coming));
	const rest = $derived(leadRow ? coming.filter((r) => r !== leadRow) : coming);
	// "Start here" sits on the card of the date it is for, answered or not; the quiet card then does
	// not say it twice.
	const start = $derived(
		[leadRow, ...cards].some((c) => c && data.start?.date === c.date.slice(0, 10))
			? data.start
			: null
	);
	const quiet = $derived(
		data.more.filter((c) => !(start && c.id === 'learn' && c.href === start.href))
	);
	// Anything to put beside the answers (Coming up, Open to take, or the one calm line)?
	const hasMid = $derived(rest.length > 0 || data.openJobs.length > 0);
	const line = $derived(homeLine(cards.length, coming.length));

	// "I can't" for an AV or Creative job opens the leaders' form; the other teams' answers go out
	// once it has been sent.
	let sheetFor = $state<SundayCard | null>(null);
	let after: ((given: CantState) => Promise<void>) | null = null;
	/** The band seats and choir Sundays on that card: their part of the same form. */
	let worship = $state<{ ask: WorshipAsk; what: string }[]>([]);
	function oncant(
		c: AnswerCard,
		then: (given: CantState) => Promise<void>,
		asks: { ask: WorshipAsk; what: string }[]
	) {
		after = then;
		worship = asks;
		sheetFor = c.av;
	}
	function oncantLead(id: string) {
		after = null;
		worship = [];
		sheetFor = data.cards.find((c) => c.id === id) ?? null;
	}
	async function sent(given: CantState) {
		const then = after;
		after = null;
		await then?.(given);
		await invalidate('rota:data');
	}

	// "Email my leader": one form for the page, opened on the date it was pressed on. Not for a
	// guardian acting for a child: the note is from the person themselves.
	let mailOpen = $state(false);
	let mailDate = $state('');
	const onemail = $derived(
		data.acting
			? undefined
			: (date: string) => {
					mailDate = date;
					mailOpen = true;
				}
	);
</script>

<svelte:head><title>My Schedule · Crestview Media &amp; Worship</title></svelte:head>

<HomeLayout
	hasCards={cards.length > 0}
	calm={empty
		? 'Nothing is on for you yet. When the leaders put you on the rota, it shows here.'
		: ''}
	{hasMid}
	hasLead={!!leadRow || !!data.needs}
	many={cards.length >= 3}
	quiet={[
		...(data.fresh
			? [{ title: data.fresh.title, meta: data.fresh.meta, href: data.fresh.href }]
			: [])
	]}
>
	{#snippet header()}
		<PageHeader title="{data.hello}, {data.name}" status={line || undefined} />
	{/snippet}
	{#snippet today()}
		{#if data.shootDay}<ShootDayCard day={data.shootDay} />{/if}
	{/snippet}
	{#snippet answers()}
		<AnswerCards
			{cards}
			{oncant}
			{onemail}
			{shoots}
			music={data.music}
			wide={cards.length > 1 && !hasMid}
			helpOn={can(page.data.myRoles, 'gear.read') ? data.today : ''}
			{start}
		/>
	{/snippet}
	{#snippet more()}
		<QuietCards cards={quiet} nextShoots={data.nextShoots} />
	{/snippet}
	{#snippet lead()}
		{#if leadRow}<NextDate
				row={leadRow}
				music={data.music?.[leadRow.date]}
				shoots={shoots.get(leadRow.date)}
				oncant={oncantLead}
				{onemail}
				help={leadRow.date.slice(0, 10) === data.today && can(page.data.myRoles, 'gear.read')}
				start={start?.date === leadRow.date.slice(0, 10) ? start : null}
			/>{/if}
		{#if data.needs}<HomeNeeds needs={data.needs} />{/if}
	{/snippet}
	{#snippet mid()}
		{#if rest.length}
			<div data-tour="home-coming">
				<ComingUp
					rows={rest}
					awayLink={!!data.awayMonth}
					music={data.music}
					{shoots}
					onemail={leadRow ? undefined : onemail}
				/>
			</div>
		{/if}
		{#if data.openJobs.length}
			<div data-tour="home-open"><OpenPlaces jobs={data.openJobs} /></div>
		{/if}
	{/snippet}
	{#snippet calendar()}
		<MonthCalendar
			today={data.today}
			{marked}
			{plans}
			away={data.awayMonth}
			cantHere={(id) => data.cards.some((c) => c.id === id)}
			oncant={oncantLead}
		/>
	{/snippet}
</HomeLayout>

<EmailLeader bind:open={mailOpen} date={mailDate} />
<CantMakeItSheet
	bind:card={sheetFor}
	coordinators={data.coordinators}
	cover={data.cover}
	{worship}
	onsent={sent}
/>
