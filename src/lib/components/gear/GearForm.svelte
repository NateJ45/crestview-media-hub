<script lang="ts">
	// The coordinators' add and edit form for one item, inside a Sheet. There are on purpose no
	// boxes for serial numbers, passwords, network addresses or prices, and the form says so.
	import { enhance } from '$app/forms';
	import { showFirstProblem } from '#lib/forms/first-problem.js';
	import { Button, Field, IconButton, Sheet } from '#lib/components/ui/index.js';
	import type { GearPort } from '#lib/gear-map.js';
	import PortsEditor from './PortsEditor.svelte';
	import LinksEditor from './LinksEditor.svelte';
	import {
		GEAR_JOB_WORDS,
		GEAR_JOBS,
		GEAR_KIND_WORDS,
		GEAR_KINDS,
		GEAR_LIMITS,
		GEAR_STATE_WORDS,
		GEAR_STATES,
		PANEL_IDS,
		type GearItemPrivate,
		type GearLink,
		type GearProblems
	} from '#lib/gear.js';
	import { placeNames } from '#lib/catalog.js';
	import { panelById } from '#lib/panels/index.js';

	let {
		open = $bindable(false),
		item,
		guides,
		library = [],
		ports = [],
		portsStamp = '',
		copyFrom = [],
		onsaved
	}: {
		open?: boolean;
		/** null = a new item. */
		item: GearItemPrivate | null;
		guides: { slug: string; title: string }[];
		/** Library pictures to pick the photo from. */
		library?: { id: string; name: string; alt: string }[];
		/** This item's ports, the stamp they were loaded at, and other items' ports to copy from. */
		ports?: GearPort[];
		portsStamp?: string;
		copyFrom?: { id: string; name: string; ports: GearPort[] }[];
		onsaved: (message: string) => void;
	} = $props();

	let name = $state('');
	let kind = $state('mic');
	let job = $state('');
	let room = $state('');
	let purpose = $state('');
	let gearState = $state('working');
	let notes = $state('');
	let photo = $state('');
	let year = $state('');
	let model = $state('');
	let panel = $state('');
	let linkList = $state<GearLink[]>([]);
	let linked = $state<string[]>([]);
	let adding = $state('');
	let busy = $state(false);
	let portList = $state<GearPort[]>([]);
	let problems = $state<GearProblems & { ports?: string }>({});

	$effect(() => {
		if (!open) return;
		name = item?.name ?? '';
		kind = item?.kind ?? 'mic';
		job = item?.job ?? '';
		room = item?.room ?? '';
		purpose = item?.purpose ?? '';
		gearState = item?.state ?? 'working';
		notes = item?.notes ?? '';
		photo = item?.photo ?? '';
		model = item?.model ?? '';
		panel = item?.panel ?? '';
		linkList = (item?.links ?? []).map((l) => ({ ...l }));
		year = item?.installedYear ? String(item.installedYear) : '';
		linked = [...(item?.guides ?? [])];
		portList = ports.map((p) => ({ ...p }));
		problems = {};
	});

	const titleOf = (slug: string) => guides.find((g) => g.slug === slug)?.title ?? slug;
	const options = (list: readonly string[], words: Record<string, string>) =>
		list.map((v) => ({ value: v, label: words[v] }));

	function addGuide() {
		if (adding && !linked.includes(adding)) linked = [...linked, adding];
		adding = '';
	}
</script>

