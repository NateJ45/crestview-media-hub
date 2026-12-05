<script lang="ts">
	// The shots map editor (docs/REFERENCE.md "Shot spots", `shoots.manage`): add spots and keep-clear areas,
	// drag them into place (or move them with the arrow keys and the Move buttons, WCAG 2.5.7),
	// and fill in what makes each one useful. Save sends the whole map and every spot's details
	// at once, guarded by the copy the page loaded. Sample pictures come from the library and only
	// cleared ones are offered; the server checks again.
	import { onMount, untrack, type Snippet } from 'svelte';
	import { enhance } from '$app/forms';
	import { beforeNavigate } from '$app/navigation';
	import ShotCanvas from './ShotCanvas.svelte';
	import { Button, Card, Field, Hidden, Segmented, Sheet } from '#lib/components/ui/index.js';
	import type { Action } from '#lib/components/ui/action.js';
	import { GRID, MAP_LIMITS, snap, type MapInput } from '#lib/gear-map.js';
	import { moveBoxTo, nudgeBox, removeBox, setBoxLabel } from '#lib/gear-map-edit.js';
	import {
		addSpotBox,
		defaultSpot,
		sizeBox,
		SPOT_JOB_WORDS,
		SPOT_JOBS,
		SPOT_LIMITS,
		SPOT_TAG_WORDS,
		SPOT_TAGS,
		type SpotDetails,
		type SpotTag,
		type SpotType
	} from '#lib/shot-spots.js';
	import type { SamplePhoto, ShotMap } from '#lib/server/shot-spots.js';
	import { toast } from '#lib/toast.svelte.js';

	let {
		map,
		rooms,
		taken,
		picker,
		problem = null,
		spotProblems = {},
		mapProblems = {},
		header
	}: {
		map: ShotMap;
		rooms: string[];
		/** Rooms that already have a spot map. */
		taken: string[];
		picker: SamplePhoto[];
		problem?: string | null;
		spotProblems?: Record<string, string>;
		mapProblems?: Record<string, string>;
		/** The page's header, handed the Save action: a filled button there from 640px, docked by
		 *  the thumb on a phone, so no bar sits over the map. */
		header?: Snippet<[Action]>;
	} = $props();

	const fromMap = (): MapInput => ({
		name: map.name,
		room: map.room,
		kind: 'shots',
		width: map.width,
		height: map.height,
		boxes: map.boxes.map((b) => ({ ...b, gearId: '', status: 'installed' as const })),
		lines: []
	});
	let draft = $state<MapInput>(untrack(fromMap));
	let spots = $state<Record<string, SpotDetails>>(untrack(() => ({ ...map.spots })));
	let expected = $state(untrack(() => map.updatedAt));
	let saved = $state(untrack(() => JSON.stringify([fromMap(), map.spots])));
	let past = $state<{ d: MapInput; s: Record<string, SpotDetails> }[]>([]);
	let picked = $state<string | null>(null);
	let newName = $state('');
	let busy = $state(false);
	// From 1024px the inspector is a column beside the map; below it, a sheet a tap opens.
	let wide = $state(false);
	let inspecting = $state(false);
	onMount(() => {
		const mq = window.matchMedia('(min-width: 1024px)');
		const set = () => (wide = mq.matches);
		set();
		mq.addEventListener('change', set);
		return () => mq.removeEventListener('change', set);
	});
	let canvas = $state<ReturnType<typeof ShotCanvas>>();

	const dirty = $derived(JSON.stringify([draft, spots]) !== saved);
	beforeNavigate((nav) => {
		if (dirty && !busy && !confirm('Leave without saving? Your changes to this map will be lost.'))
			nav.cancel();
	});

	const snapshot = () => ({
		d: $state.snapshot(draft) as MapInput,
		s: $state.snapshot(spots) as Record<string, SpotDetails>
	});
	function remember() {
		past = [...past.slice(-59), snapshot()];
	}
	function undo() {
		const last = past.at(-1);
		if (!last) return;
		past = past.slice(0, -1);
		draft = last.d;
		spots = last.s;
		if (picked && !draft.boxes.some((b) => b.id === picked)) picked = null;
	}
	function add(type: SpotType) {
		const name = newName.trim() || (type === 'keep-clear' ? 'Keep clear' : 'New spot');
		const r = addSpotBox(draft, type, name);
		if (!r) return;
		remember();
		draft = r.draft;
		spots = { ...spots, [r.id]: { ...defaultSpot(type), note: type === 'keep-clear' ? '' : '' } };
		picked = r.id;
		newName = '';
		inspecting = true;
	}
	const box = $derived(draft.boxes.find((b) => b.id === picked) ?? null);
	const spot = $derived(picked ? (spots[picked] ?? defaultSpot()) : null);
	function edit(change: Partial<SpotDetails>) {
		if (!picked) return;
		spots = { ...spots, [picked]: { ...(spots[picked] ?? defaultSpot()), ...change } };
	}
	function setType(type: SpotType) {
		if (!picked || spot?.type === type) return;
		remember();
		edit(
			type === 'keep-clear' ? { ...defaultSpot('keep-clear'), note: spot?.note ?? '' } : { type }
		);
	}
	function toggleTag(t: SpotTag) {
		if (!spot) return;
		edit({ tags: spot.tags.includes(t) ? spot.tags.filter((x) => x !== t) : [...spot.tags, t] });
	}
	function toggleSample(id: string) {
		if (!spot) return;
		if (spot.samples.includes(id)) edit({ samples: spot.samples.filter((x) => x !== id) });
		else if (spot.samples.length < SPOT_LIMITS.samples) edit({ samples: [...spot.samples, id] });
	}
	function nudge(dx: number, dy: number) {
		if (!picked) return;
		remember();
		draft = nudgeBox(draft, picked, dx, dy);
	}
	function size(dw: number, dh: number) {
		if (!picked) return;
		remember();
		draft = sizeBox(draft, picked, dw, dh);
	}
	function remove() {
		if (!picked) return;
		remember();
		draft = removeBox(draft, picked);
		const { [picked]: _gone, ...rest } = spots;
		spots = rest;
		picked = null;
		inspecting = false;
	}

	// Dragging
	let drag: { id: string; sx: number; sy: number; x0: number; y0: number; moved: boolean } | null =
		null;
	function down(e: PointerEvent, b: { id: string; x: number; y: number }) {
		if (e.button) return;
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
		drag = { id: b.id, sx: e.clientX, sy: e.clientY, x0: b.x, y0: b.y, moved: false };
	}
	function move(e: PointerEvent) {
		if (!drag) return;
		const k = canvas?.pixelsPerUnit() || 1;
		const dx = (e.clientX - drag.sx) / k;
		const dy = (e.clientY - drag.sy) / k;
		if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4 / k) return;
		if (!drag.moved) {
			remember();
			drag.moved = true;
			picked = drag.id;
		}
		draft = moveBoxTo(draft, drag.id, drag.x0 + dx, drag.y0 + dy);
	}
	function key(e: KeyboardEvent, b: { id: string }) {
		const dirs: Record<string, [number, number]> = {
			ArrowLeft: [-1, 0],
			ArrowRight: [1, 0],
			ArrowUp: [0, -1],
			ArrowDown: [0, 1]
		};
		const d = dirs[e.key];
		if (!d) return;
		e.preventDefault();
		picked = b.id;
		nudge(d[0] * (e.shiftKey ? 5 : 1), d[1] * (e.shiftKey ? 5 : 1));
	}

	// A press that ended a drag is not a pick: the sheet opens only on a plain tap.
	let dragged = false;
	function up() {
		dragged = !!drag?.moved;
		drag = null;
	}
	function pick(id: string) {
		picked = id;
		if (!dragged) inspecting = true;
		dragged = false;
	}

	const roomTaken = $derived(!map.id && taken.includes(draft.room.trim()));
	const sizeProblem = $derived(
		mapProblems.size ??
			(draft.width < MAP_LIMITS.minSize || draft.height < MAP_LIMITS.minSize ? 'Too small.' : null)
	);
	const saveAction = $derived<Action>({
		label: map.id ? 'Save the map' : 'Save the new map',
		type: 'submit',
		form: 'spot-save',
		busy,
		busyLabel: 'Saving',
		disabled: !dirty || roomTaken || !draft.name.trim() || !draft.room.trim(),
		disabledReason: dirty ? 'Give the map a name and a free room first.' : 'Nothing to save yet.'
	});
	const typeOptions = [
		{ value: 'spot', label: 'Spot' },
		{ value: 'keep-clear', label: 'Keep clear' }
	];
