<script lang="ts">
	// The service page (DESIGN.md "Service page"). From 1024px: a column at the left with Teams,
	// Times, Shoots, Files and Notes, each folding and with its own Add; Order and Teams share the
	// middle; and one panel slides in at the right for whatever was clicked. Below 1024px one menu
	// changes the view, with that view's Add beside it. `?tab=` is read here, never in the load: at a
	// computer it picks the middle, or opens its section in the column. A view whose part the viewer
	// does not have is not drawn, and a person who types its address lands on the first view.
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { tick, untrack, type Snippet } from 'svelte';
	import { can } from '#lib/capabilities.js';
	import { editLinkFor } from '#lib/content-registry.js';
	import {
		MIDDLE_TABS,
		SERVICE_TAB_IDS,
		dayShort,
		printPath,
		servicePath,
		tabsFor,
		type ServiceTab
	} from '#lib/service-page.js';
	import { COLUMN_IDS, columnLines, type ColumnId } from '#lib/service-column.js';
	import { usePageKeys } from '#lib/page-keys.svelte.js';
	import { PART_LIMIT_MS } from '#lib/time-limit.js';
	import { viewParam } from '#lib/view-param.js';
	import { withCallTimes } from '#lib/your-day.js';
	import type { YourPart } from '#lib/your-part.js';
	import { Button, Segmented, Streamed, Tabs, ViewMenu } from '#lib/components/ui/index.js';
	import ServiceHeader from '#lib/components/service/ServiceHeader.svelte';
	import DeletedServices from '#lib/components/service/DeletedServices.svelte';
	import EmptyDate from '#lib/components/service/EmptyDate.svelte';
	import ChoirCard from '#lib/components/service/ChoirCard.svelte';
	import PeopleTab from '#lib/components/service/PeopleTab.svelte';
	import TeamsList from '#lib/components/service/TeamsList.svelte';
	import TimesTab from '#lib/components/service/TimesTab.svelte';
	import FilesTab from '#lib/components/service/FilesTab.svelte';
	import NotesTab from '#lib/components/service/NotesTab.svelte';
	import OrderTab from '#lib/components/service/OrderTab.svelte';
	import Section from '#lib/components/service/Section.svelte';
	import ServiceLayout from '#lib/components/service/ServiceLayout.svelte';
	import ShootsTab from '#lib/components/service/ShootsTab.svelte';
	import LatePart from '#lib/components/service/LatePart.svelte';
	import { dayPanels, partPanel } from '#lib/components/service/late-parts.js';
	import { chosenOpen, keepOpen } from '#lib/components/service/column-folds.svelte.js';
	import { servicePanel } from '#lib/components/service/service-panel.svelte.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	// A value, so a save (which loads the page again) does not count as another date.
	const date = $derived(data.date);

	const tabList = $derived(data.empty ? [] : tabsFor(data));
	const asked = $derived(viewParam<ServiceTab>(page.url, 'tab', SERVICE_TAB_IDS, 'order'));
	/** What the page opens on: the order, or the teams on a day with no service of its own. */
	const home = $derived<ServiceTab>(data.order ? 'order' : 'people');
	const tab = $derived(tabList.some((t) => t.id === asked) ? asked : home);
	const middle = $derived(MIDDLE_TABS.includes(tab) ? tab : home);
	const middleTabs = $derived(tabList.filter((t) => MIDDLE_TABS.includes(t.id)));

	// The column: what each section says and how it starts (`columnLines`), the person's own folds over
	// that, and over both whatever an address or an Add opened on this visit.
	const lines = $derived(columnLines(data));
	const viewOf: Record<ColumnId, ServiceTab | null> = {
		teams: null,
		times: 'times',
		band: 'times',
		there: 'times',
		shoots: 'shoots',
		files: 'files',
		prep: 'files',
		notes: 'notes'
	};
	let visit = $state<Partial<Record<ColumnId, boolean>>>({});
	/** How each section started on a date, held so saving the last thing never folds it under them. */
	const started: Record<string, boolean> = {};
	const isFolded = (id: ColumnId) =>
		!(visit[id] ?? chosenOpen(id) ?? !(started[`${date} ${id}`] ??= lines[id]?.fold ?? false));
	function fold(id: ColumnId) {
		const open = isFolded(id);
		delete visit[id];
		keepOpen(id, open);
	}
	const openView = (view: ServiceTab) => {
		for (const id of COLUMN_IDS) if (viewOf[id] === view) visit[id] = true;
	};
	// An address that names a section of the column opens it and brings it into view.
	$effect(() => {
		const id = tab;
		void date;
		if (MIDDLE_TABS.includes(id) || !matchMedia('(min-width: 1024px)').matches) return;
		untrack(() => openView(id));
		tick().then(() => document.getElementById(`sec-${id}`)?.scrollIntoView({ block: 'nearest' }));
	});

	// Another date is another service: what the panel was about is gone.
	$effect(() => {
		void date;
		return () => servicePanel.close();
	});

	let peopleTab = $state<PeopleTab>();
	let timesTab = $state<TimesTab>();
	let notesTab = $state<NotesTab>();
	let shootsTab = $state<ShootsTab>();
	let canAddJob = $state(false);
	let canFill = $state(false);
	let orderTab = $state<OrderTab>();
	/** The service the order is open on, for "Print the order". */
	let orderShown = $state('');
	type What = 'order' | 'people' | 'times';
	let what = $state<What>('order');
	const histories = $derived<{ value: What; label: string }[]>([
		...(data.order?.history ? [{ value: 'order' as const, label: 'Order' }] : []),
		...(data.history
			? [
					{ value: 'people' as const, label: 'People' },
					{ value: 'times' as const, label: 'Times' }
				]
			: [])
	]);
	/** The order's history is drawn by the order itself, so it opens there; the rest anywhere. */
	const dayHistory = () =>
		servicePanel.show({ title: 'History', subtitle: dayShort(data.date), body: dayHistoryBody });
	function history() {
		const onOrder = middle === 'order' && MIDDLE_TABS.includes(tab);
		if (data.order?.history && (onOrder || !data.history)) return orderHistory();
		what = 'people';
		dayHistory();
	}
	async function orderHistory() {
		what = 'order';
		if (middle !== 'order' || !MIDDLE_TABS.includes(tab)) {
			await goto(servicePath(data.date, 'order'), { reset: false, replaceState: true });
			await tick();
		}
		await orderTab?.openHistory();
	}

	// Your part with each "Arrive by" set to a leader's own time for the day, so the top of the page,
	// the panel and the Times section never disagree. The last one read stays while a save reloads.
	const yours = $derived(data.yours.then((y) => y && withCallTimes(y, data.times?.callTimes)));
	let part = $state.raw<YourPart | null>(null);
	/** It did not come, or not in time: the top of the page says so where the buttons would be. */
	let lost = $state(false);
	$effect(() => {
		let gone = false;
		const t = setTimeout(() => (lost = true), PART_LIMIT_MS);
		void yours.then((y) => {
			if (gone) return;
			clearTimeout(t);
			lost = !y;
			if (y) part = y;
		});
		return () => {
			gone = true;
			clearTimeout(t);
		};
	});
	const partNow = $derived(part?.date === date ? part : null);
	let cant = $state<string | null>(null);
	const openPart = (key?: string) => {
		cant = key ?? null;
		const title = key ? "I can't make it" : 'Your part';
		servicePanel.show({ title, subtitle: dayShort(data.date), body: partBody });
	};
	const addFile = () =>
		servicePanel.show({ title: 'Add a file', subtitle: dayShort(data.date), body: fileBody });
	// Once the page is idle, and only for the people who can open them.
	$effect(() => {
		if (data.header.you.length) partPanel.soon();
		if (histories.length || data.files?.canAddFile) dayPanels.soon();
	});

	const done = () => servicePanel.close();
	/** A panel whose code did not come: an old tab after a new version needs the page itself again. */
	const words = 'This did not load.';
	const reload = () => location.reload();
	const made = (title: string, body: typeof changeBody) => ({
		title,
		get subtitle() {
			return dayShort(data.date);
		},
		body
	});
	const changePanel = made('Change this service', changeBody);
	const copyPanel = made('Copy to another date', copyBody);
	const templatePanel = made('Save as a template', templateBody);
	const titlePanel = made('Edit the title', titleBody);
	const clearPanel = made('Clear this service', clearBody);
	const deletePanel = made('Delete this service', deleteBody);

	type Add = { label: string; onselect: () => void };
	/** What each view's Add does; a view with nothing for this person to add has none. */
	const adds = $derived.by(() => {
		const a: Partial<Record<ServiceTab, Add>> = {};
		if (canAddJob) a.people = { label: 'Add a job', onselect: () => peopleTab?.addJob() };
		if (data.times?.callTimes.some((r) => r.edit && !r.words))
			a.times = { label: 'Add a time', onselect: () => timesTab?.add() };
		if (data.shoots?.canAdd) a.shoots = { label: 'Add a shoot', onselect: () => shootsTab?.add() };
		if (data.files?.canAddFile) a.files = { label: 'Add a file', onselect: addFile };
		if (data.files?.notes.some((n) => n.edit && !n.note))
			a.notes = { label: 'Add a note', onselect: () => notesTab?.add() };
		return a;
	});
	/** From the Actions menu: time and note forms open in their own place, so show that first. */
	async function addFrom(id: ServiceTab) {
		if (id === 'times' || id === 'notes') {
			await goto(servicePath(data.date, id), { reset: false, replaceState: true });
			visit[id === 'times' ? 'there' : 'notes'] = true;
			await tick();
		}
		adds[id]?.onselect();
	}
	// How this kind of service usually goes: the editor for the service on screen (`order.edit`).
	const editUsual = $derived(editLinkFor('order', page.data.myRoles ?? []));
	const usualOf = $derived(
		(data.order?.views.find((v) => v.key === orderShown) ?? data.order?.views[0])?.service ?? ''
	);
	const actions = $derived([
		...(data.header.you.length ? [{ label: 'Your part', onselect: () => openPart() }] : []),
		...SERVICE_TAB_IDS.flatMap((id) =>
			adds[id] ? [{ label: adds[id].label, onselect: () => addFrom(id) }] : []
		),
		...(data.mayMake && !data.empty
			? [
					...(data.date >= data.today
						? [
								{ label: 'Change this service', onselect: () => servicePanel.show(changePanel) },
								{ label: 'Edit the title', onselect: () => servicePanel.show(titlePanel) }
							]
						: []),
					{ label: 'Copy to another date', onselect: () => servicePanel.show(copyPanel) },
					{ label: 'Save as a template', onselect: () => servicePanel.show(templatePanel) },
					...(data.date >= data.today
						? [
								{ label: 'Clear this service', onselect: () => servicePanel.show(clearPanel) },
								{ label: 'Delete this service', onselect: () => servicePanel.show(deletePanel) }
							]
						: [])
				]
			: []),
		...(data.order?.views.some((v) => v.order)
			? [{ label: 'Print the order', href: printPath(data.date, orderShown) }]
			: []),
		...(editUsual && /^(Traditional|Contemporary)$/.test(usualOf)
			? [{ label: 'Edit the usual order', href: `${editUsual}/${usualOf.toLowerCase()}` }]
			: []),
		...(histories.length ? [{ label: 'History', onselect: history }] : [])
	]);

	// The page's single keys: the same buttons, so a key is there only when its button is.
	const ADD_KEYS = { people: 'n', times: 't', files: 'f', notes: 'o' } as const;
	usePageKeys(() => [
		...(canFill
			? [{ key: 'p', label: 'Add people to the next open place', run: () => peopleTab?.fillNext() }]
			: []),
		...(Object.keys(ADD_KEYS) as (keyof typeof ADD_KEYS)[]).flatMap((id) =>
			adds[id] ? [{ key: ADD_KEYS[id], label: adds[id].label, run: () => void addFrom(id) }] : []
		),
		...(data.live ? [{ key: 'l', label: data.live.words, run: () => goto(data.live!.href) }] : [])
	]);

	async function toTeam(ids: string[]) {
		if (tab !== 'people') {
			await goto(servicePath(data.date, 'people'), { reset: false, replaceState: true });
			await tick();
		}
		const el = ids.map((id) => document.getElementById(id)).find(Boolean);
		const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		el?.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
	}
