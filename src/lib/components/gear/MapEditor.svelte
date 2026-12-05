<script lang="ts">
	// The booth map editor (docs/BOOTH-MAP-PLAN.md): the picture to drag boxes on, and the
	// panels to do everything the drag does with buttons (WCAG 2.5.7): arrow keys or Move buttons
	// for a picked box, "Connect to..." for a line. Nothing writes on a keystroke: Save sends the
	// whole map once. Undo steps back through every change, including Remove.
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { beforeNavigate } from '$app/navigation';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		ActionBar,
		Button,
		Field,
		ListRow,
		PageHeader,
		Sheet
	} from '#lib/components/ui/index.js';
	import {
		addBox,
		addLine,
		boxAt,
		emptyHistory,
		moveBoxTo,
		nudgeBox,
		push,
		removeBox,
		removeLine,
		resizeBox,
		reverseLine,
		sameDraft,
		setBoxLabel,
		setBoxStatus,
		setBoxPlan,
		undo,
		updateLine,
		type Draft,
		type History
	} from '#lib/gear-map-edit.js';
	import {
		boxName,
		LINE_KIND_INFO,
		LINE_KINDS,
		MAP_LIMITS,
		GRID,
		lineWords,
		PART_STATUSES,
		type PartStatus,
		type LineKind,
		type ViewBox
	} from '#lib/gear-map.js';
	import {
		GEAR_KIND_WORDS,
		gearHref,
		type GearJob,
		type GearKind,
		type GearState
	} from '#lib/gear.js';
	import { toast } from '#lib/toast.svelte.js';
	import MapCanvas from './MapCanvas.svelte';
	import MapSection from './MapSection.svelte';
	import MapShell from './MapShell.svelte';
	import SuggestionDone from './SuggestionDone.svelte';

	interface GearLite {
		id: string;
		name: string;
		kind: GearKind;
		job: GearJob | '';
		state: GearState;
		photo: string;
	}

	let {
		id,
		initial,
		expected,
		gear,
		rooms,
		taken,
		problems = {},
		serverMessage = null,
		suggestions = [],
		plans = []
	}: {
		/** Empty for a new map. */
		id: string;
		initial: Draft;
		/** The `updated_at` this copy was loaded at (the save's guard). */
		expected: string;
		gear: GearLite[];
		rooms: string[];
		/** Rooms that already have another map. */
		taken: string[];
		problems?: Partial<Record<'name' | 'room' | 'size' | 'boxes' | 'lines', string>>;
		serverMessage?: string | null;
		/** Open suggestions from the team about this map (first names only). */
		suggestions?: { id: string; at: string; who: string; message: string; part: string }[];
		/** This map's open plans, for the Plan select on a planned or retiring part. */
		plans?: { id: string; name: string }[];
	} = $props();
	const planOptions = $derived([
		{ value: '', label: 'No plan yet' },
		...plans.map((p) => ({ value: p.id, label: p.name }))
	]);

	let draft = $state<Draft>(untrack(() => structuredClone($state.snapshot(initial))));
	let baseline = $state<Draft>(untrack(() => structuredClone($state.snapshot(initial))));
	let guard = $state(untrack(() => expected));
	let history = $state<History>(emptyHistory());
	let picked = $state<string | null>(null);
	let pickedLine = $state<string | null>(null);
	let busy = $state(false);
	let canvas = $state<MapCanvas>();
	let open = $state(true);

	// The map's own fields are bound here and committed (one Undo step) when a field is left.
	let meta = $state(untrack(() => ({ name: initial.name, room: initial.room })));
	let size = $state(
		untrack(() => ({ width: String(initial.width), height: String(initial.height) }))
	);
	let labelText = $state('');
	let adding = $state('');

	const dirty = $derived(!sameDraft(draft, baseline) || (!id && !!draft.boxes.length));
	const gearById = $derived(new Map(gear.map((g) => [g.id, g])));
	const unused = $derived(gear.filter((g) => !draft.boxes.some((b) => b.gearId === g.id)));
	const view = $derived({
		width: draft.width,
		height: draft.height,
		lines: draft.lines,
		boxes: draft.boxes.map((b): ViewBox => {
			const g = b.gearId ? gearById.get(b.gearId) : undefined;
			return {
				...b,
				gear: g ? { name: g.name, kind: g.kind, job: g.job, state: g.state, photo: g.photo } : null,
				gone: !!b.gearId && !g
			};
		})
	});
	const byId = $derived(new Map(view.boxes.map((b) => [b.id, b])));
	const current = $derived(picked ? (byId.get(picked) ?? null) : null);
	const line = $derived(pickedLine ? (draft.lines.find((l) => l.id === pickedLine) ?? null) : null);
	const detailTitle = $derived(current ? boxName(current) : line ? 'Line' : '');
	const detailSubtitle = $derived.by(() => {
		if (current)
			return current.gear
				? GEAR_KIND_WORDS[current.gear.kind]
				: current.gone
					? 'Retired item'
					: 'Label';
		if (!line) return '';
		const a = byId.get(line.from);
		const b = byId.get(line.to);
		return `${a ? boxName(a) : '?'} to ${b ? boxName(b) : '?'}`;
	});
	const roomTaken = $derived(taken.some((r) => r.toLowerCase() === meta.room.trim().toLowerCase()));

	function commit(next: Draft) {
		history = push(history, $state.snapshot(draft) as Draft);
		draft = next;
	}
	function syncFields() {
		meta = { name: draft.name, room: draft.room };
		size = { width: String(draft.width), height: String(draft.height) };
	}
	function doUndo() {
		const u = undo(history);
		if (!u) return;
		history = u.history;
		draft = u.draft;
		if (picked && !draft.boxes.some((b) => b.id === picked)) picked = null;
		if (pickedLine && !draft.lines.some((l) => l.id === pickedLine)) pickedLine = null;
		syncFields();
	}
	function pickBox(boxId: string | null) {
		picked = boxId;
		pickedLine = null;
		labelText = '';
	}
	function pickLine(lineId: string | null) {
		pickedLine = lineId;
		picked = null;
	}
	function commitMeta() {
		const w = Number(size.width);
		const h = Number(size.height);
		const next = {
			...draft,
			name: meta.name,
			room: meta.room,
			width: Number.isFinite(w) ? w : draft.width,
			height: Number.isFinite(h) ? h : draft.height
		};
		if (!sameDraft(next, draft)) commit(next);
	}

	// Adding
	function addGear() {
		if (!adding) return;
		const r = addBox(draft, { gearId: adding });
		adding = '';
		if (r) {
			commit(r.draft);
			pickBox(r.id);
		}
	}
	function addLabel() {
		const r = addBox(draft, { label: labelText });
		if (r) {
			commit(r.draft);
			pickBox(r.id);
		}
	}

	// Dragging a box
	let drag: { id: string; sx: number; sy: number; x0: number; y0: number; moved: boolean } | null =
		null;
	function down(e: PointerEvent, b: ViewBox) {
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
			history = push(history, $state.snapshot(draft) as Draft);
			drag.moved = true;
			pickBox(drag.id);
		}
		draft = moveBoxTo(draft, drag.id, drag.x0 + dx, drag.y0 + dy);
	}
	function up() {
		drag = null;
	}

	// Dragging a line out of the picked box's handle
	let linking = $state<{ from: string; x: number; y: number } | null>(null);
	let connect = $state<{ open: boolean; from: string; to: string; kind: LineKind; label: string }>({
		open: false,
		from: '',
		to: '',
		kind: 'audio',
		label: ''
	});
	function handleDown(e: PointerEvent, b: ViewBox) {
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
		linking = { from: b.id, ...(canvas?.pointToMap(e) ?? { x: b.x, y: b.y }) };
	}
	function handleMove(e: PointerEvent) {
		if (linking) linking = { ...linking, ...(canvas?.pointToMap(e) ?? {}) };
	}
	function handleUp(e: PointerEvent) {
		if (!linking) return;
		const p = canvas?.pointToMap(e);
		const from = linking.from;
		linking = null;
		const target = p ? boxAt(draft, p.x, p.y) : null;
		if (target && target.id !== from) openConnect(from, target.id);
	}
	function openConnect(from: string, to = '') {
		connect = { open: true, from, to, kind: 'audio', label: '' };
	}
	const connectProblem = $derived.by(() => {
		if (!connect.to) return 'Pick where it goes.';
		if (
			draft.lines.some(
				(l) => l.from === connect.from && l.to === connect.to && l.kind === connect.kind
			)
		)
			return 'That line is already on the map.';
		return '';
	});
	function addConnect() {
		if (connectProblem) return;
		const r = addLine(draft, connect.from, connect.to, connect.kind, connect.label);
		if (!r) return;
		commit(r.draft);
		connect.open = false;
		pickLine(r.id);
	}

	function key(e: KeyboardEvent, b: ViewBox) {
		const k = e.key;
		const step = e.shiftKey ? 5 : 1;
		const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
		if (d) {
			e.preventDefault();
			pickBox(b.id);
			commit(nudgeBox(draft, b.id, d[0] * step, d[1] * step));
		}
	}
	function nudge(dx: number, dy: number) {
		if (picked) commit(nudgeBox(draft, picked, dx, dy));
	}
	function removePicked() {
		if (!picked) return;
		commit(removeBox(draft, picked));
		toast.show?.({ tone: 'ok', message: 'Taken off the map. Undo brings it back.' });
		pickBox(null);
	}

	beforeNavigate(() => {});
	function leaving(e: BeforeUnloadEvent) {
		if (dirty) e.preventDefault();
	}
	const partKnown = (p: string) =>
		draft.boxes.some((b) => b.id === p) || draft.lines.some((l) => l.id === p);
	const partName = (p: string) => {
		const b = byId.get(p);
		if (b) return boxName(b);
		const l = draft.lines.find((x) => x.id === p);
		const a = l ? byId.get(l.from) : undefined;
		const z = l ? byId.get(l.to) : undefined;
		return l && a && z ? `${boxName(a)} to ${boxName(z)}` : 'a part that is gone';
	};
	function showPart(p: string) {
		if (draft.boxes.some((b) => b.id === p)) pickBox(p);
		else pickLine(p);
	}
	const statusOptions = PART_STATUSES.map((s) => ({
		value: s,
		label:
			s === 'installed'
				? 'Installed'
				: s === 'planned'
					? 'Planned (not in yet)'
					: 'Retiring (going)'
	}));
	const kindOptions = LINE_KINDS.map((k) => ({ value: k, label: LINE_KIND_INFO[k].word }));
