<script lang="ts">
	// "Change this service" in the page's side panel (docs/REFERENCE.md "Changing a service"): its
	// time, place and how many each job needs, for this date or from it on. Two steps: the change,
	// then every date it reaches, what each keeps because someone set it by hand, and who stays. Only
	// that second step saves, and only what it showed. Undo is in the toast and in the history.
	import { onMount, tick } from 'svelte';
	import { activePlaces, catalog } from '#lib/catalog.js';
	import {
		Button,
		Field,
		FieldGroup,
		LoadProblem,
		Segmented,
		Skeleton
	} from '#lib/components/ui/index.js';
	import { plural } from '#lib/format.js';
	import { clockWords, previewWords, type ChangePreview } from '#lib/service-change.js';
	import type { ChangeSource, MakeData } from '#lib/service-make.js';
	import { dayDate } from '#lib/team.js';
	import CountRows from './CountRows.svelte';
	import { countFields, placeOptions, postMake, readMake, saidWithUndo } from './make-post.js';
	import PanelFoot from './PanelFoot.svelte';

	let { date, ondone }: { date: string; ondone: () => void } = $props();

	let data = $state.raw<MakeData | null>(null);
	let problem = $state('');
	let error = $state('');
	let busy = $state('');
	let key = $state('');
	let time = $state('');
	let place = $state('');
	let placeOther = $state('');
	let counts = $state<Record<string, number>>({});
	let scope = $state('date');
	let preview = $state.raw<ChangePreview | null>(null);
	let includeChanged = $state(false);
	let heading = $state<HTMLElement>();

	const s = $derived(data?.onDate.find((x) => x.key === key));

	function open(next: ChangeSource) {
		key = next.key;
		time = next.times[0] ?? '';
		place = next.placeOther ? 'other' : next.place;
		placeOther = next.placeOther;
		counts = { ...next.counts };
		scope = 'date';
		preview = null;
		error = '';
	}
	async function load() {
		problem = '';
		const d = await readMake(date);
		if (!d) return void (problem = 'That did not load. Check your connection.');
		data = d;
		if (d.onDate[0]) open(d.onDate[0]);
	}
	onMount(load);

	/** Only what differs from how it is now is sent, so nothing else is touched. */
	function ask(): Record<string, string> | null {
		if (!s) return null;
		const out: Record<string, string> = {};
		if (time && time !== (s.times[0] ?? '')) out.time = time;
		const now = s.placeOther ? 'other' : s.place;
		if (place !== now || (place === 'other' && placeOther.trim() !== s.placeOther)) {
			out.place = place;
			out.placeOther = placeOther.trim();
		}
		const moved = Object.keys(s.counts).filter((k) => counts[k] !== s.counts[k]);
		Object.assign(out, countFields(counts, moved));
		if (!Object.keys(out).length) return null;
		return {
			date,
			type: s.serviceType,
			id: s.rowId,
			scope,
			...out,
			...(includeChanged ? { includeChanged: '1' } : {})
		};
	}
	async function look() {
		error = '';
		const fields = ask();
		if (!fields) return void (error = 'Change something first.');
		busy = 'look';
		const r = await postMake('previewChange', fields);
		busy = '';
		if (!r.ok) {
			preview = null;
			return void (error = r.message);
		}
		const opening = !preview;
		preview = r.data.preview as ChangePreview;
		if (!opening) return;
		await tick();
		heading?.focus();
	}
	async function save() {
		const fields = ask();
		if (!fields || !preview) return;
		busy = 'save';
		const r = await postMake('changeService', { ...fields, stamp: preview.stamp });
		busy = '';
		if (!r.ok) {
			// Something moved on since: show the dates as they are now.
			if (r.data.stale) await look();
			return void (error = r.message);
		}
		saidWithUndo(r, 'undoChange', { id: String(r.data.undo) });
		ondone();
	}
	const changing = $derived(preview?.dates.filter((d) => d.changes.length) ?? []);
	const keeping = $derived(preview?.dates.filter((d) => d.keeps.length) ?? []);
	const staying = $derived(preview?.dates.filter((d) => d.stays.length) ?? []);
	const dayOf = (d: ChangePreview['dates'][number]) =>
		d.label ? `${dayDate(d.date)}, ${d.label}` : dayDate(d.date);
	const serviceWords = (x: ChangeSource) =>
		x.rowId && x.times[0] ? `${x.name}, ${clockWords(x.times[0])}` : x.name;
</script>

