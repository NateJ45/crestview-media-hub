<script lang="ts">
	// "Add a service" in the page's side panel (docs/REFERENCE.md "Making services"): blank, from a
	// template, or as another service was; for one date, several, or repeating. Also "Copy to another
	// date" and "Save as a template" from a service's own page (`mode`). Its places arrive open: nobody
	// is copied, asked or told, and the panel says so. An order comes along as a draft nobody sees.
	// The name, the day and the time are its first screen, the save is at the panel's foot
	// (`PanelFoot`), and no service is saved without a time unless "No time yet" is ticked.
	import { byServiceTime } from '#lib/service-sort.js';
	import { onMount, tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import { activePlaces, catalog, needOn, serviceIdOf } from '#lib/catalog.js';
	import RepeatFields from '#lib/components/admin/RepeatFields.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import {
		Button,
		Field,
		FieldGroup,
		IconButton,
		LoadProblem,
		Skeleton
	} from '#lib/components/ui/index.js';
	import { expand, rise } from '#lib/motion.js';
	import { endOfNextYear } from '#lib/rota-housekeeping.js';
	import type { MakeData, MakeSource } from '#lib/service-make.js';
	import { clockWords } from '#lib/service-change.js';
	import { makeNeeds, makeWords } from '#lib/service-make-form.js';
	import { dayDate } from '#lib/team.js';
	import { toast } from '#lib/toast.svelte.js';
	import CountRows from './CountRows.svelte';
	import DeletedServices from './DeletedServices.svelte';
	import { countFields, placeOptions, postMake, readMake, saidWithUndo } from './make-post.js';
	import MonthDots from './MonthDots.svelte';
	import PanelFoot from './PanelFoot.svelte';

	let {
		mode = 'add',
		date = '',
		days,
		ondone
	}: {
		mode?: 'add' | 'copy' | 'template';
		/** The date whose service is copied or saved. */
		date?: string;
		/** Service dates, for the month's dots. */
		days: readonly string[];
		ondone: () => void;
	} = $props();

	/** Leaders who may add events get a way across: an event is not a Sunday service (step 11). */
	const mayAddEvent = $derived(can(page.data.myRoles ?? [], 'events.manage'));
	/** Said before the list of services to start from; short, so the one picked is never cut. */
	const FROM = { add: 'Start from', copy: 'Copy', template: 'From' };
	/** Where each field's problem shows, and where the keyboard goes for it. */
	const FIELD: Record<string, string> = {
		from: 'mk-from',
		name: 'mk-name',
		dates: 'mk-date',
		times: 'mk-time-0',
		placeOther: 'mk-other'
	};
	let data = $state.raw<MakeData | null>(null);
	let problem = $state('');
	let error = $state<{ field?: string; message: string } | null>(null);
	let busy = $state('');

	let from = $state('');
	let name = $state('');
	let times = $state<string[]>(['']);
	/** "No time yet": the one way to add a service with no start time. */
	let untimed = $state(false);
	let type = $state('trad');
	let place = $state('');
	let placeOther = $state('');
	let counts = $state<Record<string, number>>({});
	let dates = $state<string[]>([]);
	/** The month under the date is open. */
	// svelte-ignore state_referenced_locally
	let month = $state(mode !== 'template');
	let repeats = $state(false);
	let rule = $state('weekly');
	let until = $state('');
	let withOrder = $state(true);

	const sources = $derived<MakeSource[]>(
		data ? [...data.onDate, ...data.templates, ...data.past] : []
	);
	const source = $derived(sources.find((s) => s.key === from));
	const jobs = $derived(
		catalog()
			.jobs.filter(
				(j) => !j.retired && !j.dayWide && (data?.teams as string[] | undefined)?.includes(j.team)
			)
			.map((j) => j.key)
	);
	const repeating = $derived(repeats && dates.length === 1);
	const form = $derived({ name, dates, times, untimed, repeats: repeating });
	/** What is missing, said beside each field once a save has been tried. */
	let tried = $state(false);
	const needs = $derived(tried && mode !== 'template' ? makeNeeds(form) : []);
	const dateWords = $derived(
		dates.length > 1 ? `${dates.length} dates` : dates.length ? dayDate(dates[0]) : 'Pick a date'
	);
	/** Special services already on the picked dates. */
	const there = $derived((data?.there ?? []).filter((t) => dates.includes(t.date)));

	/** "Contemporary, 9:00 am": the panel's own heading says the date. */
	const heldWords = (s: MakeSource) =>
		s.times[0] ? `${s.name}, ${clockWords(s.times[0])}` : s.name;
	const usualCounts = (t: string) =>
		Object.fromEntries(
			catalog().jobs.map((j) => [j.key, needOn(catalog(), t, j.key, data?.today ?? '')])
		);
	/** Fills the form from what was picked. */
	function start(key: string) {
		from = key;
		const s = sources.find((x) => x.key === key);
		name = s?.name ?? '';
		times = s?.times.length ? [...s.times] : [''];
		untimed = !!s && !s.times.length;
		type = s?.type ?? 'trad';
		place = s?.placeOther ? 'other' : (s?.place ?? '');
		placeOther = s?.placeOther ?? '';
		counts = { ...usualCounts(type), ...(s?.counts ?? {}) };
		withOrder = true;
		error = null;
		tried = false;
	}
	async function load() {
		problem = '';
		const d = await readMake(date);
		if (!d) return void (problem = 'That did not load. Check your connection.');
		data = d;
		start(mode === 'add' ? '' : (d.onDate[0]?.key ?? ''));
		// With a mouse and keys the name is ready to type, or for a copy the day, which is all it needs;
		// a touch screen keeps its keyboard down.
		await tick();
		const at = document.activeElement;
		if (mode !== 'template' && matchMedia('(pointer: fine)').matches)
			if (at === document.body || at?.closest('aside, dialog'))
				goTo(mode === 'copy' ? 'dates' : 'name');
	}
	onMount(load);

	const toggle = (d: string) =>
		(dates = dates.includes(d) ? dates.filter((x) => x !== d) : [...dates, d].sort());
	const err = (f: string) =>
		error?.field === f ? error.message : (needs.find((n) => n.field === f)?.message ?? null);
	const goTo = (f: string) => document.getElementById(FIELD[f])?.focus();
	let monthBox = $state<HTMLElement>();
	function showMonth() {
		monthBox?.scrollIntoView({
			block: 'nearest',
			behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
		});
	}
	/** "Pick a date" always shows the month; once a date is picked, the same press folds it away. */
	function pressDate() {
		if (month && !dates.length) showMonth();
		else month = !month;
	}
	/** A problem is said beside its field, and the keyboard goes there. */
	async function wrong(field: string | undefined) {
		if (field === 'dates') month = true;
		await tick();
		if (field) goTo(field);
	}
	const fields = () => ({
		from,
		name,
		times: untimed ? '' : times.filter(Boolean).join(','),
		type,
		place,
		placeOther,
		order: withOrder && source?.items ? '1' : '0',
		...countFields(counts, jobs)
	});

	async function add() {
		if (busy) return;
		tried = true;
		error = null;
		const need = makeNeeds(form)[0];
		if (need) return wrong(need.field);
		busy = 'add';
		const r = await postMake('addDates', {
			...fields(),
			dates: dates.join(','),
			repeat: repeating ? rule : '',
			until: repeating ? until : ''
		});
		busy = '';
		if (!r.ok) {
			error = { field: r.data.field as string | undefined, message: r.message };
			return wrong(error.field);
		}
		const ids = r.data.ids as string[] | undefined;
		const to = `/my/schedule/${dates[0]}`;
		const open =
			ids?.length === 1 && page.url.pathname !== to
				? { label: 'Open it', onclick: () => void goto(to) }
				: undefined;
		if (ids?.length) saidWithUndo(r, 'addUndo', { ids: ids.join(',') }, open);
		else toast.show({ message: r.message, tone: 'ok' });
		ondone();
	}
	async function saveTemplate() {
		if (busy) return;
		busy = 'template';
		const r = await postMake('saveTemplate', fields());
		busy = '';
		if (!r.ok) {
			error = { field: r.data.field as string | undefined, message: r.message };
			return wrong(error.field);
		}
		toast.show({ message: r.message, tone: 'ok' });
		ondone();
	}
	async function dropTemplate() {
		const id = from;
		busy = 'drop';
		const r = await postMake('retireTemplate', { id });
		busy = '';
		if (!r.ok) return void (error = { message: r.message });
		saidWithUndo(r, 'retireTemplate', { id, op: 'back' });
		await load();
	}
