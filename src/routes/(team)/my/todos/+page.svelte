<script lang="ts">
	// To-dos: the small jobs that fall between Sundays. Mine, Open, Everyone and Done are views
	// (chips below 1024px, tabs from there; never columns, so nothing scrolls sideways on a phone);
	// leaders also see Routines. A row is the title, a calm date line ("Due Fri 5 Dec", "Was due
	// Mon 1 Dec": never "overdue", never red), who has it, and the one thing to do: Done for your own,
	// Take for an open one. Open a row for the note, giving it back and (leaders) editing. Nothing
	// here emails anyone. DESIGN.md "Team to-dos".
	import { enhance } from '$app/forms';
	import {
		Badge,
		Button,
		EmptyState,
		Field,
		IconButton,
		ListRow,
		PageHeader,
		SectionHeader,
		Sheet,
		StatusChip,
		Tabs,
		TickButton
	} from '#lib/components/ui/index.js';
	import { countLabel } from '#lib/components/ui/zero.js';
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
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Row = (typeof data.mine)[number];
	const shown = $derived(data.tab === 'routines' ? [] : (data[data.tab] as Row[]));
	const days = $derived(byDay(data.month));
	const everything = $derived([...data.everyone, ...data.done]);
	const tabs = $derived([
		{ href: '/my/todos', label: countLabel('Mine', data.mine.length), sem: 'details' },
		{
			href: '/my/todos?tab=open',
			label: countLabel('Open', data.open.length),
			sem: 'next-sundays'
		},
		{
			href: '/my/todos?tab=everyone',
			label: countLabel('Everyone', data.everyone.length),
			sem: 'people'
		},
		{ href: '/my/todos?tab=month', label: 'Month', sem: 'calendar' },
		{ href: '/my/todos?tab=done', label: 'Done', sem: 'logs' },
		...(data.canManage
			? [{ href: '/my/todos?tab=routines', label: 'Routines', sem: 'schedule' }]
			: [])
	]);
	const currentHref = $derived(data.tab === 'mine' ? '/my/todos' : `/my/todos?tab=${data.tab}`);

	const kindOptions = TODO_KINDS.map((k) => ({ value: k, label: KIND_WORDS[k] }));
	const whoOptions = $derived([
		{ value: 'me', label: 'Me' },
		{ value: 'open', label: 'Anyone can take it' },
		...(data.canManage ? data.picks : [])
	]);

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

	const problem = $derived(
		form && 'message' in form && !('id' in form && form.id) ? form.message : null
	);
	const detailProblem = $derived(
		form && 'message' in form && 'id' in form && form.id === selectedId ? form.message : null
	);
</script>

<svelte:head><title>To-dos · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="To-dos"
		lede="The small jobs between Sundays. Take one that is open, tick yours when it is done."
	>
		{#snippet actions()}
			{#if data.onRota}
				<Button
					icon="plus"
					onclick={data.tab === 'routines' ? () => (routineOpen = true) : openAdd}
				>
					{data.tab === 'routines' ? 'New routine' : 'Add a to-do'}
				</Button>
			{/if}
		{/snippet}
	</PageHeader>

	<Tabs items={tabs} current={currentHref} label="To-do views" phone="chips" />

	{#if data.tab === 'routines'}
		{#if data.routines.length}
			<ul class="ui-list" aria-label="Routines">
				{#each data.routines as r (r.id)}
					<ListRow title={r.title} facts={[routineWords(r), r.who ?? 'Anyone can take it']}>
						{#snippet status()}
							<Badge>{KIND_WORDS[r.kind]}</Badge>
							{#if r.paused}<StatusChip label="Paused" />{/if}
						{/snippet}
						{#snippet trailing()}
							<span class="cluster tight">
								<form
									method="POST"
									action="?/routineState&id={r.id}&to={r.paused ? 'resume' : 'pause'}"
									use:enhance={run()}
								>
									<Button type="submit" size="sm" variant="secondary" disabled={busy}>
										{r.paused ? 'Resume' : 'Pause'}
									</Button>
								</form>
								<form
									method="POST"
									action="?/routineState&id={r.id}&to=archive"
									use:enhance={run()}
								>
									<Button type="submit" size="sm" variant="quiet" disabled={busy}>Remove</Button>
								</form>
							</span>
						{/snippet}
					</ListRow>
				{/each}
			</ul>
			<p>
				A routine puts its to-do on the list a few days ahead. Removing a routine keeps the to-dos
				it already made.
			</p>
		{:else}
			<EmptyState icon="calendar" title="No routines yet">
				A routine is a to-do that comes back by itself, like "check the batteries every month".
			</EmptyState>
		{/if}
	{:else if data.tab === 'month' && days.length}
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
	{:else if data.tab === 'mine'}
		<EmptyState icon="check" title="Nothing on your list" kind="done">
			Have a look at Open for something to take, or add one of your own.
		</EmptyState>
	{:else if data.tab === 'month'}
		<EmptyState icon="calendar" title="Nothing with a date" kind="nobody">
			To-dos that have a due day, and routines, show up here by day.
		</EmptyState>
	{:else if data.tab === 'open'}
		<EmptyState icon="check" title="Nothing waiting for someone" kind="done">
			Every to-do has a person. Add one that anyone can take.
		</EmptyState>
	{:else if data.tab === 'done'}
		<EmptyState icon="check" title="Nothing finished in the last month" kind="nobody">
			Ticked-off to-dos stay here for 30 days.
		</EmptyState>
	{:else}
		<EmptyState icon="check" title="No to-dos yet">
			Add the first one, like "relabel the rack" or "update the lyrics folder".
		</EmptyState>
	{/if}
</div>

{#snippet todoRow(t: Row)}
	<ListRow
		title={t.title}
		facts={[
			t.status === 'done' ? 'Done' : dueWords(t.due, data.today),
			t.who ? (t.mine ? 'You' : t.who) : 'Anyone can take it'
		]}
		onclick={() => show(t)}
	>
		{#snippet leading()}
			{#if data.onRota && t.status === 'open' && (t.mine || (data.canManage && t.who))}
				<form method="POST" action="?/done&id={t.id}" use:enhance={run('Ticked off. Thank you.')}>
					<TickButton label="Mark {t.title} done" disabled={busy} />
				</form>
			{:else}
				<TickButton label="" state={t.status === 'done' ? 'on' : 'wait'} />
			{/if}
		{/snippet}
		{#snippet status()}
			<Badge>{KIND_WORDS[t.kind]}</Badge>
			{#if t.routine}<StatusChip label="Routine" />{/if}
			{#if t.status === 'done'}<StatusChip state="state-done" label="Done" />{/if}
		{/snippet}
		{#snippet trailing()}
			<span class="cluster tight">
				{#if data.onRota && t.status === 'open' && !t.who}
					<form method="POST" action="?/take&id={t.id}" use:enhance={run('It is yours.')}>
						<Button type="submit" size="sm" aria-label="Take {t.title}" disabled={busy}>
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
						use:enhance={run('It is yours.', () => (detail = false))}
					>
						<Button type="submit" disabled={busy}>Take it</Button>
					</form>
				{/if}
				{#if data.onRota && selected.status === 'open' && (selected.mine || (data.canManage && selected.who))}
					<form
						method="POST"
						action="?/done&id={selected.id}"
						use:enhance={run('Ticked off. Thank you.', () => (detail = false))}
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
