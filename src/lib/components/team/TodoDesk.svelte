<script lang="ts">
	// To-dos: the small jobs that fall between Sundays (DESIGN.md "Team to-dos"). The views (Mine,
	// Open, Everyone, Month, Done; leaders also Routines) are link chips whose address is `?tab=`:
	// from 1024px they sit in the table's toolbar over one `DataTable` (the to-do, who has it, the
	// day in calm words, its kind and where it came from, its state, and the row's actions), below
	// 1024px the same facts are `ListRow`s with a 44px tick. A passed date is "Was due Mon 1 Dec":
	// never "overdue", never red. Take is the one guarded claim on the server. Open a row for the
	// note, giving it back and (leaders) editing, handing it on or taking it off the list; the
	// row's More menu does the same. Add and edit stay in a Sheet. Nothing here emails anyone.
	import { applyAction, deserialize, enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import {
		Badge,
		Button,
		Chip,
		ChipRow,
		DataTable,
		EmptyState,
		Field,
		IconButton,
		ListRow,
		Menu,
		PageHeader,
		SectionHeader,
		Sheet,
		StatusChip,
		TickButton,
		Toolbar,
		type Column
	} from '#lib/components/ui/index.js';
	import type { MenuItem } from '#lib/components/ui/action.js';
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { viewParam } from '#lib/view-param.js';
	import { fitFrame } from '#lib/fit-frame.js';
	import {
		KIND_WORDS,
		TODO_KINDS,
		byDay,
		dueWords,
		shortDate,
		routineWords,
		weekdayName,
		type TodoKind
	} from '#lib/todos.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import { toast } from '#lib/toast.svelte.js';
	import { busyEnhance, type BusyEnhanceOptions } from '#lib/forms/enhance.js';
	import { Overlay } from '#lib/forms/overlay.svelte.js';

	type Data = import('../../../routes/(team)/my/todos/$types.js').PageData;
	type Form = import('../../../routes/(team)/my/todos/$types.js').ActionData;
	let { data, form }: { data: Data; form: Form } = $props();

	// The view is the URL's ?tab=, read here and not by the load, so a tab click re-slices what
	// the page already holds and never waits for the server (src/lib/view-param.ts).
	const TABS = ['mine', 'open', 'everyone', 'month', 'done'] as const;
	const tab = $derived(
		viewParam(page.url, 'tab', data.canManage ? [...TABS, 'routines' as const] : TABS, 'mine')
	);

	type Row = (typeof data.mine)[number];
	type RoutineRow = (typeof data.routines)[number];
	// Ticking and taking show at once (DESIGN.md "Saves that show at once"; D1 only, nothing
	// emailed): the row wears the change until the reloaded lists arrive, or goes back with an
	// error toast if the hub refuses. The row stays where it is until then.
	const patches = new Overlay<Partial<Row>>();
	const patched = (rows: Row[]) =>
		rows.map((t) => (patches.has(t.id) ? { ...t, ...patches.pending[t.id] } : t));
	const shown = $derived(tab === 'routines' ? [] : patched(data[tab] as Row[]));
	const days = $derived(byDay(patched(data.month)));
	const everything = $derived(patched([...data.everyone, ...data.done]));
	/** busyEnhance options for a tick or a take: the patch at once, the thanks as a toast. */
	const now = (id: string, patch: Partial<Row>, thanks: string, close?: () => void) =>
		patches.enhance(id, patch, {
			reset: false,
			// A tick may wait on the phone for signal (forms/outbox.ts); taking one never does.
			offline: patch === TICKED,
			toast: true,
			success: thanks,
			optimistic: () => close?.()
		} satisfies BusyEnhanceOptions);
	const TICKED: Partial<Row> = { status: 'done' };
	const TAKEN: Partial<Row> = { mine: true, who: 'You' };

	const views = $derived([
		{ tab: 'mine', href: '/my/todos', label: 'Mine', count: data.mine.length },
		{ tab: 'open', href: '/my/todos?tab=open', label: 'Open', count: data.open.length },
		{
			tab: 'everyone',
			href: '/my/todos?tab=everyone',
			label: 'Everyone',
			count: data.everyone.length
		},
		{ tab: 'month', href: '/my/todos?tab=month', label: 'Month', count: undefined },
		{ tab: 'done', href: '/my/todos?tab=done', label: 'Done', count: undefined },
		...(data.canManage
			? [{ tab: 'routines', href: '/my/todos?tab=routines', label: 'Routines', count: undefined }]
			: [])
	]);

	const kindOptions = TODO_KINDS.map((k) => ({ value: k, label: KIND_WORDS[k] }));
	const whoOptions = $derived([
		{ value: 'me', label: 'Me' },
		{ value: 'open', label: 'Anyone can take it' },
		...(data.canManage ? data.picks : [])
	]);

	// Table filters (from 1024px).
	let q = $state('');
	const tableRows = $derived.by(() => {
		const base = tab === 'month' ? patched(data.month) : [...shown];
		if (tab === 'month') base.sort((a, b) => (a.due ?? '').localeCompare(b.due ?? ''));
		const w = q.trim().toLowerCase();
		return base.filter((t) => !w || t.title.toLowerCase().includes(w));
	});

	// The add sheet and the detail sheet.
	let adding = $state(false);
	let title = $state('');
	let note = $state('');
	let due = $state('');
	let kind = $state<TodoKind>('other');
	let who = $state('me');
	let busy = $state(false);

	let selectedId = $state<string | null>(null);
	let detail = $state(false);
	const selected = $derived(everything.find((t) => t.id === selectedId) ?? null);
	let eTitle = $state('');
	let eNote = $state('');
	let eDue = $state('');
	let eKind = $state<TodoKind>('other');
	let eWho = $state('open');

	function show(t: Row) {
		selectedId = t.id;
		eTitle = t.title;
		eNote = t.note;
		eDue = t.due ?? '';
		eKind = t.kind;
		eWho = t.mine ? 'me' : t.who ? (data.keyOf[t.id] ?? 'open') : 'open';
		detail = true;
	}
	function openAdd() {
		title = '';
		note = '';
		due = '';
		kind = 'other';
		who = 'me';
		adding = true;
	}
	// A chat message's "Make a to-do" opens the Add sheet with its words (server/chat-prefill.ts);
	// the save is the same action and checks as a typed one.
	let prefilled = false;
	$effect(() => {
		const words = data.prefill;
		if (prefilled || !words) return;
		prefilled = true;
		untrack(() => {
			openAdd();
			title = words;
		});
	});

	// Routines add sheet.
	let routineOpen = $state(false);
	let rTitle = $state('');
	let rNote = $state('');
	let rKind = $state<TodoKind>('other');
	let rEvery = $state('week');
	let rDay = $state('0');
	let rWho = $state('open');
	const dayOptions = $derived(
		rEvery === 'week'
			? [0, 1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: weekdayName(n) }))
			: Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: `Day ${i + 1}` }))
	);

	type Done = {
		result: { type: string; data?: Record<string, unknown> };
		update: (o?: { reset?: boolean }) => Promise<void>;
	};
	const run =
		(thanks = '', close?: () => void) =>
		() => {
			busy = true;
			return async ({ result, update }: Done) => {
				await update({ reset: false });
				busy = false;
				if (result.type === 'success') {
					close?.();
					if (thanks) toast.show({ message: thanks, tone: 'ok' });
				} else if (result.type === 'failure')
					toast.show({ message: String(result.data?.message ?? 'That did not work.') });
			};
		};

	/** A row menu choice that posts one of the page's own actions, the way a form would. */
	async function act(action: string, id: string, thanks: string) {
		busy = true;
		const res = await fetch(`?/${action}&id=${id}`, {
			method: 'POST',
			body: new FormData(),
			headers: { 'x-sveltekit-action': 'true' }
		});
		const result = deserialize(await res.text());
		busy = false;
		if (result.type === 'success') {
			await invalidateAll();
			toast.show({ message: thanks, tone: 'ok' });
		} else if (result.type === 'failure')
			toast.show({ message: String(result.data?.message ?? 'That did not work.') });
		else await applyAction(result);
	}

	const problem = $derived(
		form && 'message' in form && !('id' in form && form.id) ? form.message : null
	);
	const detailProblem = $derived(
		form && 'message' in form && 'id' in form && form.id === selectedId ? form.message : null
	);

	const canTick = (t: Row) =>
		data.onRota && t.status === 'open' && (t.mine || (data.canManage && !!t.who));
	const canTake = (t: Row) => data.onRota && t.status === 'open' && !t.who;
	const whoWords = (t: Row) => (t.who ? (t.mine ? 'You' : t.who) : 'Nobody yet');
	const dueLine = (t: Row) => (t.status === 'done' ? 'Done' : dueWords(t.due, data.today));

	/** The row's More menu: the sheet for details and edits, the rest post like a form. */
	function menuItems(t: Row): MenuItem[] {
		const items: MenuItem[] = [{ label: 'Details', onselect: () => show(t) }];
		if (data.canManage && t.status === 'open')
			items.push({ label: 'Edit or hand to someone', onselect: () => show(t) });
		if (data.onRota && t.mine && t.status === 'open')
			items.push({
				label: "I can't do this one",
				onselect: () => act('release', t.id, 'Back on the open list.')
			});
		if (data.onRota && t.status === 'done' && (t.mine || data.canManage))
			items.push({ label: 'Open it again', onselect: () => act('reopen', t.id, 'Open again.') });
		if (data.canManage && t.status === 'open')
			items.push({
				label: 'Take it off the list',
				danger: true,
				onselect: () => act('archive', t.id, 'Taken off the list.')
			});
		return items;
	}

	/** The row's context menu, the same on the table and on a phone row: what the row offers. */
	const rowGroups = (t: Row) => [
		canTick(t) && [
			{
				label: 'Mark done',
				icon: 'check' as const,
				onselect: () => act('done', t.id, 'Ticked off. Thank you.')
			}
		],
		[
			canTake(t) && {
				label: 'Take it',
				icon: 'check' as const,
				onselect: () => act('take', t.id, 'It is yours.')
			}
		],
		menuItems(t)
	];
	// On Mine, the open ones sit beside your own list, so "take one that is open" is one press
	// away instead of a view away.
	const toTake = $derived(tab === 'mine' && data.onRota ? patched(data.open.slice(0, 6)) : []);
	const status = $derived(
		[
			data.mine.length ? `${data.mine.length} yours` : '',
			data.open.length ? `${data.open.length} open` : ''
		]
			.filter(Boolean)
			.join(', ') || undefined
	);

	const allColumns: Column<Row>[] = [
		{ key: 'tick', label: 'Done', type: 'custom', role: 'hide', minWidth: '4rem' },
		{ key: 'title', label: 'To-do', role: 'primary', sortable: true, minWidth: '12rem' },
		{ key: 'who', label: 'Who has it', value: whoWords, role: 'secondary', sortable: true },
		{ key: 'due', label: 'Day', value: dueLine, role: 'secondary', minWidth: '11rem' },
		{ key: 'kind', label: 'Kind and source', type: 'custom', role: 'status', minWidth: '11rem' },
		{ key: 'actions', label: 'Actions', type: 'actions', role: 'hide', minWidth: '9rem' }
	];

	// On Mine every row is yours, so "Who has it" would say "You" all the way down.
	const columns = $derived(tab === 'mine' ? allColumns.filter((c) => c.key !== 'who') : allColumns);

	const routineColumns: Column<RoutineRow>[] = [
		{ key: 'title', label: 'Routine', role: 'primary', minWidth: '14rem' },
		{ key: 'when', label: 'How often', value: (r) => routineWords(r), role: 'secondary' },
		{ key: 'who', label: 'Who has it', value: (r) => r.who ?? 'Nobody yet', role: 'secondary' },
		{ key: 'kind', label: 'Kind', type: 'custom', role: 'status' },
		{ key: 'actions', label: 'Actions', type: 'actions', role: 'hide' }
	];
