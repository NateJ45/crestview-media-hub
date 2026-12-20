<script lang="ts">
	// "Add a service" in the page's side panel (docs/REFERENCE.md "Making services"): blank, from a
	// template, or as another service was; for one date, several, or repeating. Also "Copy to another
	// date" and "Save as a template" from a service's own page (`mode`). Its places arrive open: nobody
	// is copied, asked or told, and the panel says so. An order comes along as a draft nobody sees.
	import { byServiceTime } from '#lib/service-sort.js';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import { activePlaces, catalog, needOn, serviceIdOf } from '#lib/catalog.js';
	import RepeatFields from '#lib/components/admin/RepeatFields.svelte';
	import { Button, Field, FieldGroup, IconButton } from '#lib/components/ui/index.js';
	import { expand } from '#lib/motion.js';
	import { endOfNextYear } from '#lib/rota-housekeeping.js';
	import type { MakeData, MakeSource } from '#lib/service-make.js';
	import { dayDate } from '#lib/team.js';
	import { toast } from '#lib/toast.svelte.js';
	import CountRows from './CountRows.svelte';
	import DeletedServices from './DeletedServices.svelte';
	import { countFields, placeOptions, postMake, readMake, saidWithUndo } from './make-post.js';
	import MonthDots from './MonthDots.svelte';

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
	const SHOWN = ['name', 'times', 'dates', 'from', 'placeOther'];
	let data = $state.raw<MakeData | null>(null);
	let problem = $state('');
	let error = $state<{ field?: string; message: string } | null>(null);
	let busy = $state('');

	let from = $state('');
	let name = $state('');
	let times = $state<string[]>(['']);
	let type = $state('trad');
	let place = $state('');
	let placeOther = $state('');
	let counts = $state<Record<string, number>>({});
	let dates = $state<string[]>([]);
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
	/** Special services already on the picked dates. */
	const there = $derived((data?.there ?? []).filter((t) => dates.includes(t.date)));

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
		type = s?.type ?? 'trad';
		place = s?.placeOther ? 'other' : (s?.place ?? '');
		placeOther = s?.placeOther ?? '';
		counts = { ...usualCounts(type), ...(s?.counts ?? {}) };
		withOrder = true;
		error = null;
	}
	async function load() {
		problem = '';
		const d = await readMake(date);
		if (!d) return void (problem = 'That did not load. Check your connection.');
		data = d;
		start(mode === 'add' ? '' : (d.onDate[0]?.key ?? ''));
	}
	onMount(load);

	const toggle = (d: string) =>
		(dates = dates.includes(d) ? dates.filter((x) => x !== d) : [...dates, d].sort());
	const err = (f: string) => (error?.field === f ? error.message : null);
	const fields = () => ({
		from,
		name,
		times: times.filter(Boolean).join(','),
		type,
		place,
		placeOther,
		order: withOrder && source?.items ? '1' : '0',
		...countFields(counts, jobs)
	});

	async function add() {
		busy = 'add';
		const r = await postMake('addDates', {
			...fields(),
			dates: dates.join(','),
			repeat: repeating ? rule : '',
			until: repeating ? until : ''
		});
		busy = '';
		if (!r.ok)
			return void (error = { field: r.data.field as string | undefined, message: r.message });
		const ids = r.data.ids as string[] | undefined;
		if (ids?.length) saidWithUndo(r, 'addUndo', { ids: ids.join(',') });
		else toast.show({ message: r.message, tone: 'ok' });
		ondone();
	}
	async function saveTemplate() {
		busy = 'template';
		const r = await postMake('saveTemplate', fields());
		busy = '';
		if (!r.ok)
			return void (error = { field: r.data.field as string | undefined, message: r.message });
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
	<p role="alert">{problem}</p>
	<Button variant="secondary" onclick={load}>Try again</Button>
{:else if !data}
	<p class="quiet" role="status">Getting this ready</p>
{:else if mode !== 'add' && !data.onDate.length}
	<p class="quiet">There is no service on this date to copy.</p>
{:else}
	<form
		onsubmit={(e) => {
			e.preventDefault();
			if (mode === 'template') saveTemplate();
			else add();
		}}
	>
		<p class="quiet">
			{mode === 'template'
				? 'A template keeps the name, times, place, places to fill and order. Never who serves.'
				: 'Every place arrives open. Nobody is asked or told.'}
			{#if mode === 'add' && mayAddEvent}
				Adding something off the Sunday grid?
				<a href="/my/events?tab=manage&new=1">An event instead</a>
			{/if}
		</p>
		{#if mode === 'add' || data.onDate.length > 1}
			<Field
				label={mode === 'add' ? 'Start from' : 'Which service'}
				id="mk-from"
				type="select"
				bind:value={() => from, start}
				options={mode === 'add'
					? [
							{ value: '', label: 'Blank' },
							...data.templates.map((t) => ({ value: t.key, label: t.label, group: 'Templates' })),
							...data.past.map((t) => ({ value: t.key, label: t.label, group: 'Past services' }))
						]
					: data.onDate.map((s) => ({ value: s.key, label: s.label }))}
				error={err('from')}
			/>
		{/if}
		{#if mode === 'add' && source && !source.date}
			<div>
				<Button variant="quiet" size="sm" busy={busy === 'drop'} onclick={dropTemplate}>
					Take this template off the list
				</Button>
			</div>
		{/if}
		<Field
			label={mode === 'template' ? 'Template name' : 'Name'}
			id="mk-name"
			maxlength={40}
			bind:value={name}
			error={err('name')}
		/>

		{#if mode !== 'template'}
			<fieldset class="dates" aria-describedby="mk-dates-words">
				<legend>Dates</legend>
				<MonthDots
					today={data.today}
					{days}
					start={date > data.today ? date : data.today}
					picked={dates}
					onpick={toggle}
					min={data.today}
					max={endOfNextYear(data.today)}
				/>
				<p id="mk-dates-words" class="picked" aria-live="polite">
					{dates.length ? dates.map(dayDate).join('; ') : 'Pick one or more dates.'}
				</p>
				{#if err('dates')}<p class="err" role="alert">{err('dates')}</p>{/if}
				{#each there as t (t.date + t.note)}
					<p class="note">{t.note} is already on {dayDate(t.date)}.</p>
				{/each}
			</fieldset>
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

		<FieldGroup label="Start times">
			{#each times as _, i (i)}
				<div class="time">
					<Field
						label={times.length > 1 ? `Service ${i + 1}` : 'Starts at'}
						id="mk-time-{i}"
						type="time"
						bind:value={times[i]}
						error={i === 0 ? err('times') : null}
					/>
					{#if times.length > 1}
						<IconButton
							icon="close"
							label="Remove service {i + 1}"
							onclick={() => (times = times.filter((_, n) => n !== i))}
						/>
					{/if}
				</div>
			{/each}
			{#if times.length < 4}
				<div>
					<Button variant="quiet" size="sm" icon="plus" onclick={() => (times = [...times, ''])}>
						Another time that day
					</Button>
				</div>
			{/if}
		</FieldGroup>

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

		{#if error && !SHOWN.includes(error.field ?? '')}
			<p class="err" role="alert">{error.message}</p>
		{/if}
		<div class="buttons">
			{#if mode === 'template'}
				<Button type="submit" busy={busy === 'template'} busyLabel="Saving">Save template</Button>
			{:else}
				<Button
					type="submit"
					busy={busy === 'add'}
					busyLabel="Adding"
					disabled={!dates.length || !name.trim() || (repeating && !rule)}
				>
					{dates.length > 1 ? `Add to ${dates.length} dates` : 'Add the service'}
				</Button>
				{#if mode === 'add'}
					<Button
						variant="quiet"
						busy={busy === 'template'}
						disabled={!name.trim()}
						onclick={saveTemplate}
					>
						Save as a template
					</Button>
				{/if}
			{/if}
		</div>
	</form>
	{#if mode === 'add'}<DeletedServices {ondone} />{/if}
{/if}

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
	.picked,
	.note {
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	.picked {
		color: var(--ink);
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
	.dates {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		padding: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.time {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: end;
		gap: var(--s-2);
	}
	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
</style>
