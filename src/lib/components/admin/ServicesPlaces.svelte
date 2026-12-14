<script lang="ts">
	// The two groups of Rota setup every team shares (DESIGN.md "Rota setup"): the services (name,
	// usual place, livestream, with their times shown) and the places. A change opens one side
	// sheet with one Save; moving a place is an up or down button, never drag alone. A place is
	// never deleted: "Stop using" folds it under "No longer used", with "Bring back".
	import { enhance } from '$app/forms';
	import { expand } from '#lib/motion.js';
	import {
		Button,
		Field,
		FieldGroup,
		Hidden,
		IconButton,
		SettingsGroup,
		Sheet,
		SplitList,
		SplitRow,
		Switch
	} from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import type { Catalog, Place, ServiceType } from '#lib/catalog.js';
	import type { Setup } from '#lib/rota-types.js';

	let {
		setup,
		catalog,
		canShare,
		canTimes,
		ontimes
	}: {
		setup: Setup;
		catalog: Catalog;
		/** Services and places (services.edit). */
		canShare: boolean;
		/** Times and the swap date (setup.edit): their sheet lives in RotaSetup. */
		canTimes: boolean;
		ontimes: () => void;
	} = $props();

	const inUse = $derived(catalog.places.filter((p) => !p.retired));
	const retired = $derived(catalog.places.filter((p) => p.retired));
	const nameOfPlace = (id: string) => catalog.places.find((p) => p.id === id)?.name ?? '';
	const meetsAt = (id: string) => catalog.types.filter((t) => t.placeId === id).map((t) => t.name);

	function times(t: ServiceType) {
		const code = t.key === 'trad' ? 'Traditional' : 'Contemporary';
		const s = setup.services.find((x) => x.key === code || (!x.key && x.name === t.name));
		if (!s) return 'No time set.';
		return s.before === s.after || !s.after
			? `${s.before || 'No time set'}, before and after the swap.`
			: `${s.before || 'No time'} before the swap, ${s.after} after it.`;
	}
	const about = (t: ServiceType) =>
		[nameOfPlace(t.placeId) || 'No place set', t.streamed ? 'Livestreamed' : 'Not streamed'].join(
			', '
		);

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

	// One service's sheet. `version` is what was opened: a change made meanwhile is refused.
	let svcOpen = $state(false);
	let svc = $state({ key: '', version: 0, was: '', name: '', place: '', streamed: false });
	let svcWas = $state('');
	const svcNow = $derived(JSON.stringify([svc.name, svc.place, svc.streamed]));
	function editService(t: ServiceType) {
		svc = {
			key: t.key,
			version: t.version,
			was: t.name,
			name: t.name,
			place: t.placeId,
			streamed: t.streamed
		};
		svcWas = JSON.stringify([t.name, t.placeId, t.streamed]);
		problem = null;
		svcOpen = true;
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

<SettingsGroup
	id="services"
	title="Sunday services"
	sem="services"
	tour="setup-services"
	help="Each service's name, place and times. Every screen and email uses them."
>
	{#snippet action()}
		{#if canTimes}
			<Button variant="secondary" size="sm" icon="clock" onclick={ontimes}>Times</Button>
		{/if}
	{/snippet}
	<SplitList flush label="Sunday services">
		{#each catalog.types as t (t.key)}
			<SplitRow term={t.name} sub={about(t)}>
				{times(t)}
				{#snippet end()}
					{#if canShare}
						<IconButton icon="edit" label="Change {t.name}" onclick={() => editService(t)} />
					{/if}
				{/snippet}
			</SplitRow>
		{/each}
	</SplitList>
</SettingsGroup>

<SettingsGroup
	id="places"
	title="Places"
	sem="places"
	state={String(inUse.length)}
	help="The rooms services, special services and kit can be in."
>
	{#snippet action()}
		{#if canShare}
			<Button variant="secondary" size="sm" icon="plus" onclick={() => editPlace()}>
				Add a place
			</Button>
		{/if}
	{/snippet}
	{#if problem && !svcOpen && !placeOpen}<Notice bad>{problem.message}</Notice>{/if}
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
	<Sheet
		bind:open={svcOpen}
		title="Change {svc.was}"
		subtitle="Nobody is emailed."
		side="right"
		size="tall"
		dirty={svcNow !== svcWas}
		note={busy ? 'Saving' : svcNow === svcWas ? 'Change something first.' : 'Ready to save.'}
	>
		<form
			id="svc-form"
			method="POST"
			action="?/service"
			use:enhance={send(() => (svcOpen = false))}
		>
			<Hidden fields={{ key: svc.key, version: String(svc.version) }} />
			{#if problem && !problem.field}<Notice bad>{problem.message}</Notice>{/if}
			<FieldGroup label="The service">
				<Field
					label="Name"
					id="svc-name"
					name="name"
					maxlength={30}
					bind:value={svc.name}
					error={err('name')}
					hint="Past rotas show the new name too."
				/>
				<Field
					label="Usual place"
					id="svc-place"
					name="place"
					type="select"
					options={[
						{ value: '', label: 'No place set' },
						...catalog.places
							.filter((p) => !p.retired || p.id === svc.place)
							.map((p) => ({ value: p.id, label: p.name }))
					]}
					bind:value={svc.place}
				/>
				<div class="live">
					<span>Livestreamed</span>
					<Switch box name="streamed" label="Livestreamed" bind:checked={svc.streamed} />
				</div>
			</FieldGroup>
		</form>
		{#snippet footer()}
			<Button type="button" variant="secondary" onclick={() => (svcOpen = false)}>Cancel</Button>
			<Button
				type="submit"
				form="svc-form"
				disabled={svcNow === svcWas}
				{busy}
				busyLabel="Saving"
				icon="check"
			>
				Save
			</Button>
		{/snippet}
	</Sheet>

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
	.live {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-4);
		min-height: var(--icon-btn);
	}
	.quiet {
		margin: var(--s-3) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
