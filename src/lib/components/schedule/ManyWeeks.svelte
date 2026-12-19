<script lang="ts">
	// Services. It opens on the list (ServicesList: a month with dots, folding kinds of service, and
	// "Add a service" for a leader who may); `?view=` picks By Sunday or By person, as below.
	// The full rota, read only: every service from today on with the whole team, by Sunday (cards
	// in a grid that fills the width, a month heading between) or by person (RotaGrid: a row per
	// person, a column per service day, job chips in the cells). Your own jobs carry "You". Only names, jobs, standby, learning and the service
	// note reach this page (src/lib/full-rota.ts); away dates and contacts never do.
	// Coming up, or Earlier (?when=past, newest first). Where the viewer may open them (`links`),
	// names go to the person's profile beside their avatar, jobs to the job's page in the Academy,
	// and each day to its service page (`/my/schedule/<date>`, docs/SERVICE-PAGE-PLAN.md).
	// Many weeks (slice 10): this is the one page behind `/my/schedule` (the old full rota address forwards to it), so
	// both draw the same rota. A choice of "AV and Creative" or "Band" (?team=worship, read here,
	// shown only when the load has the band's weeks) swaps in the band's next eight Sundays.
	// Below 1024px none of that is drawn: `RotaDayList` shows one Sunday at a time and one
	// person's Sundays instead of the grid (DESIGN.md "Full rota on a phone"). Both are rendered
	// on the server and switched by CSS, so nothing flashes.
	// The one rota page (Nathan, 2026-12-09): a leader who may change the rota (`data.desk`, streamed
	// for them only) gets an Edit switch (?edit=1, read here, never in the load) that swaps the
	// read-only views for the Schedule desk (ScheduleDesk: cells, gaps, warnings, Undo), posting
	// to this page's own actions. Outside edit mode the page is exactly the volunteers' view.
	import { serviceName } from '#lib/catalog.js';
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { shortDate } from '#lib/team.js';
	import { tick } from 'svelte';
	import { viewParam } from '#lib/view-param.js';
	import RotaDayList from '#lib/components/team/RotaDayList.svelte';
	import RotaGrid from '#lib/components/team/RotaGrid.svelte';
	import { plural } from '#lib/format.js';
	import EndSquareGrid from '#lib/components/team/EndSquareGrid.svelte';
	import RotaDayCard from '#lib/components/team/RotaDayCard.svelte';
	import PlacesSheet from '#lib/components/service/PlacesSheet.svelte';
	import AddService from '#lib/components/service/AddService.svelte';
	import DateButton from '#lib/components/service/DateButton.svelte';
	import ServicesList from '#lib/components/service/ServicesList.svelte';
	import { servicePanel } from '#lib/components/service/service-panel.svelte.js';
	import ScheduleDesk from '#lib/components/schedule/ScheduleDesk.svelte';
	import type { ScheduleDeskData } from '#lib/server/schedule-desk.js';
	import {
		Button,
		EmptyState,
		Skeleton,
		PageHeader,
		SectionHeader,
		Segmented,
		ViewMenu
	} from '#lib/components/ui/index.js';
	import BandWeeks from '#lib/components/schedule/BandWeeks.svelte';
	import { servicePath } from '#lib/service-page.js';
	import type { ManyWeeksData } from '#lib/server/many-weeks.js';

	type Job = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';

	let { data }: { data: ManyWeeksData } = $props();

	// The view and the span live in the URL (?view=person, ?when=past), so a shared link opens
	// the same one. The view and the person (?who=) only re-slice what the page holds, so they
	// are read here and not by the load: switching them never goes to the server
	// (src/lib/view-param.ts). Only the span (?when=) is different data.
	// An older link to one date (`?date=`, no view) still opens that Sunday.
	const view = $derived(
		viewParam(
			page.url,
			'view',
			['list', 'sunday', 'person'] as const,
			page.url.searchParams.has('date') ? 'sunday' : 'list'
		)
	);
	const days = $derived(data.days ?? []);
	function add() {
		if (data.mayMake) servicePanel.show({ title: 'Add a service', body: addBody });
	}
	// Rota setup's "Add a service" comes here with `?add=1`. The frame shuts every panel after each
	// navigation, so the address is tidied first and the panel opens once that has settled.
	afterNavigate(async () => {
		if (page.url.searchParams.get('add') !== '1') return;
		await setParam('add', null);
		await tick();
		add();
	});
	// One person's Sundays: only a name already on this page, anything else is nobody.
	const who = $derived.by(() => {
		const asked = page.url.searchParams.get('who') ?? '';
		return data.people.find((p) => p.name === asked)?.name ?? null;
	});
	const past = $derived(data.when === 'past');
	const whenHref = (v: 'ahead' | 'past') => {
		const u = new URL(page.url.href);
		if (v === 'past') u.searchParams.set('when', 'past');
		else u.searchParams.delete('when');
		u.searchParams.delete('date');
		if (view !== 'list') u.searchParams.set('view', view);
		return u.search || u.pathname;
	};
	function setParam(key: string, value: string | null) {
		const u = new URL(page.url.href);
		if (value) u.searchParams.set(key, value);
		else u.searchParams.delete(key);
		return goto(u.search || u.pathname, { replace: true, reset: false });
	}
	function setView(v: string) {
		const u = new URL(page.url.href);
		for (const k of ['date', 'who']) u.searchParams.delete(k);
		if (v === 'list') u.searchParams.delete('view');
		else u.searchParams.set('view', v);
		goto(u.search || u.pathname, { replace: true, reset: false });
	}
	const setWhen = (v: string) =>
		goto(whenHref(v === 'past' ? 'past' : 'ahead'), { replace: true, reset: false });

	// Where a name, a job and a day go. Nothing links where the viewer may not go.
	const profileHref = (name: string, mine: boolean) =>
		mine ? '/my/details#profile' : `/my/team/people?who=${encodeURIComponent(name)}`;
	const PATH_JOB: Record<Job, string> = {
		sound: 'sound',
		pp: 'pro',
		stream: 'stream',
		cam: 'camera',
		photo: 'photo',
		video: 'video'
	};
	const jobHref = (tone: string) => `/my/learn/paths?job=${PATH_JOB[tone as Job] ?? 'sound'}`;
	const dateHref = (date: string) => servicePath(date);

	const monthWords = new Intl.DateTimeFormat('en-US', {
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});
	const month = (key: string) => monthWords.format(new Date(`${key}-01T00:00:00Z`));
	// "You're next on Dec 7 (Sound, Traditional) and Dec 21 (Camera)." From the reader's own row.
	const nextLine = $derived.by(() => {
		if (past) return '';
		const mine = data.people.find((p) => p.mine)?.days.slice(0, 2) ?? [];
		if (!mine.length) return '';
		const one = (d: (typeof mine)[number]) =>
			`${shortDate(d.date)} (${d.parts
				.map((p) => (p.service ? `${p.job}, ${serviceName(p.service)}` : p.job))
				.join('; ')})`;
		return `You're next on ${mine.map(one).join(' and ')}.`;
	});
	const services = $derived(data.months.reduce((n, m) => n + m.days.length, 0));
	// A leader who may change the rota's places opens a date's places in a sheet from its card.
	let placesFor = $state<string | null>(null);
	// A leader who may change the rota edits it here (?edit=1, the Lead group's Plan Sundays).
	const canEdit = $derived(!!data.desk);
	const editing = $derived(canEdit && viewParam(page.url, 'edit', ['1'] as const, '') === '1');
	const setEdit = (on: boolean) => setParam('edit', on ? '1' : null);
	// The Band choice (?team=worship): only where the load has the band's weeks (band.read and the
	// band switch on); anything else asked for is the usual rota.
	const teamChoice = $derived(
		data.band && viewParam(page.url, 'team', ['worship'] as const, '') === 'worship'
			? 'worship'
			: 'rota'
	);
	const onBand = $derived(teamChoice === 'worship' && !editing);
	const setTeam = (v: string) => setParam('team', v === 'worship' ? 'worship' : null);
	let band = $state<Awaited<NonNullable<typeof data.band>> | null>(null);
	$effect(() => {
		const next = data.band;
		if (!next) {
			band = null;
			return;
		}
		let live = true;
		next.then((b) => live && (band = b)).catch(() => {});
		return () => {
			live = false;
		};
	});
	// The desk's data arrives streamed; the last answer stays on screen while a save's refresh
	// fetches the next one, so nothing blinks after a change.
	let desk = $state<ScheduleDeskData | null>(null);
	$effect(() => {
		const next = data.desk;
		if (!next) {
			desk = null;
			return;
		}
		let live = true;
		next.then((d) => live && (desk = d)).catch(() => {});
		return () => {
			live = false;
		};
	});
