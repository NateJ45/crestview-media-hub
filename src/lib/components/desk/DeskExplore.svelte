<script lang="ts">
	// The sound desk trainer, Explore mode (DESIGN.md "Sound desk trainer"). One picture of the
	// desk at a time with the current control in a ring and the rest dimmed, and the signal line
	// under it; the words, Previous and Next are the shared walk (`trainers/PartWalk`). The list of
	// controls is the keyboard and screen-reader path (arrow keys move through it). A tap on the
	// picture picks the nearest control, with a 44px hit area however small the real one is. No
	// pictures (or one that fails to load) shows the flat drawing instead; the words work the same.
	import { onMount } from 'svelte';
	import Icon from '../Icon.svelte';
	import { Segmented } from '#lib/components/ui/index.js';
	import PartWalk, { type WalkPick } from '../trainers/PartWalk.svelte';
	import { PART_LIMIT_MS, within } from '#lib/time-limit.js';
	import DeskSketch from './DeskSketch.svelte';
	import {
		controlBox,
		deskImageUrl,
		pickAt,
		ringPlace,
		viewFor,
		type Box,
		type DeskSet
	} from '#lib/desk.js';
	import {
		DEFAULT_VIEW,
		DESK_AREAS,
		DESK_CONTROLS,
		DESK_VIEWS,
		SIGNAL_STEPS,
		type DeskViewId
	} from '#lib/content/desk-controls.js';

	let { set, start = null }: { set: DeskSet | null; start?: string | null } = $props();

	const parts = DESK_CONTROLS.map((d) => ({
		key: d.key,
		name: d.name,
		what: d.does,
		sunday: d.sunday,
		careful: d.leave
	}));
	const byKey = (key: string | null) => DESK_CONTROLS.find((d) => d.key === key);
	// Opens on the control a link names (`?c=`), else the first.
	// svelte-ignore state_referenced_locally
	const first = byKey(start) ?? DESK_CONTROLS[0];
	let lit = $state(first.key);
	const ctrl = $derived(byKey(lit) ?? DESK_CONTROLS[0]);

	// The views this set has pictures for, in the trainer's order.
	const views = $derived(set ? DESK_VIEWS.filter((v) => set.views.includes(v.id)) : []);
	// Open on the seat view, or the first view that shows the starting control (a `?c=` link to
	// something on the back opens on the back). Worked out once, the same on server and browser.
	const opening = (): DeskViewId => {
		if (!set) return DEFAULT_VIEW;
		const v = viewFor(first.ids, set.boxes, set.views, DEFAULT_VIEW, first.view) ?? set.views[0];
		return (v as DeskViewId) ?? DEFAULT_VIEW;
	};
	let view = $state<DeskViewId>(opening());
	let broken = $state<Record<string, boolean>>({});
	const pictures = $derived(!!set && views.length > 0 && !broken[view]);
	// The light-backdrop twin, when this view has one that loads.
	const hasLight = $derived(!!set?.light.includes(view) && !broken[`${view}-light`]);
	// "Booth lights": the dim-room twin, as the desk looks on a Sunday, where a view has one.
	let boothOn = $state(false);
	const boothHere = $derived(!!set?.booth.includes(view) && !broken[`${view}-booth`]);
	const booth = $derived(boothOn && boothHere);
	const viewInfo = $derived(DESK_VIEWS.find((v) => v.id === view)!);

	const box = $derived(set ? controlBox(ctrl.ids, set.boxes, view) : null);
	const ring = $derived(box ? ringPlace(box) : null);
	// Every control this picture shows, for taps.
	const spots = $derived(
		set
			? DESK_CONTROLS.map((d) => ({ key: d.key, box: controlBox(d.ids, set.boxes, view) })).filter(
					(s): s is { key: string; box: Box } => s.box !== null
				)
			: []
	);

	// On a phone the whole desk is too small to read, so each control opens in its best view.
	const narrow = () => typeof matchMedia === 'function' && matchMedia('(max-width: 699px)').matches;
	onMount(() => {
		// From the wide layout every group starts open: there is room, and the list scrolls inside.
		if (matchMedia('(min-width: 1100px)').matches) openAreas = new Set(DESK_AREAS.map((a) => a.id));
		if (!set || !narrow()) return;
		const v = viewFor(ctrl.ids, set.boxes, set.views, ctrl.view, ctrl.view);
		if (v) view = v as DeskViewId;
	});

	/** A control this picture cannot show turns to the view that shows it best. */
	function shown(key: string) {
		const stay = tapped;
		tapped = false;
		const d = byKey(key);
		if (stay || !set || !d) return;
		const v = viewFor(d.ids, set.boxes, set.views, narrow() ? d.view : view, d.view);
		if (v) view = v as DeskViewId;
	}
	// A tap picks something you can already see, so the picture never turns under the finger.
	let tapped = false;
	function tapOn(key: string, pick: WalkPick) {
		tapped = true;
		void pick(key);
	}

	let frame = $state<HTMLElement>();
	function tap(e: MouseEvent, pick: WalkPick) {
		if (!frame) return;
		const r = frame.getBoundingClientRect();
		const key = pickAt(
			(e.clientX - r.left) / r.width,
			(e.clientY - r.top) / r.height,
			spots,
			44 / r.width,
			44 / r.height
		);
		if (key) tapOn(key, pick);
	}

	// The list is folded by area: the group holding the picked control is always open, so a tap on
	// the picture, Previous and Next all show where the control sits. People can fold any other.
	let openAreas = $state(new Set<string>([first.area]));
	$effect(() => {
		const area = ctrl.area;
		if (!openAreas.has(area)) openAreas = new Set([...openAreas, area]);
	});
	function folded(id: string, open: boolean) {
		if (open === openAreas.has(id)) return;
		const next = new Set(openAreas);
		if (open) next.add(id);
		else next.delete(id);
		openAreas = next;
	}
	const inArea = (id: string) => DESK_CONTROLS.filter((d) => d.area === id);

	// The list: arrow keys, Home and End move through the controls and pick as they go.
	let rows = $state<HTMLElement>();
	async function keys(e: KeyboardEvent, pick: WalkPick) {
		// Only from a control button: on a group's summary the keys keep their own meaning.
		if (!(e.target as HTMLElement).closest('button[data-key]')) return;
		const index = DESK_CONTROLS.indexOf(ctrl);
		const moves: Record<string, number> = {
			ArrowDown: index + 1,
			ArrowRight: index + 1,
			ArrowUp: index - 1,
			ArrowLeft: index - 1,
			Home: 0,
			End: DESK_CONTROLS.length - 1
		};
		const to = moves[e.key];
		if (to === undefined) return;
		e.preventDefault();
		// The focus moves down the list, so the page stays with the list.
		const n = DESK_CONTROLS.length;
		await pick(DESK_CONTROLS[(to + n) % n].key, false);
		rows?.querySelector<HTMLElement>(`[data-key="${lit}"]`)?.focus();
	}

	// Rotate in 3D (DESIGN.md "Desk trainer, 3D view"): Desk3D and three.js load only on the press.
	// A device or download that cannot show it hands back a sentence and the pictures stay.
	let in3d = $state(false);
	let why3d = $state<string | null>(null);
	const owner = new Map(DESK_CONTROLS.flatMap((d) => d.ids.map((id) => [id, d.key] as const)));

	const stepLabel = (id: string | null) => SIGNAL_STEPS.find((s) => s.id === id)?.label;
	// The name tag sits above the ring, or below it near the top edge; kept off the sides.
	// Near a side it hangs from the ring's edge towards the middle, so a long name never clips.
	const tagPlace = $derived(
		!ring
			? { left: 50, x: '-50%' }
			: ring.cx < 25
				? { left: ring.cx - ring.w / 2, x: '0%' }
				: ring.cx > 75
					? { left: ring.cx + ring.w / 2, x: '-100%' }
					: { left: ring.cx, x: '-50%' }
	);
	const tagBelow = $derived(ring ? ring.cy - ring.h / 2 < 14 : false);
