<script lang="ts">
	// "Edit the title", "Clear this service" and "Delete this service" in the page's side panel
	// (docs/REFERENCE.md "Title, clear and delete"). Each says what is in the service first, and that
	// nobody is told. Only what was shown is saved: a service that has changed since is read again.
	// Undo is in the toast and in the history.
	import { onMount } from 'svelte';
	import { Button, Field, FieldGroup, LoadProblem, Skeleton } from '#lib/components/ui/index.js';
	import { plural } from '#lib/format.js';
	import {
		TITLE_MAX,
		teamWords,
		type ActData,
		type ActService,
		type ClearPart
	} from '#lib/service-acts.js';
	import { postMake, readActs, saidWithUndo } from './make-post.js';
	import PanelFoot from './PanelFoot.svelte';

	let {
		date,
		mode,
		ondone
	}: { date: string; mode: 'title' | 'clear' | 'delete'; ondone: () => void } = $props();

	let data = $state.raw<ActData | null>(null);
	let problem = $state('');
	let error = $state('');
	let busy = $state(false);
	let key = $state('');
	let title = $state('');
	let ticked = $state<Record<ClearPart, boolean>>({ order: false, people: false, times: false });

	const s = $derived(data?.services.find((x) => x.key === key));
	const items = $derived(s?.order ? plural(s.order.items, 'item') : '');
	const mine = $derived(s?.teams.filter((t) => t.mine) ?? []);
	const others = $derived(s?.teams.filter((t) => !t.mine) ?? []);
	/** People a press takes off, or who were on a service that goes. */
	const told = $derived(
		s
			? (mode === 'delete' ? s.teams : ticked.people ? mine : []).reduce((n, t) => n + t.count, 0)
			: 0
	);
	const mayClear = $derived({
		order: !!s?.order && s.mayOrder,
		people: mine.length > 0,
		times: !!s?.times.length
	});
	const picked = $derived((['order', 'people', 'times'] as const).filter((p) => ticked[p]));

	function open(next: ActService) {
		key = next.key;
		title = next.title;
		ticked = { order: false, people: false, times: false };
		error = '';
	}
	async function load() {
		problem = '';
		const d = await readActs(date);
		if (!d) return void (problem = 'That did not load. Check your connection.');
		data = d;
		const next = d.services.find((x) => x.key === key) ?? d.services[0];
		if (next) open(next);
	}
	onMount(load);

	async function save() {
		if (!s) return;
		if (mode === 'clear' && !picked.length) return void (error = 'Tick what to clear first.');
		busy = true;
		error = '';
		const r =
			mode === 'title'
				? await postMake('setTitle', { key, title, was: s.title })
				: mode === 'clear'
					? await postMake('clearService', { key, stamp: s.stamp, parts: picked.join(',') })
					: await postMake('deleteService', { key, stamp: s.stamp });
		busy = false;
		if (!r.ok) {
			if (r.data.stale) await load();
			return void (error = r.message);
		}
		if (r.data.undo) saidWithUndo(r, 'undoAct', { id: String(r.data.undo) });
		ondone();
	}
	const called = (x: ActService) => (x.title ? `${x.name}: ${x.title}` : x.name);
</script>