<Sheet bind:open title={item ? `Edit ${item.name}` : 'Add gear'} side="right">
	<form
		method="post"
		action="?/save"
		novalidate
		use:enhance={() => {
			busy = true;
			return async ({ result, update, formElement }) => {
				busy = false;
				if (result.type === 'failure') {
					problems = (result.data?.problems ?? {}) as GearProblems & { ports?: string };
					await showFirstProblem(formElement);
					return;
				}
				await update({ reset: false });
				if (result.type === 'success') {
					open = false;
					onsaved(String(result.data?.message ?? 'Saved.'));
				}
			};
		}}
	>
		<input type="hidden" name="id" value={item?.id ?? ''} />
		<Field
			label="Name"
			id="gear-name"
			name="name"
			maxlength={GEAR_LIMITS.name}
			placeholder="For example: Handheld mic 2"
			error={problems.name}
			bind:value={name}
		/>
		<div class="two">
			<Field
				label="Kind"
				id="gear-kind"
				name="kind"
				type="select"
				options={options(GEAR_KINDS, GEAR_KIND_WORDS)}
				error={problems.kind}
				bind:value={kind}
			/>
			<Field
				label="Which job uses it?"
				id="gear-job"
				name="job"
				type="select"
				options={[{ value: '', label: 'Any job' }, ...options(GEAR_JOBS, GEAR_JOB_WORDS)]}
				error={problems.job}
				bind:value={job}
			/>
			<Field
				label="Room"
				id="gear-room"
				name="room"
				list="gear-rooms"
				maxlength={GEAR_LIMITS.room}
				error={problems.room}
				bind:value={room}
			/>
			<Field
				label="State"
				id="gear-state"
				name="state"
				type="select"
				options={options(GEAR_STATES, GEAR_STATE_WORDS)}
				error={problems.state}
				bind:value={gearState}
			/>
		</div>
		<datalist id="gear-rooms">
			{#each placeNames() as r (r)}<option value={r}></option>{/each}
		</datalist>
		<Field
			label="What is it for?"
			id="gear-purpose"
			name="purpose"
			type="textarea"
			rows={3}
			maxlength={GEAR_LIMITS.purpose}
			hint="A sentence or two, in the words you would say to a new person."
			error={problems.purpose}
			bind:value={purpose}
		/>

		<div class="guides">
			<Field
				label="Guides"
				id="gear-guide"
				type="select"
				options={[
					{ value: '', label: linked.length ? 'Add another guide' : 'Pick a guide to link' },
					...guides
						.filter((g) => !linked.includes(g.slug))
						.map((g) => ({ value: g.slug, label: g.title }))
				]}
				error={problems.guides}
				bind:value={adding}
				onchange={addGuide}
			/>
			{#if linked.length}
				<ul>
					{#each linked as slug (slug)}
						<li>
							<input type="hidden" name="guides" value={slug} />
							<span>{titleOf(slug)}</span>
							<IconButton
								icon="close"
								label="Unlink {titleOf(slug)}"
								onclick={() => (linked = linked.filter((s) => s !== slug))}
							/>
						</li>
					{/each}
				</ul>
			{/if}
		</div>

		<Field
			label="Photo"
			id="gear-photo"
			name="photo"
			type="select"
			options={[
				{ value: '', label: 'No photo (shows the kind of thing)' },
				...library.map((m) => ({ value: `media:${m.id}`, label: m.alt || m.name })),
				...(photo && !library.some((m) => `media:${m.id}` === photo)
					? [{ value: photo, label: 'Current photo' }]
					: [])
			]}
			hint="From the media library. Show the equipment, never people. Add pictures in Media first."
			error={problems.photo}
			bind:value={photo}
		/>

		<Field
			label="Make and model"
			id="gear-model"
			name="model"
			optional
			maxlength={GEAR_LIMITS.model}
			placeholder="For example: ATEM SDI Pro ISO"
			hint="Words only, never a serial number."
			error={problems.model}
			bind:value={model}
		/>
		<Field
			label="Panel trainer"
			id="gear-panel"
			name="panel"
			type="select"
			options={[
				{ value: '', label: 'None' },
				...PANEL_IDS.map((p) => ({ value: p, label: panelById(p)?.name ?? p })),
				...(panel && !(PANEL_IDS as readonly string[]).includes(panel)
					? [{ value: panel, label: panel }]
					: [])
			]}
			hint="Shows a Learn the controls button on its page."
			error={problems.panel}
			bind:value={panel}
		/>
		<LinksEditor bind:links={linkList} error={problems.links} />
		<input type="hidden" name="links" value={JSON.stringify(linkList)} />

		<PortsEditor
			bind:ports={portList}
			copyFrom={copyFrom.filter((c) => c.id !== item?.id)}
			error={problems.ports}
		/>
		<input type="hidden" name="ports" value={JSON.stringify(portList)} />
		<input type="hidden" name="portsStamp" value={portsStamp} />

		<Field
			label="Year installed"
			id="gear-year"
			name="installedYear"
			type="number"
			optional
			hint="A year only, such as 2021. It helps decide what is worth replacing."
			error={problems.installedYear}
			bind:value={year}
		/>

		<Field
			label="Leader notes"
			id="gear-notes"
			name="notes"
			type="textarea"
			rows={3}
			maxlength={GEAR_LIMITS.notes}
			hint="Only leaders see these."
			error={problems.notes}
			bind:value={notes}
		/>
		<p class="never">
			Do not put serial numbers, passwords, network or IP addresses, or prices in the hub. They do
			not belong here, not even in the notes.
		</p>
		<Button type="submit" size="lg" full {busy}>{item ? 'Save changes' : 'Add it'}</Button>
	</form>
</Sheet>

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
	}
	.two {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
		gap: var(--s-3);
	}
	.guides {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
	}
	ul {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		padding-left: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		overflow-wrap: anywhere;
	}
	.never {
		margin: 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--warnbg);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
</style>