</script>

<svelte:window onbeforeunload={leaving} />

<div class="adm-col">
	<PageHeader
		title={id ? draft.name || draft.room || 'Booth map' : 'New booth map'}
		status={id && draft.name ? draft.room : undefined}
		back={{ href: '/admin/gear/map', label: 'Booth maps' }}
		lede="Drag boxes into place, or pick one and use the buttons or arrow keys."
	/>
	{#if serverMessage}<Notice>{serverMessage}</Notice>{/if}
	{#if problems.boxes || problems.lines || problems.size}
		<Notice>{problems.boxes ?? problems.lines ?? problems.size}</Notice>
	{/if}

	<MapShell
		bind:open
		picked={!!current || !!line}
		label="Map editor"
		homeTitle="This map"
		{detailTitle}
		{detailSubtitle}
		narrow="inline"
		reserve="5.5rem"
		onclear={() => pickBox(null)}
	>
		{#snippet tools()}
			<Button variant="secondary" size="sm" onclick={doUndo} disabled={!history.past.length}>
				Undo
			</Button>
			<span class="hint">
				{draft.boxes.length} of {MAP_LIMITS.boxes} boxes, {draft.lines.length} lines
			</span>
		{/snippet}
		{#snippet stage(wide: boolean)}
			<MapCanvas
				bind:this={canvas}
				map={view}
				{picked}
				{pickedLine}
				editing
				fill={wide}
				{linking}
				onpick={(b) => pickBox(b)}
				onlinepick={(l) => pickLine(l)}
				onboxdown={down}
				onboxmove={(e) => {
					move(e);
					handleMove(e);
				}}
				onboxup={(e) => {
					up();
					handleUp(e);
				}}
				onboxkey={key}
				onhandledown={handleDown}
			/>
		{/snippet}

		{#snippet home()}
			<MapSection title="Name, room and size">
				<Field
					label="Name"
					id="map-name"
					maxlength={MAP_LIMITS.name}
					error={problems.name}
					bind:value={meta.name}
					onchange={commitMeta}
				/>
				<Field
					label="Room"
					id="map-room"
					list="map-rooms"
					maxlength={MAP_LIMITS.room}
					hint={roomTaken
						? 'That room already has a map. Edit that one instead.'
						: 'One map for each room.'}
					error={problems.room}
					bind:value={meta.room}
					onchange={commitMeta}
				/>
				<datalist id="map-rooms">
					{#each rooms as r (r)}<option value={r}></option>{/each}
				</datalist>
				<div class="two">
					<Field
						label="Width"
						id="map-w"
						type="number"
						min={MAP_LIMITS.minSize}
						max={MAP_LIMITS.maxSize}
						step={GRID}
						bind:value={size.width}
						onchange={commitMeta}
					/>
					<Field
						label="Height"
						id="map-h"
						type="number"
						min={MAP_LIMITS.minSize}
						max={MAP_LIMITS.maxSize}
						step={GRID}
						bind:value={size.height}
						onchange={commitMeta}
					/>
				</div>
			</MapSection>
			<MapSection title="Add a box">
				<Field
					label="A gear item"
					id="map-add-gear"
					type="select"
					options={[
						{ value: '', label: unused.length ? 'Pick one to add' : 'Every item is on the map' },
						...unused.map((g) => ({ value: g.id, label: g.name }))
					]}
					bind:value={adding}
					onchange={addGear}
				/>
				<div class="row">
					<Field
						label="Or a plain label"
						id="map-add-label"
						maxlength={MAP_LIMITS.label}
						placeholder="For example: Wall plate"
						bind:value={labelText}
						onkeydown={(e: KeyboardEvent) => {
							// Enter adds the label, as anyone typing a name expects.
							if (e.key === 'Enter' && labelText.trim()) {
								e.preventDefault();
								addLabel();
							}
						}}
					/>
					<Button variant="secondary" onclick={addLabel} disabled={!labelText.trim()}>Add</Button>
				</div>
			</MapSection>
			{#if suggestions.length}
				<MapSection title="Suggestions" figure={suggestions.length} flush>
					<ul class="ui-list">
						{#each suggestions as s (s.id)}
							<ListRow
								title={s.message}
								meta="{s.who}{s.part ? ' · ' + partName(s.part) : ''}"
								size="dense"
							>
								{#snippet trailing()}
									<span class="row">
										{#if s.part && partKnown(s.part)}
											<Button variant="quiet" size="sm" onclick={() => showPart(s.part)}>
												Show it
											</Button>
										{/if}
										<SuggestionDone mapId={id} suggestionId={s.id} />
									</span>
								{/snippet}
							</ListRow>
						{/each}
					</ul>
				</MapSection>
			{/if}
			<MapSection title="Lines" figure={draft.lines.length} flush>
				{#if draft.lines.length}
					<ul class="ui-list">
						{#each draft.lines as l (l.id)}
							<ListRow
								title="{byId.get(l.from) ? boxName(byId.get(l.from)!) : '?'} to {byId.get(l.to)
									? boxName(byId.get(l.to)!)
									: '?'}"
								meta={lineWords(l.kind, l.label)}
								size="dense"
								selected={pickedLine === l.id}
								onclick={() => pickLine(l.id)}
							/>
						{/each}
					</ul>
				{:else}
					<p class="none">No lines yet. Pick a box and choose "Connect to...".</p>
				{/if}
			</MapSection>
		{/snippet}

		{#snippet detail()}
			{#if current}
				<div class="pane">
					{#if !current.gearId}
						<Field
							label="Label"
							id="box-label"
							maxlength={MAP_LIMITS.label}
							value={current.label}
							onchange={(e) =>
								commit(setBoxLabel(draft, current.id, (e.currentTarget as HTMLInputElement).value))}
						/>
					{/if}
					<Field
						label="Status"
						id="box-status"
						type="select"
						options={statusOptions}
						value={current.status}
						onchange={(e) =>
							commit(
								setBoxStatus(
									draft,
									current.id,
									(e.currentTarget as HTMLInputElement).value as PartStatus
								)
							)}
					/>
					{#if current.status !== 'installed' && plans.length}
						<Field
							label="Plan"
							id="box-plan"
							type="select"
							options={planOptions}
							value={current.planId ?? ''}
							onchange={(e) =>
								commit(setBoxPlan(draft, current.id, (e.currentTarget as HTMLInputElement).value))}
						/>
					{/if}
					<div class="moves" role="group" aria-label="Move this box one step">
						<Button variant="secondary" size="sm" onclick={() => nudge(-1, 0)}>Left</Button>
						<Button variant="secondary" size="sm" onclick={() => nudge(0, -1)}>Up</Button>
						<Button variant="secondary" size="sm" onclick={() => nudge(0, 1)}>Down</Button>
						<Button variant="secondary" size="sm" onclick={() => nudge(1, 0)}>Right</Button>
						<Button
							variant="secondary"
							size="sm"
							onclick={() => picked && commit(resizeBox(draft, picked, -1))}
						>
							Narrower
						</Button>
						<Button
							variant="secondary"
							size="sm"
							onclick={() => picked && commit(resizeBox(draft, picked, 1))}
						>
							Wider
						</Button>
					</div>
					<div class="row">
						<Button variant="secondary" icon="route" onclick={() => openConnect(current.id)}>
							Connect to...
						</Button>
						{#if current.gearId && !current.gone}
							<Button variant="quiet" href={gearHref(current.gearId)}>Open gear card</Button>
						{/if}
						<Button variant="quiet" onclick={removePicked}>Take off the map</Button>
					</div>
				</div>
			{:else if line}
				<div class="pane">
					<Field
						label="Status"
						id="line-status"
						type="select"
						options={statusOptions}
						value={line.status}
						onchange={(e) =>
							commit(
								updateLine(draft, line.id, {
									status: (e.currentTarget as HTMLInputElement).value as PartStatus
								})
							)}
					/>
					{#if line.status !== 'installed' && plans.length}
						<Field
							label="Plan"
							id="line-plan"
							type="select"
							options={planOptions}
							value={line.planId ?? ''}
							onchange={(e) =>
								commit(
									updateLine(draft, line.id, {
										planId: (e.currentTarget as HTMLInputElement).value
									})
								)}
						/>
					{/if}
					<div class="two">
						<Field
							label="Leaves from"
							id="line-from-port"
							maxlength={MAP_LIMITS.port}
							placeholder="Out 2, program"
							value={line.fromPort}
							onchange={(e) =>
								commit(
									updateLine(draft, line.id, {
										fromPort: (e.currentTarget as HTMLInputElement).value
									})
								)}
						/>
						<Field
							label="Plugs into"
							id="line-to-port"
							maxlength={MAP_LIMITS.port}
							placeholder="In 3"
							value={line.toPort}
							onchange={(e) =>
								commit(
									updateLine(draft, line.id, {
										toPort: (e.currentTarget as HTMLInputElement).value
									})
								)}
						/>
					</div>
					<Field
						label="Cable tag"
						id="line-tag"
						maxlength={MAP_LIMITS.tag}
						placeholder="For example: white tag"
						value={line.tag}
						onchange={(e) =>
							commit(
								updateLine(draft, line.id, { tag: (e.currentTarget as HTMLInputElement).value })
							)}
					/>
					<Field
						label="Type"
						id="line-kind"
						type="select"
						options={kindOptions}
						value={line.kind}
						onchange={(e) =>
							commit(
								updateLine(draft, line.id, {
									kind: (e.currentTarget as HTMLInputElement).value as LineKind
								})
							)}
					/>
					<Field
						label="Label"
						id="line-label"
						maxlength={MAP_LIMITS.lineLabel}
						placeholder="For example: Ch 1-16"
						value={line.label}
						onchange={(e) =>
							commit(
								updateLine(draft, line.id, { label: (e.currentTarget as HTMLInputElement).value })
							)}
					/>
					<div class="row">
						<Button variant="secondary" onclick={() => commit(reverseLine(draft, line.id))}>
							Turn it round
						</Button>
						<Button
							variant="quiet"
							onclick={() => {
								commit(removeLine(draft, line.id));
								pickLine(null);
							}}
						>
							Remove line
						</Button>
					</div>
				</div>
			{/if}
		{/snippet}
	</MapShell>
</div>

<form
	id="map-form"
	method="post"
	action="?/save"
	use:enhance={() => {
		busy = true;
		return async ({ result, update }) => {
			busy = false;
			if (result.type === 'success' && result.data?.updatedAt) {
				guard = String(result.data.updatedAt);
				baseline = structuredClone($state.snapshot(draft)) as Draft;
				history = emptyHistory();
				toast.show?.({ tone: 'ok', message: 'Map saved.' });
				return;
			}
			await update({ reset: false });
		};
	}}
>
	<input type="hidden" name="map" value={JSON.stringify(draft)} />
	<input type="hidden" name="expected" value={guard} />
</form>

<ActionBar
	note={dirty ? 'Unsaved changes' : ''}
	primary={{
		label: 'Save map',
		icon: 'check',
		type: 'submit',
		form: 'map-form',
		busy,
		busyLabel: 'Saving',
		disabled: id ? !dirty : !draft.boxes.length || !draft.name.trim() || !draft.room.trim(),
		disabledReason: id ? 'Nothing has changed.' : 'Add a name, a room and a box first.'
	}}
/>

<Sheet
	bind:open={connect.open}
	title="Connect to..."
	subtitle={byId.get(connect.from) ? `From ${boxName(byId.get(connect.from)!)}` : ''}
	side="right"
>
	<Field
		label="Where does it go?"
		id="connect-to"
		type="select"
		options={[
			{ value: '', label: 'Pick a box' },
			...view.boxes
				.filter((b) => b.id !== connect.from)
				.map((b) => ({ value: b.id, label: boxName(b) }))
		]}
		bind:value={connect.to}
	/>
	<Field
		label="Type"
		id="connect-kind"
		type="select"
		options={kindOptions}
		bind:value={connect.kind}
	/>
	<Field
		label="Label"
		id="connect-label"
		maxlength={MAP_LIMITS.lineLabel}
		placeholder="For example: Ch 1-16"
		bind:value={connect.label}
	/>
	{#if connect.to && connectProblem}<p class="meta">{connectProblem}</p>{/if}
	<Button full size="lg" onclick={addConnect} disabled={!!connectProblem}>Add line</Button>
</Sheet>

<style>
	.pane {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding: var(--s-4);
	}
	.hint,
	.meta,
	.none {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.none {
		padding: var(--s-4) var(--card-pad);
	}
	.two {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--s-3);
	}
	.row,
	.moves {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--s-2);
	}
</style>