{#snippet team(t: ActService['teams'][number])}
	<li>
		<b>{t.name}</b>
		<span>{teamWords(t)}{t.people.length ? `: ${t.people.join(', ')}` : ''}</span>
	</li>
{/snippet}

{#if problem}
	<LoadProblem words={problem} retry={load} />
{:else if !data}
	<Skeleton lines={6} delay={0} label="Getting this ready" />
{:else if !s}
	<p class="quiet">There is no service on this date.</p>
{:else}
	<form
		id="act-form"
		onsubmit={(e) => {
			e.preventDefault();
			save();
		}}
	>
		{#if data.services.length > 1}
			<Field
				label="Which service"
				id="act-service"
				type="select"
				bind:value={
					() => key,
					(v) => {
						const next = data?.services.find((x) => x.key === v);
						if (next) open(next);
					}
				}
				options={data.services.map((x) => ({ value: x.key, label: called(x) }))}
			/>
		{:else if mode !== 'title'}
			<h3>{called(s)}</h3>
		{/if}

		{#if mode === 'title'}
			<Field
				label="Title"
				id="act-title"
				optional
				maxlength={TITLE_MAX}
				hint="For this date only, like Lessons and Carols. The team sees it; the public page does not."
				bind:value={title}
			/>
		{:else if s.blocked}
			<p class="note">{s.blocked}</p>
		{:else if mode === 'clear'}
			{#if mayClear.order || mayClear.people || mayClear.times}
				<FieldGroup label="What to clear">
					{#if mayClear.order}
						<Field
							type="checkbox"
							id="act-order"
							label="The order"
							hint={s.order?.shown ? `${items}, shown to the teams now` : `${items}, not shown yet`}
							bind:checked={ticked.order}
						/>
					{/if}
					{#if mayClear.people}
						<Field
							type="checkbox"
							id="act-people"
							label="The people"
							hint="Their places stay, open again"
							bind:checked={ticked.people}
						/>
						<ul class="under">
							{#each mine as t (t.team)}{@render team(t)}{/each}
						</ul>
					{/if}
					{#if mayClear.times}
						<Field
							type="checkbox"
							id="act-times"
							label="The times set for this date"
							hint={s.times.join('; ')}
							bind:checked={ticked.times}
						/>
					{/if}
				</FieldGroup>
				{#if others.length}
					<p class="quiet">
						{others.map((t) => t.name).join(' and ')} stay{others.length === 1 ? 's' : ''} as it is: another
						leader looks after {others.length === 1 ? 'it' : 'them'}.
					</p>
				{/if}
				{#if s.files}
					<p class="quiet">{plural(s.files, 'file')} stay{s.files === 1 ? 's' : ''}.</p>
				{/if}
			{:else}
				<p class="quiet">There is nothing here for you to clear.</p>
			{/if}
		{:else}
			<ul>
				<li>
					<b>Order</b>
					<span>
						{s.order ? `${items}${s.order.shown ? ', shown to the teams now' : ''}` : 'None yet'}
					</span>
				</li>
				{#each s.teams as t (t.team)}{@render team(t)}{:else}
					<li><b>People</b><span>Nobody yet</span></li>
				{/each}
				<li><b>Files</b><span>{s.files ? plural(s.files, 'file') : 'None'}</span></li>
			</ul>
			<p class="quiet">
				{data.services.length > 1
					? 'Only this service goes. The rest of the day stays as it is.'
					: 'It is the only service on this date, so the date goes from the schedule too.'}
				Everything in it is kept, and you can bring it back until the day has passed.
			</p>
		{/if}

		{#if mode !== 'title' && told}
			<p class="note">
				The hub won't tell {told === 1 ? 'this person' : `these ${told} people`}. Please let them
				know yourself. An ask still waiting for an answer is closed.
			</p>
		{/if}
	</form>
	<PanelFoot>
		{#if error}<p class="err line" role="alert">{error}</p>{/if}
		<Button variant="quiet" onclick={ondone}>Cancel</Button>
		{#if mode === 'title'}
			<Button type="submit" form="act-form" {busy} busyLabel="Saving">Save the title</Button>
		{:else if !s.blocked && (mode === 'delete' || mayClear.order || mayClear.people || mayClear.times)}
			<Button type="submit" form="act-form" variant="danger" {busy} busyLabel="Saving">
				{mode === 'delete' ? 'Delete this service' : 'Clear it'}
			</Button>
		{/if}
	</PanelFoot>
{/if}

<style>
	form {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	h3,
	p,
	ul {
		margin: 0;
	}
	h3 {
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
	}
	ul {
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		gap: var(--s-h);
		padding-block: var(--s-2);
		border-bottom: 1px solid var(--ln);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
	li b {
		font-weight: var(--w-semi);
	}
	.quiet {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.note {
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		font-size: var(--t-sm);
	}
	.err {
		color: var(--bad);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
	}
	/* In the panel's foot: over the buttons, the whole width. */
	.line {
		flex: 1 0 100%;
	}
</style>