</script>

<svelte:head>
	<title>{data.header.title}</title>
</svelte:head>

{#snippet partBody()}
	<LatePart late={partPanel}>
		{#snippet children(m)}
			{#key cant}<m.default {yours} {cant} />{/key}
		{/snippet}
	</LatePart>
{/snippet}
<!-- The leaders' own panels are seldom opened, so their code comes when they are. -->
{#snippet changeBody()}
	<Streamed
		value={import('#lib/components/service/ChangeService.svelte')}
		{words}
		retry={reload}
		lines={6}
	>
		{#snippet children(m)}<m.default {date} ondone={done} />{/snippet}
	</Streamed>
{/snippet}
{#snippet copyBody()}
	{@render make('copy', data.header.days)}
{/snippet}
{#snippet templateBody()}
	{@render make('template', [])}
{/snippet}
{#snippet make(mode: 'copy' | 'template', days: string[])}
	<Streamed
		value={import('#lib/components/service/AddService.svelte')}
		{words}
		retry={reload}
		lines={6}
	>
		{#snippet children(m)}<m.default {mode} {date} {days} ondone={done} />{/snippet}
	</Streamed>
{/snippet}
{#snippet acts(mode: 'title' | 'clear' | 'delete')}
	<Streamed
		value={import('#lib/components/service/ServiceActs.svelte')}
		{words}
		retry={reload}
		lines={6}
	>
		{#snippet children(m)}<m.default {mode} {date} ondone={done} />{/snippet}
	</Streamed>
{/snippet}
{#snippet titleBody()}
	{@render acts('title')}
{/snippet}
{#snippet clearBody()}
	{@render acts('clear')}
{/snippet}
{#snippet deleteBody()}
	{@render acts('delete')}
{/snippet}
{#snippet historyFrame(order?: Snippet)}
	{#if histories.length > 1}
		<Segmented
			name="history"
			legend="History of"
			value={what}
			options={histories}
			onchange={(v) => {
				what = v as What;
				if (v === 'order' && !order) orderHistory();
			}}
		/>
	{/if}
	{#if what !== 'order'}
		{@const of = what}
		<LatePart late={dayPanels}>
			{#snippet children(m)}
				{#key of}<m.DayHistory {date} what={of} canUndo={!!data.mayMake} />{/key}
			{/snippet}
		</LatePart>
	{:else if order}
		{@render order()}
	{/if}
{/snippet}
{#snippet dayHistoryBody()}
	{@render historyFrame()}
{/snippet}
{#snippet fileBody()}
	<LatePart late={dayPanels}>
		{#snippet children(m)}
			<m.AddFile
				date={data.date}
				services={data.files?.fileServices ?? []}
				ondone={() => servicePanel.close()}
			/>
		{/snippet}
	</LatePart>
{/snippet}

<div class="page-wrap">
	<ServiceHeader
		header={data.header}
		today={data.today}
		back={data.back}
		{tab}
		live={data.live}
		part={partNow}
		{lost}
		{actions}
		onpart={openPart}
	/>

	<ServiceLayout
		view={data.empty || MIDDLE_TABS.includes(tab) ? 'middle' : 'left'}
		pick={tabList.length > 1 ? pick : undefined}
		left={data.empty ? undefined : left}
		tabs={!data.empty && middleTabs.length > 1 ? switcher : undefined}
		middle={data.empty ? bare : middleViews}
	/>
</div>

{#snippet pick()}
	<ViewMenu
		label="View"
		value={tab}
		options={tabList.map((t) => ({ value: t.id, label: t.label }))}
		onpick={(v) => goto(servicePath(data.date, v), { reset: false, replaceState: true })}
	/>
	{#if adds[tab]}
		<Button variant="secondary" icon="plus" onclick={adds[tab].onselect}>
			{adds[tab].label}
		</Button>
	{/if}
{/snippet}

{#snippet bare()}
	<EmptyDate next={data.header.next} />
	{#if data.mayMake && data.date >= data.today}{#key data}<DeletedServices {date} />{/key}{/if}
	{#if data.shoots?.canAdd}
		<!-- Drawn for its form: the Actions menu's "Add a shoot" works on any day to come. -->
		<ShootsTab bind:this={shootsTab} shoots={data.shoots} date={data.date} />
	{/if}
{/snippet}

{#snippet section(id: ColumnId, title: string, body: Snippet, add?: Add)}
	{#if lines[id]}
		<Section
			{id}
			{title}
			line={lines[id]}
			shown={tab === viewOf[id]}
			folded={isFolded(id)}
			ontoggle={() => fold(id)}
			add={add && { label: add.label, onselect: () => (visit[id] = true) && add.onselect() }}
		>
			{@render body()}
		</Section>
	{/if}
{/snippet}

{#snippet teamsBody()}
	{#if data.people}<TeamsList services={data.people.services} ongo={toTeam} />{/if}
{/snippet}
{#snippet timesBody()}
	{#if data.times}<TimesTab only="services" times={data.times} />{/if}
{/snippet}
{#snippet bandBody()}
	{#if data.times}<TimesTab only="band" times={data.times} />{/if}
{/snippet}
{#snippet thereBody()}
	{#if data.times}<TimesTab bind:this={timesTab} only="there" times={data.times} />{/if}
{/snippet}
{#snippet shootsBody()}
	{#if data.shoots}
		<ShootsTab bind:this={shootsTab} shoots={data.shoots} date={data.date} />
	{/if}
{/snippet}
{#snippet filesBody()}
	{#if data.files}<FilesTab only="files" files={data.files} date={data.date} />{/if}
{/snippet}
{#snippet prepBody()}
	{#if data.files}<FilesTab only="prep" files={data.files} date={data.date} />{/if}
{/snippet}
{#snippet notesBody()}
	{#if data.files}<NotesTab bind:this={notesTab} notes={data.files.notes} />{/if}
{/snippet}

{#snippet left()}
	{@render section('teams', 'Teams', teamsBody, adds.people)}
	{@render section('times', 'Times', timesBody)}
	{@render section('band', 'Band', bandBody)}
	{@render section('there', 'Be there by', thereBody, adds.times)}
	{@render section('shoots', 'Shoots', shootsBody, adds.shoots)}
	{@render section('files', 'Files', filesBody, adds.files)}
	{@render section('prep', 'Sunday prep', prepBody)}
	{@render section('notes', 'Notes', notesBody, adds.notes)}
{/snippet}

{#snippet switcher()}
	<Tabs
		label="This service day"
		stay
		items={middleTabs.map((t) => ({
			href: servicePath(data.date, t.id),
			label: t.label
		}))}
		current={servicePath(data.date, middle)}
	/>
{/snippet}

{#snippet middleViews()}
	{#if data.people}
		<!-- Kept while the order shows, so "Add a job" and the panel work from both. -->
		<div hidden={middle !== 'people'}>
			<PeopleTab
				bind:this={peopleTab}
				bind:canAdd={canAddJob}
				bind:canFill
				people={data.people}
				lead={data.lead}
				date={data.date}
				past={data.date < data.today}
				offers={partNow?.open}
				onpart={() => openPart()}
				profiles={can(page.data.myRoles, 'rota.read')}
			/>
			{#if data.choir}
				<Streamed
					value={data.choir}
					failed={(c) => c === 'lost'}
					words="The choir's answers did not load."
				>
					{#snippet outline()}{/snippet}
					{#snippet children(choir)}
						{#if choir && choir !== 'lost'}<ChoirCard {choir} />{/if}
					{/snippet}
				</Streamed>
			{/if}
		</div>
	{/if}
	{#if middle === 'order' && data.order}
		<OrderTab
			bind:this={orderTab}
			bind:shown={orderShown}
			{historyFrame}
			part={data.order}
			lead={data.orderLead}
			date={data.date}
			today={data.today}
			mine={data.header.you.map((c) => c.service)}
		/>
	{/if}
{/snippet}
