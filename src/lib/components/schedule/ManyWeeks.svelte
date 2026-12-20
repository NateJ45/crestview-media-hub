<script lang="ts">
	// Services (`/my/schedule`). It opens on the list (ServicesList: a month with dots, folding kinds of
	// service, and "Add a service" for a leader who may); `?view=` picks one of two others:
	// - Many weeks (`weeks`, WeeksGrid): dates across, the order and every team down, gaps filled in
	//   place by a leader, more dates on request. It reads its own dates (`/my/schedule/weeks`), so
	//   nothing of it is in this page's load. The old `?view=sunday`, `?date=` and `?team=worship`
	//   addresses open it.
	// - By person (`person`): RotaGrid from 1024px (a row per person, a column per service day), and
	//   one person's Sundays below that (RotaDayList). Both are rendered on the server and switched by
	//   CSS, so nothing flashes. Only names, jobs, standby, learning and the service note are in it
	//   (src/lib/full-rota.ts); away dates and contacts never are.
	// Upcoming, or Past (?when=past, newest first), for the list and By person.
	// A leader who may change the rota (`data.desk`, streamed for them only) gets an Edit switch
	// (?edit=1, read here, never in the load) that swaps the views for the Schedule desk
	// (ScheduleDesk: cells, gaps, warnings, Undo), posting to this page's own actions.
	import { serviceName } from '#lib/catalog.js';
	import { specialName } from '#lib/day-services.js';
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { shortDate } from '#lib/team.js';
	import { tick } from 'svelte';
	import { usePageKeys } from '#lib/page-keys.svelte.js';
	import { viewParam } from '#lib/view-param.js';
	import RotaDayList from '#lib/components/team/RotaDayList.svelte';
	import RotaGrid from '#lib/components/team/RotaGrid.svelte';
	import { plural } from '#lib/format.js';
	import AddService from '#lib/components/service/AddService.svelte';
	import DateButton from '#lib/components/service/DateButton.svelte';
	import ServicesList from '#lib/components/service/ServicesList.svelte';
	import { servicePanel } from '#lib/components/service/service-panel.svelte.js';
	import ScheduleDesk from '#lib/components/schedule/ScheduleDesk.svelte';
	import SuggestPanel from '#lib/components/schedule/SuggestPanel.svelte';
	import WeeksGrid from '#lib/components/schedule/WeeksGrid.svelte';
	import type { ScheduleDeskData } from '#lib/server/schedule-desk.js';
	import { Button, EmptyState, Skeleton, PageHeader, ViewMenu } from '#lib/components/ui/index.js';
	import { isServiceDate, servicePath } from '#lib/service-page.js';
	import type { ManyWeeksData } from '#lib/server/many-weeks.js';

	let { data }: { data: ManyWeeksData } = $props();

	// The view and the span live in the URL (?view=person, ?when=past), so a shared link opens
	// the same one. The view and the person (?who=) only re-slice what the page holds, so they
	// are read here and not by the load: switching them never goes to the server
	// (src/lib/view-param.ts). Only the span (?when=) is different data.
	// Older links keep working: By Sunday (`?view=sunday`), one date (`?date=`) and the band's
	// Sundays (`?team=worship`) are all in Many weeks now.
	const view = $derived.by(() => {
		const q = page.url.searchParams;
		const old = q.has('date') || q.get('team') === 'worship' ? 'weeks' : 'list';
		const v = viewParam(page.url, 'view', ['list', 'weeks', 'sunday', 'person'] as const, old);
		return v === 'sunday' ? 'weeks' : v;
	});
	const fromDate = $derived.by(() => {
		const d = page.url.searchParams.get('date') ?? '';
		return isServiceDate(d) ? d : '';
	});
	const days = $derived(data.days ?? []);
	function add() {
		if (data.mayMake) servicePanel.show({ title: 'Add a service', body: addBody });
	}
	// Suggestions (the old Draft rota helper, `rota.draft`): a button in Many weeks' header opens it in
	// the side panel, and `?suggest=1` does the same, with `?weeks=` (4, 8, 12) as its first span.
	let suggestFrom = $state<number | undefined>(undefined);
	function suggest(weeks = suggestWeeks()) {
		if (!data.mayDraft) return;
		suggestFrom = weeks;
		servicePanel.show({ title: 'Suggestions', body: suggestBody });
	}
	const suggestWeeks = () => Number(page.url.searchParams.get('weeks')) || undefined;
	// Rota setup's "Add a service" comes here with `?add=1`. The frame shuts every panel after each
	// navigation, so the address is tidied first and the panel opens once that has settled.
	afterNavigate(async () => {
		const asked =
			page.url.searchParams.get('add') === '1'
				? 'add'
				: page.url.searchParams.get('suggest') === '1'
					? 'suggest'
					: '';
		if (!asked) return;
		// `weeks` is read before the address is tidied, and stays in it.
		const weeks = suggestWeeks();
		await setParam(asked, null);
		await tick();
		if (asked === 'add') add();
		else suggest(weeks);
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
		for (const k of ['date', 'who', 'team']) u.searchParams.delete(k);
		if (v === 'list') u.searchParams.delete('view');
		else u.searchParams.set('view', v);
		goto(u.search || u.pathname, { replace: true, reset: false });
	}
	usePageKeys(() => [
		...(view !== 'weeks' && !editing
			? [{ key: 'm', label: 'Many weeks', run: () => setView('weeks') }]
			: []),
		...(view !== 'list' && !editing
			? [{ key: 'l', label: 'List of services', run: () => setView('list') }]
			: [])
	]);
	const setWhen = (v: string) =>
		goto(whenHref(v === 'past' ? 'past' : 'ahead'), { replace: true, reset: false });

	const dateHref = (date: string) => servicePath(date);
	// "You're next on Dec 7 (Sound, Traditional) and Dec 21 (Camera)." From the reader's own row.
	const nextLine = $derived.by(() => {
		if (past) return '';
		const mine = data.people.find((p) => p.mine)?.days.slice(0, 2) ?? [];
		if (!mine.length) return '';
		const one = (d: (typeof mine)[number]) =>
			`${shortDate(d.date)} (${d.parts
				.map((p) =>
					p.service
						? `${p.job}, ${d.special ? specialName(d.note) : serviceName(p.service, d.date)}`
						: p.job
				)
				.join('; ')})`;
		return `You're next on ${mine.map(one).join(' and ')}.`;
	});
	const services = $derived(data.months.reduce((n, m) => n + m.days.length, 0));
	// A leader who may change the rota edits it here (?edit=1, the Lead group's Plan Sundays).
	const canEdit = $derived(!!data.desk);
	const editing = $derived(canEdit && viewParam(page.url, 'edit', ['1'] as const, '') === '1');
	const setEdit = (on: boolean) => setParam('edit', on ? '1' : null);

	const VIEWS = [
		{ value: 'list', label: 'List' },
		{ value: 'weeks', label: 'Many weeks' },
		{ value: 'person', label: 'By person' }
	];
	// A phone has one row over the list: the view, a date and Add. The rest is the title's "More", and
	// the view says when it is the past one.
	const phoneViews = $derived(
		past && view !== 'weeks'
			? VIEWS.map((v) => (v.value === 'weeks' ? v : { ...v, label: `${v.label}, past` }))
			: VIEWS
	);
	const phoneMenu = $derived(
		editing
			? []
			: [
					...(canEdit ? [{ label: 'Edit the rota', onselect: () => void setEdit(true) }] : []),
					...(view !== 'weeks'
						? [
								{
									label: past ? 'Show upcoming services' : 'Show past services',
									onselect: () => void setWhen(past ? 'ahead' : 'past')
								}
							]
						: []),
					...(data.mayDraft && view === 'weeks'
						? [{ label: 'Suggestions', onselect: () => suggest() }]
						: [])
				]
	);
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
	<PageHeader title="Services" {phoneMenu}>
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
			<span class="cluster" class:gone={editing}>
				{#if view !== 'weeks'}
					<ViewMenu
						label="Show"
						value={data.when}
						onpick={setWhen}
						options={[
							{ value: 'ahead', label: 'Upcoming' },
							{ value: 'past', label: 'Past' }
						]}
					/>
				{/if}
				<ViewMenu label="View" value={view} onpick={setView} options={VIEWS} />
			</span>
			{#if !editing && view === 'list'}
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
			{#if data.mayDraft && !editing && view === 'weeks'}
				<Button variant="secondary" icon="check" onclick={() => suggest()}>Suggestions</Button>
			{/if}
			{#if data.mayMake && !editing && view === 'list'}
				<Button icon="plus" onclick={add}>Add a service</Button>
			{/if}
		{/snippet}
	</PageHeader>
	{#if !editing}
		<div class="phone-row">
			<span class="pick">
				<ViewMenu label="View" short value={view} onpick={setView} options={phoneViews} />
			</span>
			{#if view === 'list'}
				<DateButton
					date=""
					today={data.today ?? ''}
					days={data.days ?? []}
					hrefFor={servicePath}
					label="Pick a date"
					short
				/>
				{#if data.mayMake}
					<Button icon="plus" onclick={add}>
						Add<span class="rest">&nbsp;a service</span>
					</Button>
				{/if}
			{/if}
		</div>
	{/if}

	{#if editing}
		{#if desk}
			<ScheduleDesk data={desk} layoutParam="layout" />
			<!-- This is the Schedule desk (the leaders' Schedule pages moved here, 2026-12-11); the
			     rest of planning is the leaders' Schedule destination. -->
			<p class="fine">
				{#if desk.desk === 'creative'}
					Shoots and Creative events are in <a href="/my/events?tab=manage">Events</a>.
				{:else}
					Suggestions for open jobs are on <a href="/my/schedule?view=weeks&suggest=1">
						Many weeks
					</a>, and events and meetings in <a href="/my/events?tab=manage">Events</a>.
				{/if}
			</p>
		{:else}
			<Skeleton variant="rows" lines={8} label="Getting the Schedule ready" />
		{/if}
	{:else if view === 'weeks'}
		{#key `${data.when}|${fromDate}`}
			<WeeksGrid
				stamp={data}
				today={data.today}
				{past}
				from={fromDate}
				profiles={data.links.profiles}
			/>
		{/key}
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
				<RotaDayList months={data.months} people={data.people} {past} {who} />
			</div>
		{/if}
		{#if view === 'list' || services === 0}
			<!-- the list and the empty states above stand for every width -->
		{:else}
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
		{/if}
	{/if}
</div>

{#snippet suggestBody()}
	<SuggestPanel weeks={suggestFrom} />
{/snippet}

{#snippet addBody()}
	<AddService {days} ondone={() => servicePanel.close()} />
{/snippet}

<style>
	.gone,
	.phone-row {
		display: none;
	}
	@media (max-width: 639.98px) {
		.phone-row {
			display: flex;
			align-items: center;
			gap: var(--s-2);
			min-width: 0;
		}
		.pick {
			flex: 1 1 0;
			min-width: 0;
		}
	}
	/* The narrowest phones say "Add" on the button; its name stays whole. */
	@media (max-width: 479.98px) {
		.rest {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
	}
	@media (min-width: 1024px) {
		.folded {
			display: none;
		}
	}
</style>
