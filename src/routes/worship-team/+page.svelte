<script lang="ts">
	// Worship home: the same calm page as /my (docs/DESIGN.md "Home, the calm page"), drawn by the
	// same components from the same logic (`src/lib/home/my-home.ts`): the band and choir dates that
	// wait for an answer, the next date as a lead card, the dates coming up, the month, and the
	// worship team's quiet cards under them. A worship leader's Needs you comes first, and the order
	// ("The usual order" before one is planned) is one quiet row. Every answer posts to an action
	// that already existed (band confirm and decline, the choir's `sing`).
	import { PageHeader } from '#lib/components/ui/index.js';
	import AnswerCards from '#lib/components/home/AnswerCards.svelte';
	import ComingUp from '#lib/components/home/ComingUp.svelte';
	import EmailLeader from '#lib/components/home/EmailLeader.svelte';
	import HomeLayout from '#lib/components/home/HomeLayout.svelte';
	import MonthCalendar from '#lib/components/home/MonthCalendar.svelte';
	import NextDate from '#lib/components/home/NextDate.svelte';
	import QuietCards from '#lib/components/home/QuietCards.svelte';
	import {
		answerCards,
		comingUp,
		dayPlans,
		homeLine,
		marks,
		shootsOn,
		type HomeIn
	} from '#lib/home/my-home.js';
	import { dashBuild } from '#lib/dash-build.js';
	import { longDate } from '#lib/team.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	dashBuild();
	// A worship leader's own list, which only their page brings (+page.ts).
	const NeedsYou = $derived(data.NeedsYou);

	// Nothing here is the rota's: no Sunday rows, no hand-backs, no cover asks.
	const input = $derived<HomeIn>({
		from: data.from,
		cards: [],
		handed: [],
		band: data.band,
		choir: data.choir,
		requests: [],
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
	const empty = $derived(!cards.length && !coming.length);
	const leadRow = $derived(coming.find((r) => r.state === 'yes') ?? null);
	const rest = $derived(leadRow ? coming.filter((r) => r !== leadRow) : coming);
	const line = $derived(homeLine(cards.length, coming.length));

	// "Email my leader": one form for the page, opened on the date it was pressed on.
	let mailOpen = $state(false);
	let mailDate = $state('');
	const onemail = (date: string) => {
		mailDate = date;
		mailOpen = true;
	};
</script>

<svelte:head><title>My Schedule · Crestview Media &amp; Worship</title></svelte:head>

<HomeLayout
	hasCards={cards.length > 0}
	calm={empty
		? data.week.date
			? 'Nothing is on for you yet. When the worship leaders put you on a Sunday, it shows here.'
			: 'The rota has nothing in the next few weeks.'
		: ''}
	hasMid={rest.length > 0}
	hasLead={!!leadRow}
	many={cards.length >= 3}
	quiet={[
		...(data.week.date
			? [
					{
						title: data.hasOrder ? "This Sunday's order" : 'The usual order',
						meta: longDate(data.week.date),
						href: data.orderHref
					}
				]
			: []),
		...(data.canWriteNews
			? [{ title: 'Write worship news', meta: '', href: '/worship-team/news?manage=1' }]
			: [])
	]}
>
	{#snippet header()}
		<PageHeader title="{data.hello}, {data.name}" status={line || undefined} />
		{#if data.needs && NeedsYou}
			<!-- The Worship workspace's Needs you: first for the worship leader, on a phone too. -->
			<NeedsYou
				class="needs-first"
				items={data.needs}
				clear="Every band Sunday in the next three weeks has what it needs, and nobody is waiting on you."
			/>
		{/if}
	{/snippet}
	{#snippet answers()}
		<AnswerCards
			{cards}
			music={data.music}
			{shoots}
			oncant={() => {}}
			{onemail}
			wide={cards.length > 1 && rest.length === 0}
		/>
	{/snippet}
	{#snippet more()}
		<QuietCards cards={data.more} />
	{/snippet}
	{#snippet lead()}
		{#if leadRow}<NextDate
				row={leadRow}
				music={data.music[leadRow.date]}
				shoots={shoots.get(leadRow.date)}
				{onemail}
			/>{/if}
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
	{/snippet}
	{#snippet calendar()}
		<MonthCalendar today={data.today} {marked} {plans} away={data.awayMonth} />
	{/snippet}
</HomeLayout>

<EmailLeader bind:open={mailOpen} date={mailDate} />
