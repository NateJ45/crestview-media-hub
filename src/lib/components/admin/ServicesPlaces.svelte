<script lang="ts">
	// The two groups of Rota setup every team shares (DESIGN.md "Rota setup"): the service types
	// (a row each; it opens `ServiceTypeSheet`) and the places. A change opens one side sheet with
	// one Save; moving a place is an up or down button, never drag alone. A place is
	// never deleted: "Stop using" folds it under "No longer used", with "Bring back".
	import { byServiceTime } from '#lib/service-sort.js';
	import { enhance } from '$app/forms';
	import { expand } from '#lib/motion.js';
	import {
		Button,
		Field,
		FieldGroup,
		Hidden,
		IconButton,
		ListRow,
		SettingsGroup,
		Sheet,
		SplitList,
		SplitRow
	} from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		needOf,
		serviceIdOf,
		type Catalog,
		type Place,
		type ServiceKey,
		type ServiceType,
		valueOn
	} from '#lib/catalog.js';
	import type { DatedRow } from '#lib/date-changes.js';
	import type { Setup } from '#lib/rota-types.js';
	import { serviceTime, timeWords } from '#lib/team.js';
	import { ruleWords } from '#lib/repeat-rule.js';
	import AddServiceSheet from './AddServiceSheet.svelte';
	import ServiceTypeSheet from './ServiceTypeSheet.svelte';

	let {
		setup,
		catalog,
		canShare,
		mine,
		bandWords,
		canTimes,
		ontimes,
		coming
	}: {
		setup: Setup;
		catalog: Catalog;
		/** Services and places (services.edit). */
		canShare: boolean;
		/** Which teams' job numbers this person changes. */
		mine: Record<'av' | 'creative' | 'worship', boolean>;
		/** The band's usual call time and rehearsal words, by service type. */
		bandWords?: Record<string, { callTime: string; rehearsal: string }>;
		/** Times and the swap date (setup.edit): their sheet lives in RotaSetup. */
		canTimes: boolean;
		ontimes: () => void;
		/** The ordinary dates on the rota from today, each with its seats. */
		coming: DatedRow[];
	} = $props();

	const inUse = $derived(catalog.places.filter((p) => !p.retired));
	const retired = $derived(catalog.places.filter((p) => p.retired));
	const nameOfPlace = (id: string) => catalog.places.find((p) => p.id === id)?.name ?? '';
	/** A service's usual place on the next Sunday (a change may have started). */
	const placeOf = (t: ServiceType) => valueOn(catalog, t.key, 'place', nextSunday) ?? t.placeId;
	/** The services, earliest first. */
	const types = $derived(
		catalog.types.toSorted((a, b) => byServiceTime()(serviceIdOf(a.key), serviceIdOf(b.key)))
	);
	const meetsAt = (id: string) => types.filter((t) => placeOf(t) === id).map((t) => t.name);

	const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
	const nextSunday = (() => {
		const d = new Date(`${today}T12:00:00Z`);
		d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7));
		return d.toISOString().slice(0, 10);
	})();
	/** "Sundays 11:00 in the Middle Sanctuary. Livestreamed." as the next Sunday has it. */
	function about(t: ServiceType) {
		const raw = serviceTime(setup, serviceIdOf(t.key), nextSunday) || t.time;
		const time = (raw && t.time ? timeWords(raw) : raw) || 'at no set time';
		const room = nameOfPlace(placeOf(t));
		const where = room ? ` in the ${room}` : ', no place set';
		const often =
			t.repeat && t.repeat !== 'weekly' && t.repeatFrom
				? `${ruleWords(t.repeat, t.repeatFrom)},`
				: 'Sundays';
		return `${often} ${time}${where}. ${t.streamed ? 'Livestreamed.' : 'Not livestreamed.'}`;
	}
	/** "4 jobs, 4 people": what a new date of this type asks for. */
	function needs(t: ServiceType) {
		const counts = catalog.jobs
			.filter((j) => !j.retired && !j.dayWide)
			.map((j) => needOf(catalog.typeJobs, t.key, j.key))
			.filter(Boolean);
		const people = counts.reduce((a, b) => a + b, 0);
		return `${counts.length} ${counts.length === 1 ? 'job' : 'jobs'}, ${people} ${people === 1 ? 'person' : 'people'}`;
	}

	let showOld = $state(false);
	let problem = $state<{ field?: string; message: string } | null>(null);
	let busy = $state(false);
	const err = (f: string) => (problem?.field === f ? problem.message : null);

	/** Both sheets and the row buttons post the same way. */
	function send(done: () => void) {
		return () => {
			busy = true;
			problem = null;
			return async ({
				update,
				result
			}: {
				update: (o: { reset: boolean }) => Promise<void>;
				result: { type: string; data?: unknown };
			}) => {
				await update({ reset: false });
				if (result.type === 'success') done();
				if (result.type === 'failure') {
					const d = result.data as { field?: string; message?: string };
					problem = { field: d.field, message: d.message ?? 'Could not save.' };
				}
				busy = false;
			};
		};
	}

	const running = $derived(types.filter((t) => !t.retired));
	const stopped = $derived(types.filter((t) => t.retired));
	let addOpen = $state(false);

	// One service type's sheet (its own component).
	let typeOpen = $state(false);
	let typeKey = $state<ServiceKey>('trad');
	function editType(t: ServiceType) {
		typeKey = t.key;
		typeOpen = true;
	}

	// One place's sheet: a new one, or a rename with Retire beside it.
	let placeOpen = $state(false);
	let place = $state<{ id: string; was: string; name: string }>({ id: '', was: '', name: '' });
	function editPlace(p?: Place) {
		place = { id: p?.id ?? '', was: p?.name ?? '', name: p?.name ?? '' };
		problem = null;
		placeOpen = true;
	}