</script>

<svelte:head><title>To-dos · Crestview Media &amp; Worship</title></svelte:head>

{#snippet viewChips()}
	<ChipRow label="To-do views" kind="views">
		{#each views as v (v.tab)}
			<Chip label={v.label} count={v.count} selected={tab === v.tab} href={v.href} replace />
		{/each}
	</ChipRow>
{/snippet}

<div class="page-wrap page-col">
	<PageHeader
		title="To-dos"
		{status}
		lede="The small jobs between Sundays. Take one that is open, tick yours when it is done."
		primary={data.onRota
			? tab === 'routines'
				? { label: 'New routine', icon: 'plus', onclick: () => (routineOpen = true) }
				: { label: 'Add a to-do', icon: 'plus', onclick: openAdd }
			: undefined}
	/>

	<!-- From 1024px: one table, the view chips in its toolbar. -->
	<div class="wide" class:col-rail={toTake.length > 0}>
		<div>
			{#if tab === 'routines'}
				<DataTable
					columns={routineColumns}
					rows={data.routines}
					rowKey={(r) => r.id}
					caption="Routines"
				>
					{#snippet toolbar()}
						<Toolbar label="To-do views">
							{#snippet start()}{@render viewChips()}{/snippet}
						</Toolbar>
					{/snippet}
					{#snippet cell(r)}
						<span class="chips">
							<Badge>{KIND_WORDS[r.kind]}</Badge>
							{#if r.paused}<StatusChip label="Paused" />{/if}
						</span>
					{/snippet}
					{#snippet actions(r)}
						{@render routineActions(r)}
					{/snippet}
					{#snippet empty()}
						<div class="fill" use:fitFrame>
							{@render routinesEmpty()}
						</div>
					{/snippet}
				</DataTable>
				<p class="foot">
					A routine puts its to-do on the list a few days ahead. Removing a routine keeps the to-dos
					it already made.
				</p>
			{:else}
				<DataTable
					{columns}
					rows={tableRows}
					rowKey={(t) => t.id}
					caption={tab === 'month' ? 'To-dos with a day' : 'To-dos'}
					onrowclick={show}
					rowmenu={rowGroups}
				>
					{#snippet toolbar()}
						<Toolbar label="Filter the to-dos">
							{#snippet start()}{@render viewChips()}{/snippet}
							{#snippet search()}
								<Field
									type="search"
									id="td-find"
									label="Find a to-do"
									hideLabel
									icon="search"
									placeholder="Find a to-do"
									autocomplete="off"
									bind:value={q}
								/>
							{/snippet}
						</Toolbar>
					{/snippet}
					{#snippet cell(t, col)}
						{#if col.key === 'tick'}
							{@render tick(t)}
						{:else if col.key === 'kind'}
							<span class="chips">
								<Badge>{KIND_WORDS[t.kind]}</Badge>
								{#if t.routine}<StatusChip label="Routine" />{/if}
							</span>
						{/if}
					{/snippet}
					{#snippet actions(t)}
						<span class="acts">
							{#if canTake(t)}
								<form
									method="POST"
									action="?/take&id={t.id}"
									use:busyEnhance={now(t.id, TAKEN, 'It is yours.')}
								>
									<Button type="submit" size="sm" aria-label="Take it: {t.title}" disabled={busy}>
										Take it
									</Button>
								</form>
							{/if}
							<Menu icon="more" label="More for {t.title}" items={menuItems(t)} />
						</span>
					{/snippet}
					{#snippet empty()}
						<div class="fill" use:fitFrame>
							{@render rowsEmpty()}
						</div>
					{/snippet}
				</DataTable>
			{/if}
		</div>
		{#if toTake.length}
			<div class="rail">{@render takeList()}</div>
		{/if}
	</div>

	<!-- Below 1024px: the chips over a list of rows, each with a 44px tick. -->
	<div class="narrow stack">
		{@render viewChips()}
		{#if tab === 'routines'}
			{#if data.routines.length}
				<ul class="ui-list" aria-label="Routines">
					{#each data.routines as r (r.id)}
						<ListRow title={r.title} facts={[routineWords(r), r.who ?? 'Anyone can take it']}>
							{#snippet status()}
								<Badge>{KIND_WORDS[r.kind]}</Badge>
								{#if r.paused}<StatusChip label="Paused" />{/if}
							{/snippet}
							{#snippet trailing()}
								{@render routineActions(r)}
							{/snippet}
						</ListRow>
					{/each}
				</ul>
				<p>
					A routine puts its to-do on the list a few days ahead. Removing a routine keeps the to-dos
					it already made.
				</p>
			{:else}
				{@render routinesEmpty()}
			{/if}
		{:else if tab === 'month' && days.length}
			<div class="months stack">
				{#each days as d (d.day)}
					<section aria-label={shortDate(d.day)}>
						<SectionHeader
							level={3}
							title={d.day === data.today
								? 'Today'
								: dueWords(d.day, data.today) === 'Due tomorrow'
									? 'Tomorrow'
									: shortDate(d.day)}
						/>
						<ul class="ui-list" aria-label="To-dos for {shortDate(d.day)}">
							{#each d.todos as t (t.id)}
								{@render todoRow(t)}
							{/each}
						</ul>
					</section>
				{/each}
			</div>
		{:else if shown.length}
			<ul class="ui-list" aria-label="To-dos">
				{#each shown as t (t.id)}
					{@render todoRow(t)}
				{/each}
			</ul>
		{:else}
			{@render rowsEmpty()}
		{/if}
		{#if toTake.length}{@render takeList()}{/if}
	</div>
</div>

{#snippet takeList()}
	<section class="take" aria-labelledby="take-h">
		<SectionHeader
			level={2}
			id="take-h"
			title="Open to take"
			count={data.open.length}
			link={data.open.length > toTake.length
				? { href: '/my/todos?tab=open', label: 'See all' }
				: undefined}
		/>
		<ul class="ui-list" aria-labelledby="take-h">
			{#each toTake as t (t.id)}
				<ListRow
					title={t.title}
					facts={[dueLine(t), KIND_WORDS[t.kind]]}
					menu={() => ({ label: t.title, groups: rowGroups(t) })}
				>
					{#snippet trailing()}
						<form
							method="POST"
							action="?/take&id={t.id}"
							use:busyEnhance={now(t.id, TAKEN, 'It is yours.')}
						>
							<Button
								type="submit"
								size="sm"
								variant="secondary"
								aria-label="Take it: {t.title}"
								disabled={busy}
							>
								Take it
							</Button>
						</form>
					{/snippet}
				</ListRow>
			{/each}
		</ul>
	</section>
{/snippet}

{#snippet tick(t: Row)}
	{#if canTick(t) || patches.has(t.id)}
		<form
			method="POST"
			action="?/done&id={t.id}"
			use:busyEnhance={now(t.id, TICKED, 'Ticked off. Thank you.')}
		>
			<TickButton
				label="Mark {t.title} done"
				state={t.status === 'done' ? 'on' : 'off'}
				disabled={busy}
			/>
		</form>
	{:else}
		<TickButton label="" state={t.status === 'done' ? 'on' : 'wait'} />
	{/if}
{/snippet}

{#snippet routineActions(r: RoutineRow)}
	<span class="acts">
		<form
			method="POST"
			action="?/routineState&id={r.id}&to={r.paused ? 'resume' : 'pause'}"
			use:enhance={run()}
		>
			<Button type="submit" size="sm" variant="secondary" disabled={busy}>
				{r.paused ? 'Resume' : 'Pause'}
			</Button>
		</form>
		<form method="POST" action="?/routineState&id={r.id}&to=archive" use:enhance={run()}>
			<Button type="submit" size="sm" variant="quiet" disabled={busy}>Remove</Button>
		</form>
	</span>
{/snippet}

{#snippet routinesEmpty()}
	<EmptyState icon="calendar" title="No routines yet">
		A routine is a to-do that comes back by itself, like "check the batteries every month".
		{#snippet action()}
			<Button icon="plus" onclick={() => (routineOpen = true)}>New routine</Button>
		{/snippet}
	</EmptyState>
{/snippet}

{#snippet rowsEmpty()}
	{#if q}
		<EmptyState
			kind="filtered"
			onclear={() => {
				q = '';
			}}
		/>
	{:else if tab === 'mine'}
		<EmptyState icon="check" title="Nothing on your list" kind={data.onRota ? 'first' : 'done'}>
			Have a look at Open for something to take, or add one of your own.
			{#snippet action()}
				<Button icon="plus" onclick={openAdd}>Add a to-do</Button>
			{/snippet}
		</EmptyState>
	{:else if tab === 'month'}
		<EmptyState icon="calendar" title="Nothing with a date" kind="nobody">
			To-dos that have a due day, and routines, show up here by day.
		</EmptyState>
	{:else if tab === 'open'}
		<EmptyState
			icon="check"
			title="Nothing waiting for someone"
			kind={data.onRota ? 'first' : 'done'}
		>
			Every to-do has a person. Add one that anyone can take.
			{#snippet action()}
				<Button icon="plus" onclick={openAdd}>Add a to-do</Button>
			{/snippet}
		</EmptyState>
	{:else if tab === 'done'}
		<EmptyState icon="check" title="Nothing finished in the last month" kind="nobody">
			Ticked-off to-dos stay here for 30 days.
		</EmptyState>
	{:else}
		<EmptyState icon="check" title="No to-dos yet" kind={data.onRota ? 'first' : 'done'}>
			Add the first one, like "relabel the rack" or "update the lyrics folder".
			{#snippet action()}
				<Button icon="plus" onclick={openAdd}>Add a to-do</Button>
			{/snippet}
		</EmptyState>
	{/if}
{/snippet}

{#snippet todoRow(t: Row)}
	<ListRow
		title={t.title}
		facts={[dueLine(t), whoWords(t)]}
		menu={() => ({ label: t.title, groups: rowGroups(t) })}
	>
		{#snippet leading()}
			{@render tick(t)}
		{/snippet}
		{#snippet status()}
			<Badge>{KIND_WORDS[t.kind]}</Badge>
			{#if t.routine}<StatusChip label="Routine" />{/if}
			{#if t.status === 'done'}<StatusChip state="state-done" label="Done" />{/if}
		{/snippet}
		{#snippet trailing()}
			<span class="acts">
				{#if canTake(t)}
					<form
						method="POST"
						action="?/take&id={t.id}"
						use:busyEnhance={now(t.id, TAKEN, 'It is yours.')}
					>
						<Button type="submit" size="sm" aria-label="Take it: {t.title}" disabled={busy}>
							Take it
						</Button>
					</form>
				{/if}
				<IconButton icon="chevron" label="Details for {t.title}" onclick={() => show(t)} />
			</span>
		{/snippet}
	</ListRow>
{/snippet}

<Sheet bind:open={adding} title="Add a to-do" side="right" size="tall">
	<form
		id="todo-add"
		method="POST"
		action="?/add"
		use:enhance={run('Added.', () => (adding = false))}
		class="stack"
	>
		{#if problem}<Notice bad>{problem}</Notice>{/if}
		<Field label="What needs doing" id="t-title" name="title" bind:value={title} />
		<Field label="A note (optional)" id="t-note" name="note" type="textarea" bind:value={note} />
		<Field label="Due (optional)" id="t-due" name="due" type="date" bind:value={due} />
		<Field
			label="Kind"
			id="t-kind"
			name="kind"
			type="select"
			options={kindOptions}
			bind:value={kind}
		/>
		<Field
			label="Who has it"
			id="t-who"
			name="who"
			type="select"
			options={whoOptions}
			bind:value={who}
		/>
	</form>
	{#snippet footer()}
		<Button type="submit" form="todo-add" full {busy} busyLabel="Adding">Add to the list</Button>
	{/snippet}
</Sheet>

<Sheet bind:open={detail} title={selected?.title ?? 'To-do'} side="right" size="tall">
	{#if selected}
		<div class="stack detail">
			<p class="cluster">
				<Badge>{KIND_WORDS[selected.kind]}</Badge>
				<span>{selected.status === 'done' ? 'Done' : dueWords(selected.due, data.today)}</span>
				<span>
					{selected.who ? (selected.mine ? 'Yours' : `With ${selected.who}`) : 'Anyone can take it'}
				</span>
			</p>
			{#if selected.note}<p>{selected.note}</p>{/if}
			{#if detailProblem}<Notice bad>{detailProblem}</Notice>{/if}

			<div class="cluster">
				{#if data.onRota && selected.status === 'open' && !selected.who}
					<form
						method="POST"
						action="?/take&id={selected.id}"
						use:busyEnhance={now(selected.id, TAKEN, 'It is yours.', () => (detail = false))}
					>
						<Button type="submit" disabled={busy}>Take it</Button>
					</form>
				{/if}
				{#if data.onRota && selected.status === 'open' && (selected.mine || (data.canManage && selected.who))}
					<form
						method="POST"
						action="?/done&id={selected.id}"
						use:busyEnhance={now(
							selected.id,
							TICKED,
							'Ticked off. Thank you.',
							() => (detail = false)
						)}
					>
						<Button type="submit" disabled={busy}>Mark done</Button>
					</form>
				{/if}
				{#if selected.mine && selected.status === 'open'}
					<form
						method="POST"
						action="?/release&id={selected.id}"
						use:enhance={run('Back on the open list.', () => (detail = false))}
					>
						<Button type="submit" variant="secondary" disabled={busy}>I can't do this one</Button>
					</form>
				{/if}
				{#if data.onRota && selected.status === 'done' && (selected.mine || data.canManage)}
					<form
						method="POST"
						action="?/reopen&id={selected.id}"
						use:enhance={run('Open again.', () => (detail = false))}
					>
						<Button type="submit" variant="secondary" disabled={busy}>Open it again</Button>
					</form>
				{/if}
			</div>

			{#if data.canManage && selected.status === 'open'}
				<form
					id="todo-edit"
					method="POST"
					action="?/edit&id={selected.id}"
					use:enhance={run('Saved.', () => (detail = false))}
					class="stack"
				>
					<h3>Change it</h3>
					<Field label="What needs doing" id="e-title" name="title" bind:value={eTitle} />
					<Field
						label="A note (optional)"
						id="e-note"
						name="note"
						type="textarea"
						bind:value={eNote}
					/>
					<Field label="Due (optional)" id="e-due" name="due" type="date" bind:value={eDue} />
					<Field
						label="Kind"
						id="e-kind"
						name="kind"
						type="select"
						options={kindOptions}
						bind:value={eKind}
					/>
					<Field
						label="Who has it"
						id="e-who"
						name="who"
						type="select"
						options={whoOptions}
						bind:value={eWho}
					/>
					<div class="cluster">
						<Button type="submit" disabled={busy}>Save changes</Button>
					</div>
				</form>
				<form
					method="POST"
					action="?/archive&id={selected.id}"
					use:enhance={run('Taken off the list.', () => (detail = false))}
				>
					<Button type="submit" variant="quiet" disabled={busy}>Take it off the list</Button>
				</form>
			{/if}
		</div>
	{/if}
</Sheet>

<Sheet bind:open={routineOpen} title="New routine" side="right" size="tall">
	<form
		id="routine-add"
		method="POST"
		action="?/routine"
		use:enhance={run('Routine added.', () => (routineOpen = false))}
		class="stack"
	>
		{#if problem}<Notice bad>{problem}</Notice>{/if}
		<Field label="What needs doing" id="r-title" name="title" bind:value={rTitle} />
		<Field label="A note (optional)" id="r-note" name="note" type="textarea" bind:value={rNote} />
		<Field
			label="Kind"
			id="r-kind"
			name="kind"
			type="select"
			options={kindOptions}
			bind:value={rKind}
		/>
		<Field
			label="How often"
			id="r-every"
			name="every"
			type="select"
			options={[
				{ value: 'week', label: 'Every week' },
				{ value: 'month', label: 'Every month' }
			]}
			bind:value={rEvery}
		/>
		<Field
			label={rEvery === 'week' ? 'On' : 'On day'}
			id="r-day"
			name="day"
			type="select"
			options={dayOptions}
			bind:value={rDay}
		/>
		<Field
			label="Who has it"
			id="r-who"
			name="who"
			type="select"
			options={whoOptions.filter((o) => o.value !== 'me')}
			bind:value={rWho}
		/>
	</form>
	{#snippet footer()}
		<Button type="submit" form="routine-add" full {busy} busyLabel="Adding">Add the routine</Button>
	{/snippet}
</Sheet>

<style>
	.wide {
		display: none;
	}
	.take {
		display: grid;
		gap: var(--s-3);
	}
	.take .ui-list {
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--ring);
		overflow: clip;
	}
	@media (min-width: 1024px) {
		.wide {
			display: block;
		}
		.wide.col-rail {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
		}
		.narrow {
			display: none;
		}
	}
	/*"Open to take" sits beside the table only where the table keeps its columns; under it
	   otherwise. */
	@media (min-width: 1280px) {
		.wide.col-rail {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(18rem, 22rem);
		}
	}
	.chips {
		display: inline-flex;
		flex-wrap: nowrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
	}
	.acts {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--s-2);
	}
	.acts form {
		display: flex;
	}
	.foot {
		margin: var(--s-3) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.fill {
		display: grid;
		place-content: center;
		padding: var(--s-6) var(--s-4);
		min-height: var(--fit-h, auto);
	}
</style>