</script>

{#snippet inspectorBody()}
	{#if box && spot}
		<div class="inspector">
			<Segmented
				legend="What it is"
				name="spot-type"
				options={typeOptions}
				value={spot.type}
				onchange={(v) => setType(v as SpotType)}
			/>
			<Field
				label={spot.type === 'keep-clear' ? 'Which area' : 'Spot name'}
				id="spot-name"
				value={box.label}
				maxlength={MAP_LIMITS.label}
				oninput={(e) =>
					(draft = setBoxLabel(draft, box.id, (e.currentTarget as HTMLInputElement).value))}
				error={spotProblems[box.id]}
			/>
			{#if spot.type === 'keep-clear'}
				<Field
					label="Why it is kept clear"
					id="spot-note"
					value={spot.note}
					maxlength={SPOT_LIMITS.note}
					hint="Name the place and the reason, never a person: 'communion route', 'children's corner: no pictures'."
					oninput={(e) => edit({ note: (e.currentTarget as HTMLInputElement).value })}
				/>
			{:else}
				<Field
					label="Job"
					id="spot-job"
					type="select"
					options={SPOT_JOBS.map((j) => ({ value: j, label: SPOT_JOB_WORDS[j] }))}
					value={spot.job}
					onchange={(e) =>
						edit({
							job: (e.currentTarget as unknown as HTMLSelectElement).value as SpotDetails['job']
						})}
				/>
				<Field
					label="Lens and settings that work"
					id="spot-lens"
					value={spot.lens}
					maxlength={SPOT_LIMITS.lens}
					optional
					placeholder="24-105 at 70, Tv 1/250"
					oninput={(e) => edit({ lens: (e.currentTarget as HTMLInputElement).value })}
				/>
				<Field
					label="Light"
					id="spot-light"
					value={spot.light}
					maxlength={SPOT_LIMITS.light}
					optional
					placeholder="Window behind the font after 10"
					oninput={(e) => edit({ light: (e.currentTarget as HTMLInputElement).value })}
				/>
				<Field
					label="Keep clear of"
					id="spot-keep"
					value={spot.note}
					maxlength={SPOT_LIMITS.note}
					optional
					placeholder="Do not block the aisle"
					oninput={(e) => edit({ note: (e.currentTarget as HTMLInputElement).value })}
				/>
				<fieldset class="group">
					<legend>Good for</legend>
					<div class="chips">
						{#each SPOT_TAGS as t (t)}
							<label class="chip">
								<input
									type="checkbox"
									checked={spot.tags.includes(t)}
									onchange={() => toggleTag(t)}
								/>
								<span>{SPOT_TAG_WORDS[t]}</span>
							</label>
						{/each}
					</div>
				</fieldset>
				<fieldset class="group">
					<legend>Sample pictures ({spot.samples.length} of {SPOT_LIMITS.samples})</legend>
					{#if picker.length}
						<div class="samples">
							{#each picker as p (p.id)}
								{@const on = spot.samples.includes(p.id)}
								<button
									type="button"
									class="sample"
									class:on
									aria-pressed={on}
									aria-label="{on ? 'Remove' : 'Use'} sample: {p.alt}"
									disabled={!on && spot.samples.length >= SPOT_LIMITS.samples}
									onclick={() => toggleSample(p.id)}
								>
									<img src={p.src} alt="" loading="lazy" />
								</button>
							{/each}
						</div>
					{:else}
						<p class="quiet">
							No cleared pictures in the library yet. A spot with none shows the job's panel.
						</p>
					{/if}
				</fieldset>
			{/if}
			<fieldset class="group">
				<legend>Move and size</legend>
				<div class="pad">
					<Button size="sm" variant="secondary" onclick={() => nudge(-1, 0)}>Left</Button>
					<Button size="sm" variant="secondary" onclick={() => nudge(1, 0)}>Right</Button>
					<Button size="sm" variant="secondary" onclick={() => nudge(0, -1)}>Up</Button>
					<Button size="sm" variant="secondary" onclick={() => nudge(0, 1)}>Down</Button>
					<Button size="sm" variant="quiet" onclick={() => size(1, 0)}>Wider</Button>
					<Button size="sm" variant="quiet" onclick={() => size(-1, 0)}>Narrower</Button>
					<Button size="sm" variant="quiet" onclick={() => size(0, 1)}>Taller</Button>
					<Button size="sm" variant="quiet" onclick={() => size(0, -1)}>Shorter</Button>
				</div>
			</fieldset>
			<Button variant="danger" onclick={remove}>Take it off the map</Button>
		</div>
	{:else}
		<p class="quiet">
			Add a spot, or pick one on the map to fill in what works there. Drag to move it; the arrow
			keys move a picked spot one step ({GRID} units).
		</p>
	{/if}
{/snippet}

{#if header}{@render header(saveAction)}{/if}

<div class="editor">
	{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
	{#if dirty}<p class="quiet unsaved" role="status">Unsaved changes</p>{/if}
	<Card title="The room" pad="md">
		<div class="room">
			<Field
				label="Map name"
				id="map-name"
				bind:value={draft.name}
				maxlength={MAP_LIMITS.name}
				error={mapProblems.name}
				placeholder="Spots in the main room"
			/>
			<Field
				label="Room"
				id="map-room"
				type="select"
				options={[
					{ value: '', label: 'Pick a room' },
					...rooms.map((r) => ({
						value: r,
						label: taken.includes(r) && r !== map.room ? `${r} (has a map)` : r
					}))
				]}
				bind:value={draft.room}
				error={roomTaken ? 'That room already has a spot map.' : mapProblems.room}
			/>
			<Field
				label="Width"
				id="map-width"
				type="number"
				value={String(draft.width)}
				oninput={(e) =>
					(draft = {
						...draft,
						width: snap(Number((e.currentTarget as HTMLInputElement).value) || 0)
					})}
				error={sizeProblem}
			/>
			<Field
				label="Height"
				id="map-height"
				type="number"
				value={String(draft.height)}
				oninput={(e) =>
					(draft = {
						...draft,
						height: snap(Number((e.currentTarget as HTMLInputElement).value) || 0)
					})}
			/>
		</div>
	</Card>

	<div class="work">
		<div class="canvas-col" data-tour="spots-editor">
			<div class="add">
				<Field
					label="Name for the next one"
					id="new-spot"
					bind:value={newName}
					maxlength={MAP_LIMITS.label}
					placeholder="Back left, wide of the font"
				/>
				<div class="add-btns">
					<Button icon="plus" onclick={() => add('spot')}>Add a spot</Button>
					<Button variant="secondary" icon="plus" onclick={() => add('keep-clear')}>
						Add a keep-clear area
					</Button>
					<Button variant="quiet" onclick={undo} disabled={!past.length}>Undo</Button>
				</div>
			</div>
			<ShotCanvas
				bind:this={canvas}
				map={draft}
				{spots}
				photos={Object.fromEntries(picker.map((p) => [p.id, p]))}
				{picked}
				editing
				label="Spot map being edited. Drag a spot, or pick it and use the arrow keys."
				onpick={pick}
				onboxdown={down}
				onboxmove={move}
				onboxup={up}
				onboxkey={key}
			/>
		</div>

		{#if wide}
			<Card title={box ? box.label || 'Spot' : 'Pick a spot'} pad="md">
				{@render inspectorBody()}
			</Card>
		{/if}
	</div>

	<form
		id="spot-save"
		method="post"
		action="?/save"
		class="save"
		use:enhance={() => {
			busy = true;
			return async ({ result, update }) => {
				// A first save redirects to the new map: it is saved, so the leave check stays quiet.
				if (result.type === 'redirect') {
					saved = JSON.stringify([draft, spots]);
					toast.show?.({ tone: 'ok', message: 'Map saved.' });
					await update();
					busy = false;
					return;
				}
				busy = false;
				if (result.type === 'success' && result.data && 'updatedAt' in result.data) {
					expected = String(result.data.updatedAt);
					saved = JSON.stringify([draft, spots]);
					toast.show?.({ tone: 'ok', message: 'Map saved.' });
				}
				await update({ reset: false, invalidateAll: false });
			};
		}}
	>
		<Hidden fields={{ map: JSON.stringify(draft), spots: JSON.stringify(spots), expected }} />
		{#if !header}<Button type="submit" size="lg" {busy} disabled={saveAction.disabled}>
				{saveAction.label}
			</Button>{/if}
	</form>
</div>

{#if !wide}
	<Sheet
		bind:open={inspecting}
		title={box ? box.label || 'Spot' : 'Pick a spot'}
		subtitle="Changes show on the map straight away. Save the map when you are done."
		veil="light"
	>
		{@render inspectorBody()}
	</Sheet>
{/if}

<style>
	.editor {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
	}
	.room {
		display: grid;
		gap: var(--s-3);
		grid-template-columns: minmax(0, 1fr);
	}
	@media (min-width: 720px) {
		.room {
			grid-template-columns: 2fr 2fr 1fr 1fr;
		}
	}
	.work {
		display: grid;
		gap: var(--gutter);
		grid-template-columns: minmax(0, 1fr);
		align-items: start;
	}
	@media (min-width: 1024px) {
		.work {
			grid-template-columns: minmax(0, 1fr) minmax(18rem, 22rem);
		}
	}
	.canvas-col,
	.inspector {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
	}
	/* Two tidy rows: the name, then the buttons that use it. */
	.add {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		max-width: var(--measure-wide);
	}
	.add-btns,
	.pad {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.group {
		margin: 0;
		padding: 0;
		border: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
	}
	.group legend {
		padding: 0;
		margin-bottom: var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1h);
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		min-height: var(--btn-h);
		padding: 0 var(--s-3);
		border: var(--ring-w-1) solid var(--ln2);
		border-radius: var(--r-pill);
		cursor: pointer;
		font-size: var(--t-sm);
	}
	.chip:has(input:checked) {
		border-color: var(--acc);
		background: var(--sf2);
		font-weight: var(--w-semi);
	}
	.chip:has(input:focus-visible) {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-1);
	}
	.samples {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(var(--s-16), 1fr));
		gap: var(--s-1h);
		max-height: 16rem; /* raw-ok: the picker scrolls inside the inspector */
		overflow: auto;
	}
	.sample {
		position: relative;
		aspect-ratio: 1;
		padding: 0;
		border: var(--ring-w-2) solid transparent;
		border-radius: var(--r-sm);
		overflow: hidden;
		background: var(--sf2);
		cursor: pointer;
	}
	.sample img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}
	.sample.on {
		border-color: var(--acc);
	}
	.sample:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
	.sample:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-1);
	}
	.save {
		display: contents;
	}
	.unsaved {
		font-weight: var(--w-semi);
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.problem {
		margin: 0;
	}
</style>