</script>

<svelte:head><title>Services · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap">
	<PageHeader title="Services">
		{#snippet actions()}
			{#if canEdit}
				<!-- Leaders change the rota where they read it: one switch, the same page. -->
				<Button
					variant={editing ? 'primary' : 'secondary'}
					icon={editing ? 'check' : 'edit'}
					aria-pressed={editing}
					onclick={() => setEdit(!editing)}
				>
					{editing ? 'Done' : 'Edit'}
				</Button>
			{/if}
			{#if data.band && !editing}
				<Segmented
					name="rota-team"
					legend="Which team"
					value={teamChoice}
					onchange={setTeam}
					options={[
						{ value: 'rota', label: 'AV and Creative' },
						{ value: 'worship', label: 'Band' }
					]}
				/>
			{/if}
			<span class="cluster" class:gone={editing || onBand}>
				<ViewMenu
					label="Show"
					value={data.when}
					onpick={setWhen}
					options={[
						{ value: 'ahead', label: 'Upcoming' },
						{ value: 'past', label: 'Past' }
					]}
				/>
				<ViewMenu
					label="View"
					value={view}
					onpick={setView}
					options={[
						{ value: 'list', label: 'List' },
						{ value: 'sunday', label: 'By Sunday' },
						{ value: 'person', label: 'By person' }
					]}
				/>
			</span>
			{#if !editing && !onBand && view === 'list'}
				<!-- Below 1024px the month beside the list is behind this. -->
				<span class="folded">
					<DateButton
						date=""
						today={data.today ?? ''}
						days={data.days ?? []}
						hrefFor={servicePath}
						label="Pick a date"
					/>
				</span>
			{/if}
			{#if data.mayMake && !editing && !onBand && view === 'list'}
				<Button icon="plus" onclick={add}>Add a service</Button>
			{/if}
		{/snippet}
	</PageHeader>

	{#if editing}
		{#if desk}
			<ScheduleDesk data={desk} layoutParam="layout" />
			<!-- This is the Schedule desk (the leaders' Schedule pages moved here, 2026-12-11); the
			     rest of planning is the leaders' Schedule destination. -->
			<p class="fine">
				{#if desk.desk === 'creative'}
					Shoots and Creative events are in <a href="/admin/events">Events</a>.
				{:else}
					The draft is in <a href="/admin/draft">Draft rota</a>, and events and meetings in
					<a href="/admin/events">Events</a>.
				{/if}
			</p>
		{:else}
			<Skeleton variant="rows" lines={8} label="Getting the Schedule ready" />
		{/if}
	{:else if onBand}
		{#if band}
			<BandWeeks {band} {dateHref} />
		{:else}
			<Skeleton variant="rows" lines={8} label="Getting the band's Sundays" />
		{/if}
	{:else}
		{#if nextLine}<p class="fine from-wide">{nextLine}</p>{/if}
		{#if view === 'list'}
			<ServicesList {data} {past} />
		{:else if services === 0}
			{#if past}
				<EmptyState title="No earlier Sundays in the rota copy" icon="calendar">
					The rota starts with the Sundays it was given when the hub took it over.
				</EmptyState>
			{:else}
				<EmptyState title="No Sundays in the rota copy yet" icon="calendar">
					The hub adds the Sundays every Monday. Check back then.
				</EmptyState>
			{/if}
		{:else}
			<div class="below-wide">
				<RotaDayList
					months={data.months}
					people={data.people}
					me={data.me}
					links={data.links}
					{dateHref}
					{past}
					{view}
					{who}
				/>
			</div>
		{/if}
		{#if view === 'list' || services === 0}
			<!-- the list and the empty states above stand for every width -->
		{:else if view === 'person'}
			<div class="from-wide">
				<p class="fine">
					{plural(data.people.length, 'person', 'people')} across {plural(services, 'service')}
					{past ? 'over the past year' : 'from now on'}.
				</p>
				<RotaGrid
					months={data.months}
					people={data.people}
					profiles={data.links.profiles}
					{dateHref}
					{past}
					{who}
				/>
			</div>
		{:else}
			<div class="from-wide as-contents">
				{#each data.months as m (m.key)}
					<SectionHeader title={month(m.key)} />
					<EndSquareGrid label={month(m.key)}>
						{#each m.days as d (d.id)}
							<RotaDayCard
								day={d}
								me={data.me}
								{past}
								profileHref={data.links.profiles ? profileHref : undefined}
								jobHref={data.links.jobs ? jobHref : undefined}
								dateHref={dateHref(d.date)}
								onplaces={canEdit ? () => (placesFor = d.date) : undefined}
							/>
						{/each}
					</EndSquareGrid>
				{/each}
			</div>
		{/if}
	{/if}
</div>

<PlacesSheet bind:date={placesFor} />

{#snippet addBody()}
	<AddService {days} ondone={() => servicePanel.close()} />
{/snippet}

<style>
	.gone {
		display: none;
	}
	@media (min-width: 1024px) {
		.folded {
			display: none;
		}
	}
</style>