</script>

<SettingsGroup id="services" title="Service types" sem="services" tour="setup-services" pad="rows">
	{#snippet action()}
		<div class="acts">
			{#if canTimes}
				<Button variant="secondary" size="sm" icon="clock" onclick={ontimes}>Times</Button>
			{/if}
			{#if canShare && (mine.av || mine.creative)}
				<Button variant="secondary" size="sm" icon="plus" onclick={() => (addOpen = true)}>
					Add
				</Button>
			{/if}
		</div>
	{/snippet}
	{#if problem && !placeOpen}<Notice bad>{problem.message}</Notice>{/if}
	<ul class="ui-list">
		{#each running as t (t.key)}
			<ListRow
				title={t.name}
				meta={about(t)}
				metaLines="all"
				onclick={canShare ? () => editType(t) : undefined}
			>
				{#snippet trailing()}
					<span class="quiet">{needs(t)}</span>
				{/snippet}
			</ListRow>
		{/each}
	</ul>
	{#if stopped.length}
		<SplitList flush label="Services no longer running">
			{#each stopped as t (t.key)}
				<SplitRow term={t.name} sub="Stopped. Past Sundays still show it.">
					{#snippet end()}
						{#if canShare}
							<form method="POST" action="?/serviceState" use:enhance={send(() => {})}>
								<Hidden fields={{ key: t.key, op: 'start', name: t.name }} />
								<Button type="submit" variant="secondary" size="sm" disabled={busy}>
									Bring back
								</Button>
							</form>
						{/if}
					{/snippet}
				</SplitRow>
			{/each}
		</SplitList>
	{/if}
</SettingsGroup>

<SettingsGroup id="places" title="Places" sem="places" state={String(inUse.length)}>
	{#snippet action()}
		{#if canShare}
			<Button variant="secondary" size="sm" icon="plus" onclick={() => editPlace()}>
				Add a place
			</Button>
		{/if}
	{/snippet}
	<SplitList flush label="Places">
		{#each inUse as p, i (p.id)}
			<SplitRow term={p.name} sub={meetsAt(p.id).join(' and ') || undefined}>
				{#snippet end()}
					{#if canShare}
						<form method="POST" action="?/place" class="acts" use:enhance={send(() => {})}>
							<Hidden fields={{ id: p.id }} />
							<IconButton
								icon="arrow-up"
								label="Move {p.name} up"
								type="submit"
								name="op"
								value="up"
								disabled={busy || i === 0}
							/>
							<IconButton
								icon="arrow-down"
								label="Move {p.name} down"
								type="submit"
								name="op"
								value="down"
								disabled={busy || i === inUse.length - 1}
							/>
							<IconButton icon="edit" label="Change {p.name}" onclick={() => editPlace(p)} />
						</form>
					{/if}
				{/snippet}
			</SplitRow>
		{/each}
	</SplitList>
	{#if retired.length}
		<div class="old">
			<Button
				type="button"
				variant="secondary"
				size="sm"
				aria-expanded={showOld}
				onclick={() => (showOld = !showOld)}
			>
				No longer used ({retired.length})
			</Button>
		</div>
		{#if showOld}
			<div transition:expand>
				<SplitList flush label="Places no longer used">
					{#each retired as p (p.id)}
						<SplitRow term={p.name} sub="Older entries still show it.">
							{#snippet end()}
								{#if canShare}
									<form method="POST" action="?/place" use:enhance={send(() => {})}>
										<Hidden fields={{ id: p.id, op: 'restore', name: p.name }} />
										<Button type="submit" variant="secondary" size="sm" disabled={busy}>
											Bring back
										</Button>
									</form>
								{/if}
							{/snippet}
						</SplitRow>
					{/each}
				</SplitList>
			</div>
		{/if}
	{/if}
</SettingsGroup>

{#if canShare}
	<ServiceTypeSheet
		bind:open={typeOpen}
		type={typeKey}
		{catalog}
		{canShare}
		{mine}
		{setup}
		{coming}
		{bandWords}
	/>
	<AddServiceSheet bind:open={addOpen} {catalog} {mine} />

	<Sheet
		bind:open={placeOpen}
		title={place.id ? `Change ${place.was}` : 'Add a place'}
		subtitle={place.id ? 'A new name shows everywhere the place does.' : undefined}
		side="right"
		size="tall"
		dirty={place.name !== place.was}
		note={busy ? 'Saving' : place.name.trim() ? 'Nobody is emailed.' : 'Give it a name.'}
	>
		<form
			id="place-form"
			method="POST"
			action="?/place"
			use:enhance={send(() => (placeOpen = false))}
		>
			<Hidden fields={{ id: place.id, expected: place.was, op: place.id ? 'rename' : 'add' }} />
			{#if problem && !problem.field}<Notice bad>{problem.message}</Notice>{/if}
			<FieldGroup label="The place">
				<Field
					label="Name"
					id="place-name"
					name="name"
					maxlength={40}
					bind:value={place.name}
					error={err('name')}
					hint="Like Fellowship Hall."
				/>
			</FieldGroup>
		</form>
		{#if place.id}
			<form method="POST" action="?/place" use:enhance={send(() => (placeOpen = false))}>
				<Hidden fields={{ id: place.id, op: 'retire', name: place.was }} />
				<Button type="submit" variant="secondary" disabled={busy || meetsAt(place.id).length > 0}>
					Stop using this place
				</Button>
				<p class="quiet">
					{meetsAt(place.id).length
						? `${meetsAt(place.id).join(' and ')} meets here, so give it another place first.`
						: 'It leaves the pickers and stays on everything that already has it.'}
				</p>
			</form>
		{/if}
		{#snippet footer()}
			<Button type="button" variant="secondary" onclick={() => (placeOpen = false)}>Cancel</Button>
			<Button
				type="submit"
				form="place-form"
				disabled={!place.name.trim() || place.name === place.was}
				{busy}
				busyLabel="Saving"
				icon="check"
			>
				{place.id ? 'Save' : 'Add it'}
			</Button>
		{/snippet}
	</Sheet>
{/if}

<style>
	.old {
		padding: var(--s-3) var(--s-4);
	}
	.acts {
		display: flex;
		gap: var(--s-1);
	}
	span.quiet {
		margin: 0;
	}
	.quiet {
		margin: var(--s-3) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