</script>

<div class="explore">
	<PartWalk {parts} bind:lit noun="control" asked={!!start && first.key === start} onshow={shown}>
		{#snippet picture(_lit, pick)}
			<section class="stage" aria-label="The desk">
				{#if pictures && set}
					<!-- One toolbar row (polish 2026-12-05): the view switch, then Rotate in 3D at its end.
					     On a phone the views scroll sideways inside their row instead of wrapping. -->
					<div class="mode3d">
						<div class="bar">
							{#if !in3d && views.length > 1}
								<div class="views">
									<Segmented
										name="desk-view"
										legend="Which view of the desk"
										options={views.map((v) => ({ value: v.id, label: v.label }))}
										bind:value={view}
									/>
								</div>
							{/if}
							<button
								type="button"
								class="rotate"
								aria-pressed={in3d}
								onclick={() => {
									in3d = !in3d;
									why3d = null;
								}}
							>
								<Icon name={in3d ? 'image' : 'sync'} size={16} />{in3d
									? 'Back to pictures'
									: 'Rotate in 3D'}
							</button>
						</div>
						{#if why3d}
							<p class="why3d" role="status"><Icon name="info" size={16} />{why3d}</p>
						{/if}
					</div>
				{/if}

				<!-- The picture with its signal line: a phone with room for both keeps both in sight. -->
				<div class="whole" data-control={in3d ? undefined : lit}>
					{#if in3d && set}
						{#await within(import('./Desk3D.svelte'), PART_LIMIT_MS)}
							<p class="wait3d" role="status">Loading the 3D desk</p>
						{:then { default: Desk3D }}
							<Desk3D
								version={set.version}
								ids={ctrl.ids}
								name={ctrl.name}
								best={ctrl.view}
								{views}
								{owner}
								onpick={(key) => tapOn(key, pick)}
								onfallback={(sentence) => {
									in3d = false;
									why3d = sentence;
								}}
							/>
						{:catch}
							<p class="why3d" role="status">
								<Icon name="info" size={16} />The 3D view did not load. Press "Back to pictures".
							</p>
						{/await}
					{/if}

					{#if in3d && set}
						<!-- The 3D view above stands in for the picture. -->
					{:else if pictures && set}
						<figure class="pic">
							<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
							<!-- The list of controls is the keyboard path; a tap here is a shortcut for pointers. -->
							<div class="frame" data-control={lit} bind:this={frame} onclick={(e) => tap(e, pick)}>
								{#key `${view}-${booth}`}
									{#if booth}
										<img
											src={deskImageUrl(set.version, view, 'booth')}
											alt="{viewInfo.alt} The room is dim and the desk's own lights are on, as on a Sunday."
											width="1600"
											height="1067"
											decoding="async"
											onerror={() => (broken = { ...broken, [`${view}-booth`]: true })}
										/>
									{:else}
										<!-- The studio picture for the dark theme; its light-backdrop twin for the light
									     theme (same camera, same boxes). Only one is displayed, by the shared switch. -->
										<img
											class="studio"
											class:paired={hasLight}
											src={deskImageUrl(set.version, view)}
											alt={viewInfo.alt}
											width="1600"
											height="1067"
											decoding="async"
											onerror={() => (broken = { ...broken, [view]: true })}
										/>
										{#if hasLight}
											<img
												class="lightpic"
												src={deskImageUrl(set.version, view, 'light')}
												alt={viewInfo.alt}
												width="1600"
												height="1067"
												decoding="async"
												onerror={() => (broken = { ...broken, [`${view}-light`]: true })}
											/>
										{/if}
									{/if}
								{/key}
								{#each spots as s (s.key)}
									{#if s.key !== ctrl.key}
										<span
											class="dot"
											aria-hidden="true"
											style:left="{(s.box.x + s.box.w / 2) * 100}%"
											style:top="{(s.box.y + s.box.h / 2) * 100}%"
										></span>
									{/if}
								{/each}
								{#if ring}
									<!-- The same place twice: the ring glides to it, and the walk scrolls to the mark
								     under it when there is no room for the whole picture. -->
									{#each ['mark', 'ring'] as place (place)}
										<span
											class={place}
											aria-hidden="true"
											data-control={place === 'mark' ? lit : undefined}
											style:left="{ring.cx}%"
											style:top="{ring.cy}%"
											style:width="max(1.5rem, {ring.w}%)"
											style:height="max(1.5rem, {ring.h}%)"
										></span>
									{/each}
									<span
										class="tag"
										class:below={tagBelow}
										aria-hidden="true"
										style:left="{tagPlace.left}%"
										style:--tx={tagPlace.x}
										style:top="{tagBelow ? ring.cy + ring.h / 2 : ring.cy - ring.h / 2}%"
									>
										{ctrl.name}
									</span>
								{/if}
							</div>
							{#if boothHere}
								<!-- Over the picture's corner, so it never moves the page when a view lacks it. -->
								<button
									type="button"
									class="booth"
									aria-pressed={boothOn}
									onclick={() => (boothOn = !boothOn)}
								>
									<Icon name="bulb" size={16} />Booth lights
								</button>
							{/if}
							<figcaption class="visually-hidden">
								{ring
									? `${ctrl.name} is lit in this picture.`
									: `${ctrl.name} is not in this view.`}
							</figcaption>
						</figure>
						{#if !ring}
							{@const better = viewFor(ctrl.ids, set.boxes, set.views, ctrl.view, ctrl.view)}
							<p class="missing">
								<Icon name="info" size={16} />
								<span>{ctrl.name} is not in this view.</span>
								{#if better}
									<button type="button" class="link" onclick={() => (view = better as DeskViewId)}>
										Show {DESK_VIEWS.find((v) => v.id === better)?.label.toLowerCase()} view
									</button>
								{/if}
							</p>
						{/if}
					{:else}
						<figure class="pic sketch">
							<div class="sketch-frame" data-control={lit}><DeskSketch /></div>
							<figcaption>
								The pictures of the desk are not here yet, so this is a simple drawing of one
								channel strip and the main fader. The words below are the same.
							</figcaption>
						</figure>
					{/if}

					<div class="signal">
						<p class="signal-head">
							<Icon name="route" size={16} />
							{#if ctrl.step}
								Where it sits on the signal line
							{:else}
								{ctrl.name} is not on the signal line: it helps you find, hear or set things.
							{/if}
						</p>
						<ol aria-label="Signal line, from the microphone to the room and the stream">
							{#each SIGNAL_STEPS as s (s.id)}
								<li
									class:on={s.id === ctrl.step}
									aria-current={s.id === ctrl.step ? 'step' : undefined}
								>
									<span class="pip" aria-hidden="true">
										{#if s.id === ctrl.step}<Icon name="arrow-down" size={12} />{/if}
									</span>
									<span class="word">{s.label}</span>
									{#if s.id === ctrl.step}<span class="visually-hidden">(this control)</span>{/if}
								</li>
							{/each}
						</ol>
					</div>
				</div>
			</section>
		{/snippet}
		{#snippet list(_lit, pick)}
			<section class="list" aria-labelledby="desk-list-head">
				<h2 id="desk-list-head" class="list-head">Controls</h2>
				<p class="hint">Arrow keys move through the list.</p>
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div class="groups" bind:this={rows} onkeydown={(e) => keys(e, pick)}>
					{#each DESK_AREAS as a (a.id)}
						{@const here = inArea(a.id)}
						<details
							class="group"
							open={openAreas.has(a.id)}
							ontoggle={(e) => folded(a.id, e.currentTarget.open)}
						>
							<summary>
								<span class="chev" aria-hidden="true"><Icon name="chevron" size={16} /></span>
								<span class="area">{a.label}</span>
								{#if ctrl.area === a.id}<span class="here">Picked</span>{/if}
								<span class="n">{here.length}</span>
							</summary>
							<ul>
								{#each DESK_CONTROLS as d (d.key)}
									{#if d.area === a.id}
										<li>
											<button
												type="button"
												data-key={d.key}
												aria-current={d.key === lit ? 'true' : undefined}
												onclick={() => pick(d.key)}
											>
												<span class="name">{d.name}</span>
												{#if d.step}<span class="step">{stepLabel(d.step)}</span>{/if}
											</button>
										</li>
									{/if}
								{/each}
							</ul>
						</details>
					{/each}
				</div>
			</section>
		{/snippet}
	</PartWalk>
</div>

<style>
	/* The picture's own shape while the 3D view is fetched. */
	.wait3d {
		display: grid;
		place-items: center;
		margin: 0;
		aspect-ratio: 3 / 2;
		border-radius: var(--r-lg);
		background: var(--sf2);
		color: var(--ink2);
	}
	.explore {
		/* The pretend picture keeps its own palette; the hub tokens do not apply to it. */
		--booth-bg: rgb(16 20 28 / 0.78);
		--frame-bg: #24272c;
	}
	.stage,
	.whole {
		display: grid;
		gap: var(--s-3);
		align-content: start;
		min-width: 0;
	}
	.stage {
		container: stage / inline-size;
	}
	/* Before Start a phone's picture is the whole desk, nothing lit yet. */
	@media (max-width: 1023.98px) and (scripting: enabled) {
		:global(.walk.waiting) .ring,
		:global(.walk.waiting) .tag {
			display: none;
		}
	}

	/* The picture: a dark well like the renders' own backdrop, the ring and the dim on top. */
	.pic {
		/* The dim over the rest of the picture: lighter over the light backdrop, deeper in dark. */
		--desk-dim: rgb(10 14 22 / 0.32);
		position: relative;
		margin: 0;
		min-width: 0;
	}
	/* Light theme shows the light-backdrop twin where there is one; dark shows the studio picture.
	   The shared theme switch (DESIGN.md "Theme"), never a bare prefers-color-scheme. */
	.studio.paired {
		display: none;
	}
	:global(:root[data-theme='dark']) .studio.paired {
		display: block;
	}
	:global(:root[data-theme='dark']) .pic {
		--desk-dim: rgb(10 14 22 / 0.5);
	}
	:global(:root[data-theme='dark']) .lightpic {
		display: none;
	}
	@media (prefers-color-scheme: dark) {
		:global(:root:not([data-theme='light'])) .studio.paired {
			display: block;
		}
		:global(:root:not([data-theme='light'])) .pic {
			--desk-dim: rgb(10 14 22 / 0.5);
		}
		:global(:root:not([data-theme='light'])) .lightpic {
			display: none;
		}
	}
	.mode3d {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
	}
	/* The view switch and Rotate in 3D share one row; the views scroll sideways when narrow. */
	.bar {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	.views {
		flex: 1;
		min-width: 0;
		overflow-x: auto;
		scrollbar-width: none;
	}
	.views :global(fieldset.seg) {
		flex-wrap: nowrap;
	}
	.rotate {
		flex: none;
		margin-left: auto;
	}
	/* Phones: the views take the whole row (they fit at 390px) and Rotate in 3D sits under them,
	   rather than a half-hidden strip beside it. */
	@media (max-width: 639.98px) {
		.bar {
			flex-wrap: wrap;
		}
		.views {
			flex: 1 1 100%;
		}
		.views :global(fieldset.seg) {
			width: 100%;
		}
		.views :global(.opt) {
			flex: 1 1 auto;
		}
		.views :global(.opt span) {
			width: 100%;
			padding: 0 var(--s-2);
		}
	}
	.rotate {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 44px;
		padding: 0 var(--s-3);
		border: 1px solid var(--ctl);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.rotate[aria-pressed='true'] {
		border-color: var(--acc);
	}
	.rotate:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.why3d {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.booth {
		position: absolute;
		right: var(--s-3);
		bottom: var(--s-3);
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 44px;
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--booth-bg);
		color: var(--white);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.booth[aria-pressed='true'] {
		background: var(--acc);
		color: var(--btnink);
	}
	.booth:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.frame {
		position: relative;
		aspect-ratio: 1600 / 1067;
		/* Clipped, not hidden: a hidden box can still be scrolled by the walk, and the photo with it. */
		overflow: clip;
		border-radius: var(--r-lg);
		background: var(--frame-bg);
		box-shadow: var(--elev-raised);
		cursor: pointer;
		touch-action: manipulation;
	}
	.frame img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		user-select: none;
		-webkit-user-drag: none;
	}
	/* A new view fades in over the dark well (CSS, so it never waits on a frame). */
	@media (prefers-reduced-motion: no-preference) {
		.frame img {
			animation: desk-in var(--dur-swap) var(--ease-out);
		}
	}
	@keyframes desk-in {
		from {
			opacity: 0;
		}
	}
	.dot {
		position: absolute;
		width: 8px;
		height: 8px;
		margin: calc(var(--s-1) * -1) 0 0 calc(var(--s-1) * -1);
		border-radius: 50%;
		background: var(--white);
		--own-shadow: 0 0 0 2px rgb(20 24 31 / 0.7);
		box-shadow: var(--own-shadow);
		opacity: 0.55;
		pointer-events: none;
	}
	/* Too small to help on a narrow picture: the list and the ring carry it there. */
	@container stage (max-width: 37rem) {
		.dot {
			display: none;
		}
	}
	.mark,
	.ring {
		position: absolute;
		transform: translate(-50%, -50%);
		pointer-events: none;
	}
	.ring {
		border-radius: var(--r-sm);
		/* The page's own focus colour with a light halo, and a soft dim over everything else. */
		--own-shadow: 0 0 0 2px var(--white), 0 0 0 5px var(--acc), 0 0 0 100vmax var(--desk-dim);
		box-shadow: var(--own-shadow);
	}
	.tag {
		position: absolute;
		transform: translate(var(--tx, -50%), calc(-100% - 10px));
		max-width: 70%;
		padding: var(--s-h) var(--s-2);
		border-radius: var(--r-pill);
		background: var(--acc);
		color: var(--btnink);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		pointer-events: none;
	}
	.tag.below {
		transform: translate(var(--tx, -50%), 10px);
	}
	@media (prefers-reduced-motion: no-preference) {
		.ring,
		.tag {
			transition:
				left var(--dur-swap) var(--ease-out),
				top var(--dur-swap) var(--ease-out),
				width var(--dur-swap) var(--ease-out),
				height var(--dur-swap) var(--ease-out);
		}
	}
	.missing {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.link {
		min-height: 44px;
		padding: 0 var(--s-2);
		border: 0;
		background: none;
		color: var(--acc);
		font: inherit;
		font-weight: var(--w-semi);
		text-decoration: underline;
		cursor: pointer;
	}
	.sketch-frame {
		aspect-ratio: 400 / 320;
		max-width: 26rem;
		margin-inline: auto;
	}
	.sketch figcaption {
		margin-top: var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
		text-align: center;
	}

	/* The signal line: seven labelled steps, the current one lifted with an arrow and a word. */
	.signal-head {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* Each step is as wide as its word, so Stream never breaks mid-word at 320px; the line scrolls
	   sideways only if Large text cannot fit it. */
	.signal ol {
		display: grid;
		grid-template-columns: repeat(7, minmax(max-content, 1fr));
		column-gap: var(--s-1);
		overflow-x: auto;
		scrollbar-width: none;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.signal li {
		position: relative;
		display: grid;
		justify-items: center;
		gap: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-xs);
		text-align: center;
	}
	.signal li::before {
		content: '';
		position: absolute;
		top: 9px; /* raw-ok: centres a 2px line on the 20px dot of the picture */
		left: 0;
		right: 0;
		height: 2px;
		background: var(--ln2);
	}
	.signal li:first-child::before {
		left: 50%;
	}
	.signal li:last-child::before {
		right: 50%;
	}
	.pip {
		position: relative;
		display: grid;
		place-items: center;
		width: 20px;
		height: 20px;
		border-radius: 50%;
		background: var(--sf);
		box-shadow: var(--ring-2);
	}
	.signal li.on {
		color: var(--ink);
		font-weight: var(--w-bold);
	}
	.signal li.on .pip {
		background: var(--acc);
		color: var(--btnink);
		--own-shadow: 0 0 0 3px var(--accbg);
		box-shadow: var(--own-shadow);
	}
	.word {
		white-space: nowrap;
	}

	/* The list: real buttons, grouped by where they are on the desk. */
	.list {
		container: list / inline-size;
		min-width: 0;
		padding: var(--card-pad);
		border-radius: var(--r-lg);
		background: var(--card);
		box-shadow: var(--elev-raised);
	}
	.list-head {
		margin: 0;
		font-size: var(--t-lg);
	}
	.hint {
		margin: var(--s-h) 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.groups {
		display: grid;
		gap: var(--s-2);
		align-items: start;
	}
	@container list (min-width: 36rem) {
		.groups {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	/* One folded group per area of the desk: a summary row, then its controls. */
	.group {
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	summary {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--row-list);
		padding: 0 var(--s-3);
		border-radius: var(--r-sm);
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
		list-style: none;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary:focus-visible,
	li button:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.area {
		flex: 1;
		min-width: 0;
	}
	.chev {
		display: grid;
		flex: none;
		color: var(--ink2);
	}
	.group[open] .chev {
		rotate: 90deg;
	}
	@media (prefers-reduced-motion: no-preference) {
		.chev {
			transition: rotate var(--dur-swap) var(--ease-out);
		}
	}
	.n,
	.here {
		flex: none;
		padding: 1px var(--s-2);
		border-radius: var(--r-pill);
		background: var(--card);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-medium);
	}
	.here {
		background: var(--accbg);
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.group ul {
		padding: 0 var(--s-1) var(--s-1);
	}
	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li button {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		width: 100%;
		min-height: var(--row-list);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: none;
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	li button:hover {
		background: var(--sf2);
	}
	li button[aria-current='true'] {
		background: var(--accbg);
		box-shadow: inset 3px 0 0 var(--acc);
		font-weight: var(--w-semi);
	}
	.step {
		flex: none;
		padding: 1px var(--s-2);
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-medium);
	}
</style>