{#if problem}
	<LoadProblem words={problem} retry={load} />
{:else if !data}
	<Skeleton lines={6} delay={0} label="Getting this ready" />
{:else if !s}
	<p class="quiet">There is no service on this date to change.</p>
{:else if preview}
	<div class="step">
		<h3 bind:this={heading} tabindex="-1">{previewWords(preview)}</h3>
		<ul>
			{#each preview.words as w (w)}<li>{w}</li>{/each}
		</ul>
		{#each preview.notes as n (n)}<p class="note">{n}</p>{/each}
		{#if changing.length}
			<section>
				<h4>These change</h4>
				<ul class="dates">
					{#each changing as d (d.id)}
						<li><b>{dayOf(d)}</b><span>{d.changes.join('; ')}</span></li>
					{/each}
				</ul>
			</section>
		{/if}
		{#if keeping.length}
			<section>
				<h4>These were set by hand and stay</h4>
				<ul class="dates">
					{#each keeping as d (d.id)}
						<li><b>{dayOf(d)}</b><span>{d.keeps.join('; ')}</span></li>
					{/each}
				</ul>
			</section>
		{/if}
		{#if keeping.length || includeChanged}
			<Field
				type="checkbox"
				id="ch-all"
				label="Change the ones set by hand too"
				bind:checked={() => includeChanged, (v) => ((includeChanged = v), void look())}
			/>
		{/if}
		{#if staying.length}
			<section>
				<h4>Nobody is taken off</h4>
				<ul class="dates">
					{#each staying as d (d.id)}
						<li>
							<b>{dayOf(d)}</b>
							<span>{d.stays.join(', ')} {d.stays.length === 1 ? 'stays' : 'stay'} on</span>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>
	<PanelFoot note="Nobody is told by this. Earlier dates stay as they were.">
		{#if error}<p class="err line" role="alert">{error}</p>{/if}
		<Button
			variant="quiet"
			onclick={() => {
				preview = null;
				includeChanged = false;
				error = '';
			}}
		>
			Back
		</Button>
		<Button busy={busy === 'save'} busyLabel="Saving" disabled={busy !== ''} onclick={save}>
			Save {plural(changing.length, 'date')}
		</Button>
	</PanelFoot>
{:else}
	<form
		id="ch-form"
		onsubmit={(e) => {
			e.preventDefault();
			look();
		}}
	>
		{#if data.onDate.length > 1}
			<Field
				label="Which service"
				id="ch-service"
				type="select"
				bind:value={
					() => key,
					(v) => {
						const next = data?.onDate.find((x) => x.key === v);
						if (next) open(next);
					}
				}
				options={data.onDate.map((x) => ({ value: x.key, label: serviceWords(x) }))}
			/>
		{/if}
		<Field label="Starts at" id="ch-time" type="time" bind:value={time} />
		<Field
			label="Place"
			id="ch-place"
			type="select"
			bind:value={place}
			options={[
				...placeOptions(activePlaces(), s.rowId ? 'The usual place' : 'No place set'),
				...(s.rowId ? [{ value: 'other', label: 'Somewhere else' }] : [])
			]}
		/>
		{#if place === 'other'}
			<Field label="Where is it?" id="ch-other" maxlength={40} bind:value={placeOther} />
		{/if}
		{#if s.counted}<CountRows teams={data.teams} bind:counts />{/if}
		{#if s.goesOn}
			<FieldGroup label="Which dates">
				<Segmented
					name="ch-scope"
					legend="Which dates"
					bind:value={scope}
					options={[
						{ value: 'date', label: 'Just this date' },
						{ value: 'later', label: 'From now on' }
					]}
				/>
			</FieldGroup>
		{/if}
	</form>
	<PanelFoot note="You see what changes before anything is saved.">
		{#if error}<p class="err line" role="alert">{error}</p>{/if}
		<Button type="submit" form="ch-form" full busy={busy === 'look'} busyLabel="Looking">
			See what changes
		</Button>
	</PanelFoot>
{/if}

<style>
	form,
	.step,
	section {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	section {
		gap: var(--s-1);
	}
	h3,
	h4,
	p,
	ul {
		margin: 0;
	}
	h3 {
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
	}
	h3:focus {
		outline: none;
	}
	h4 {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	ul {
		padding: 0;
		list-style: none;
	}
	.dates li {
		display: grid;
		gap: var(--s-h);
		padding-block: var(--s-2);
		border-bottom: 1px solid var(--ln);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
	.dates b {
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
