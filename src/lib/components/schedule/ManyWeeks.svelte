<script lang="ts">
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
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { shortDate } from '#lib/team.js';
	import { viewParam } from '#lib/view-param.js';
	import RotaDayList from '#lib/components/team/RotaDayList.svelte';
	import RotaGrid from '#lib/components/team/RotaGrid.svelte';
	import { plural } from '#lib/format.js';
	import EndSquareGrid from '#lib/components/team/EndSquareGrid.svelte';
	import RotaDayCard from '#lib/components/team/RotaDayCard.svelte';
	import ScheduleDesk from '#lib/components/schedule/ScheduleDesk.svelte';
	import type { ScheduleDeskData } from '#lib/server/schedule-desk.js';
	import {
		Button,
		Chip,
		ChipRow,
		EmptyState,
		Skeleton,
		PageHeader,
		SectionHeader,
		Segmented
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
	const view = $derived(viewParam(page.url, 'view', ['sunday', 'person'] as const, 'sunday'));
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
		return u.search || u.pathname;
	};
	function setParam(key: string, value: string | null) {
		const u = new URL(page.url.href);
		if (value) u.searchParams.set(key, value);
		else u.searchParams.delete(key);
		goto(u.search || u.pathname, { replace: true, reset: false });
	}
	const setView = (v: string) => setParam('view', v === 'person' ? 'person' : null);
	const setWhen = (v: string) => setParam('when', v === 'past' ? 'past' : null);

	// Where a name, a job and a day go. Nothing links where the viewer may not go.
	const profileHref = (name: string, mine: boolean) =>
		mine ? '/my/details#profile' : `/my/team?who=${encodeURIComponent(name)}`;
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

<svelte:head><title>Full rota · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap">
	<PageHeader
		title="Full rota"
		lede={editing
			? 'Open a Sunday to change it. Every save goes straight into the rota, with Undo.'
			: undefined}
	>
		{#snippet tabs()}
			<div class="below-wide" class:gone={editing || onBand}>
				<ChipRow kind="views" label="Which Sundays">
					<Chip href={whenHref('ahead')} label="Coming up" selected={!past} replace />
					<Chip href={whenHref('past')} label="Earlier" selected={past} replace />
				</ChipRow>
			</div>
		{/snippet}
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
			<span class="cluster from-wide" class:gone={editing || onBand}>
				<Segmented
					name="rota-when"
					legend="Which Sundays"
					value={data.when}
					onchange={setWhen}
					options={[
						{ value: 'ahead', label: 'Coming up' },
						{ value: 'past', label: 'Earlier' }
					]}
				/>
				<Segmented
					name="rota-view"
					legend="Show the rota"
					value={view}
					onchange={setView}
					options={[
						{ value: 'sunday', label: 'By Sunday' },
						{ value: 'person', label: 'By person' }
					]}
				/>
			</span>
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
		{#if services === 0}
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
		{#if services === 0}
			<!-- the empty states above stand for every width -->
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
							/>
						{/each}
					</EndSquareGrid>
				{/each}
			</div>
		{/if}
	{/if}
</div>

<style>
	.gone {
		display: none;
	}
</style>