</script>

{#if problem}
	<LoadProblem words={problem} retry={load} />
{:else if !data}
	<Skeleton lines={6} delay={0} label="Getting this ready" />
{:else if mode !== 'add' && !data.onDate.length}
	<p class="quiet">There is no service on this date to copy.</p>
{:else}
	<form
		id="mk-form"
		onsubmit={(e) => {
			e.preventDefault();
			if (mode === 'template') saveTemplate();
			else add();
		}}
	>
		{#if mode === 'template'}
			<p class="quiet">
				A template keeps the name, times, place, places to fill and order. Never who serves.
			</p>
		{:else if mode === 'add' && mayAddEvent}
			<p class="quiet">
				Not a service? <a href="/my/events?tab=manage&new=1">Add an event instead</a>
			</p>
		{/if}
		{#if mode === 'add' || data.onDate.length > 1}
			<!-- One line, label beside it: what matters here is the name, the day and the time. -->
			<div class="from">
				<label for="mk-from">{FROM[mode]}</label>
				<select
					id="mk-from"
					class="input"
					aria-invalid={err('from') ? 'true' : undefined}
					aria-describedby={err('from') ? 'mk-from-err' : undefined}
					bind:value={() => from, start}
				>
					{#if mode === 'add'}
						<option value="">Blank</option>
						{#each [['Templates', data.templates], ['Past services', data.past]] as const as [label, list] (label)}
							{#if list.length}
								<optgroup {label}>
									{#each list as t (t.key)}<option value={t.key}>{t.label}</option>{/each}
								</optgroup>
							{/if}
						{/each}
					{:else}
						{#each data.onDate as s (s.key)}<option value={s.key}>{heldWords(s)}</option>{/each}
					{/if}
				</select>
				{#if err('from')}<p class="err" id="mk-from-err" role="alert">{err('from')}</p>{/if}
			</div>
		{/if}
		{#if mode === 'add' && source && !source.date}
			<div>
				<Button variant="quiet" size="sm" busy={busy === 'drop'} onclick={dropTemplate}>
					Take this template off the list
				</Button>
			</div>
		{/if}
		{#if mode !== 'copy'}{@render named()}{/if}

		<!-- The day and the time on one line; the month opens under them (Apple's Calendar). -->
		<div class="when">
			{#if mode !== 'template'}
				<Field label={dates.length > 1 ? 'Dates' : 'Date'} id="mk-date" error={err('dates')}>
					{#snippet children(a)}
						<button
							type="button"
							class="input day"
							class:none={!dates.length}
							class:bad={!!err('dates')}
							id={a.id}
							aria-describedby={a['aria-describedby']}
							aria-label="{dates.length > 1 ? 'Dates' : 'Date'}: {dateWords}"
							aria-expanded={month}
							aria-controls="mk-month"
							onclick={pressDate}
						>
							<span>{dateWords}</span>
							<Icon name="calendar" size={18} />
						</button>
					{/snippet}
				</Field>
			{/if}
			<div class="at">
				<Field
					label={times.length > 1 ? 'Service 1 starts at' : 'Starts at'}
					id="mk-time-0"
					type="time"
					disabled={untimed}
					bind:value={times[0]}
					error={err('times')}
				/>
				{#if mode !== 'template' && (untimed || !times.some(Boolean))}
					<Field type="checkbox" id="mk-untimed" label="No time yet" bind:checked={untimed} />
				{:else if times.length === 1}
					{@render another()}
				{/if}
			</div>
		</div>
		{#each times.slice(1) as _, n (n)}
			{@const i = n + 1}
			<div class="time" transition:expand>
				<Field
					label="Service {i + 1} starts at"
					id="mk-time-{i}"
					type="time"
					bind:value={times[i]}
				/>
				<IconButton
					icon="close"
					label="Remove service {i + 1}"
					onclick={() => (times = times.filter((_, k) => k !== i))}
				/>
			</div>
		{/each}
		{#if times.length > 1 && times.length < 4}{@render another()}{/if}

		{#if mode !== 'template'}
			{#if month}
				<div
					id="mk-month"
					class="month"
					bind:this={monthBox}
					transition:expand
					onintroend={showMonth}
				>
					<MonthDots
						today={data.today}
						{days}
						start={date > data.today ? date : data.today}
						picked={dates}
						onpick={toggle}
						min={data.today}
						max={endOfNextYear(data.today)}
					/>
					<p class="quiet">
						{dates.length > 1
							? `${dates.map(dayDate).join('; ')}.`
							: 'Pick more than one day to add it to each.'}
					</p>
				</div>
			{/if}
			{#each there as t (t.date + t.note)}
				<p class="note" in:rise>{t.note} is already on {dayDate(t.date)}.</p>
			{/each}
			{#if mode === 'copy'}{@render named()}{/if}
			{#if dates.length === 1}
				<div transition:expand class="stack">
					<Field type="checkbox" id="mk-again" label="It repeats" bind:checked={repeats} />
					{#if repeats}
						<RepeatFields id="mk-repeat" start={dates[0]} bind:rule {until} yearly />
						<Field
							label="Last day"
							id="mk-until"
							type="date"
							optional
							bind:value={until}
							hint="Empty: it goes on."
						/>
					{/if}
				</div>
			{/if}
		{/if}

		<FieldGroup label="Where">
			<Field
				label="Place"
				id="mk-place"
				type="select"
				bind:value={place}
				options={[
					...placeOptions(activePlaces(), 'The usual place'),
					{ value: 'other', label: 'Somewhere else' }
				]}
			/>
			{#if place === 'other'}
				<div transition:expand>
					<Field
						label="Where is it?"
						id="mk-other"
						maxlength={40}
						bind:value={placeOther}
						error={err('placeOther')}
					/>
				</div>
			{/if}
			{#if !source}
				<Field
					label="Checklists from"
					id="mk-type"
					type="select"
					bind:value={() => type, (v) => ((type = v), (counts = usualCounts(v)))}
					options={catalog()
						.types.filter((t) => t.key === 'trad' || t.key === 'cont')
						.toSorted((a, b) => byServiceTime()(serviceIdOf(a.key), serviceIdOf(b.key)))
						.map((t) => ({ value: t.key, label: t.name }))}
				/>
			{/if}
		</FieldGroup>

		<CountRows teams={data.teams} bind:counts />

		{#if source?.items && repeating}
			<p class="quiet">A repeating service starts without an order.</p>
		{:else if source?.items}
			<Field
				type="checkbox"
				id="mk-order"
				label="Bring its order"
				hint="{source.items} items, as a draft only leaders see. No names come with it."
				bind:checked={withOrder}
			/>
		{/if}

		{#if mode === 'add'}
			<div>
				<Button
					variant="quiet"
					size="sm"
					busy={busy === 'template'}
					disabled={!name.trim()}
					onclick={saveTemplate}
				>
					Save this as a template
				</Button>
			</div>
		{/if}
	</form>
	{#if mode === 'add'}<DeletedServices {ondone} />{/if}

	<PanelFoot note={mode === 'template' ? '' : makeWords(form)}>
		{#if error && !FIELD[error.field ?? '']}
			<p class="err line" role="alert">{error.message}</p>
		{/if}
		{#if mode === 'template'}
			<Button type="submit" form="mk-form" full busy={busy === 'template'} busyLabel="Saving">
				Save template
			</Button>
		{:else}
			<Button
				type="submit"
				form="mk-form"
				full
				busy={busy === 'add'}
				busyLabel="Adding"
				disabled={repeating && !rule}
			>
				{dates.length > 1 ? `Add to ${dates.length} dates` : 'Add the service'}
			</Button>
		{/if}
	</PanelFoot>
{/if}

{#snippet named()}
	<Field
		label={mode === 'template' ? 'Template name' : 'Name'}
		id="mk-name"
		maxlength={40}
		bind:value={name}
		error={err('name')}
	/>
{/snippet}

{#snippet another()}
	<div>
		<Button variant="quiet" size="sm" icon="plus" onclick={() => (times = [...times, ''])}>
			Another time<span class="visually-hidden"> that day</span>
		</Button>
	</div>
{/snippet}

<style>
	form,
	.stack {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	p {
		margin: 0;
	}
	.quiet,
	.note {
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	.note {
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink);
	}
	.err {
		color: var(--bad);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
	}
	.from {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: var(--s-1) var(--s-3);
	}
	.from label {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.from .err {
		grid-column: 1 / -1;
	}
	/* Two halves while each can hold "Wed, Feb 10"; at Large text on a small phone, one under the other. */
	.when {
		display: grid;
		grid-template-columns: repeat(
			auto-fit,
			minmax(min(9rem, 100%), 1fr)
		); /* raw-ok: a date's room */
		align-items: start;
		gap: var(--s-3);
	}
	.at {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.day {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		text-align: start;
		cursor: pointer;
	}
	.day.none {
		color: var(--ink2);
	}
	.day.bad {
		border-color: var(--bad);
	}
	.month {
		display: grid;
		gap: var(--s-2);
	}
	.time {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: end;
		gap: var(--s-2);
	}
	/* In the panel's foot: over the button, the whole width. */
	.line {
		flex: 1 0 100%;
	}
</style>
