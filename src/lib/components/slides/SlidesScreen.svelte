<script lang="ts">
	import type { Snippet } from 'svelte';
	// The slides trainer's practice screen (DESIGN.md "Slides trainer"): an ORIGINAL, simplified
	// slides computer, never a copy of the real app. It keeps the regions a volunteer meets: the
	// playlist down one side, the grid of slides for the picked item, Next up and Live, and the
	// four actions that matter. State lives in the parent (`screen`); every change goes through
	// `act` in #lib/slides.ts. `lit` dims everything but one region (Explore).
	import Icon from '../Icon.svelte';
	import { sem } from '#lib/semantics.js';
	import { act, liveOf, nextTarget, type Screen, type ScreenAction } from '#lib/slides.js';
	import { SERVICE, type PartKey } from '#lib/content/slides-trainer.js';

	let {
		screen = $bindable(),
		lit = null,
		onact,
		running = false,
		lead,
		point = null
	}: {
		/** Try it, showing the moment once: the press to make now, marked. */
		point?: ScreenAction | null;
		/** Try it, during a run: on a phone the actions dock above the tab bar with the leader's
		 *  line (`lead`), and the playlist folds away (DESIGN.md "Trainers", long phone layouts). */
		running?: boolean;
		lead?: Snippet;
		screen: Screen;
		/** Explore: the one region to light. */
		lit?: PartKey | null;
		/** Called after every action with the new screen. */
		onact?: (s: Screen, a: ScreenAction) => void;
	} = $props();

	let playlistOpen = $state(false);

	const live = $derived(liveOf(screen));
	const next = $derived(nextTarget(screen));
	const viewItem = $derived(SERVICE[screen.view]);

	function run(a: ScreenAction) {
		screen = act(screen, a);
		onact?.(screen, a);
	}

	const isLive = (item: number, slide: number) =>
		screen.live === 'slide' && screen.cursor?.item === item && screen.cursor.slide === slide;
	const isNext = (item: number, slide: number) => next?.item === item && next.slide === slide;
	const itemLive = (item: number) => screen.live === 'slide' && screen.cursor?.item === item;

	// Explore: which regions a part lights. `data-region` is where each one is on the screen, so the
	// walk round can bring it into view on a phone.
	const dim = (...keys: PartKey[]) => (lit ? !keys.includes(lit) : false);
	const on = (...keys: PartKey[]) => (lit ? keys.includes(lit) : false);

	const pointsAt = (type: ScreenAction['type']) => point?.type === type;
	const pointsTile = (item: number, slide: number) =>
		point?.type === 'pick' && point.item === item && point.slide === slide;

	const ACTIONS = [
		{ key: 'previous', sem: 'slides-prev', a: { type: 'previous' }, kbd: 'Left arrow' },
		{ key: 'next', sem: 'slides-next', a: { type: 'next' }, kbd: 'Right arrow' },
		{ key: 'clear', sem: 'slides-clear', a: { type: 'clear' } },
		{ key: 'logo', sem: 'slides-logo', a: { type: 'logo' } }
	] as const;

	const liveWords = $derived(
		live.kind === 'logo'
			? 'The logo'
			: live.kind === 'clear'
				? 'Clear: nothing on the screens'
				: `${SERVICE[screen.cursor!.item].title}, ${SERVICE[screen.cursor!.item].slides[screen.cursor!.slide].group}`
	);
</script>

{#snippet face(
	item: number | null,
	slide: number | null,
	kind: 'slide' | 'logo' | 'clear',
	big = false
)}
	<div class="face" class:big aria-hidden="true">
		{#if kind === 'logo'}
			<span class="logo"><Icon name="image" size={big ? 28 : 18} /> Logo</span>
		{:else if kind === 'slide' && item !== null && slide !== null}
			{#each SERVICE[item].slides[slide].lines as l, i (i)}
				<span class="line">{l}</span>
			{/each}
		{/if}
	</div>
{/snippet}

<div class="wrap">
	<div class="screen" class:exploring={!!lit} class:run={running}>
		<p class="practice"><Icon name="info" size={16} /> Practice version, not the real app</p>

		<nav
			class="playlist region"
			class:dim={dim('playlist')}
			class:on={on('playlist')}
			data-region="playlist"
			aria-label="Playlist"
		>
			<h3 class="rh"><Icon name="list" size={16} /> Playlist</h3>
			{#if running}
				<button
					type="button"
					class="pl-fold"
					aria-expanded={playlistOpen}
					aria-controls="slides-playlist"
					onclick={() => (playlistOpen = !playlistOpen)}
				>
					{playlistOpen ? 'Hide the playlist' : 'Show the playlist'}
				</button>
			{/if}
			<ol id="slides-playlist" class:folded={running && !playlistOpen}>
				{#each SERVICE as it, i (it.id)}
					<li>
						<button
							type="button"
							class:picked={screen.view === i}
							aria-current={screen.view === i ? 'true' : undefined}
							onclick={() => run({ type: 'select', item: i })}
						>
							<span class="it">{it.title}</span>
							{#if itemLive(i)}<span class="tag live-tag">
									<Icon name="live" size={14} /> Live
								</span>{/if}
						</button>
					</li>
				{/each}
			</ol>
		</nav>

		<section
			class="grid region"
			class:dim={dim('grid', 'group')}
			class:on={on('grid', 'group')}
			data-region="grid"
			aria-label="Slides: {viewItem.title}"
		>
			<h3 class="rh"><Icon name="slides" size={16} /> {viewItem.title}</h3>
			<ol class="tiles">
				{#each viewItem.slides as sl, j (sl.id)}
					<li>
						<button
							type="button"
							class="tile"
							class:is-live={isLive(screen.view, j)}
							class:point={pointsTile(screen.view, j)}
							onclick={() => run({ type: 'pick', item: screen.view, slide: j })}
						>
							<!-- Named by what the tile shows (words, number, group, Live or Next), never an
							     aria-label, so voice control can say what it sees (WCAG 2.5.3). -->
							<span class="visually-hidden">{sl.lines.join(' ')},</span>
							{@render face(screen.view, j, 'slide')}
							<span
								class="group"
								class:on={on('group')}
								data-region={j === 0 ? 'group' : undefined}
							>
								<span class="name"><span class="num">{j + 1}</span> {sl.group}</span>
								{#if isLive(screen.view, j)}<span class="tag live-tag">
										<Icon name="live" size={14} /> Live
									</span>
								{:else if pointsTile(screen.view, j)}<span class="tag">Press this one</span>
								{:else if isNext(screen.view, j)}<span class="tag">Next</span>{/if}
							</span>
						</button>
					</li>
				{/each}
			</ol>
		</section>

		<section class="outputs" aria-label="Next up and Live">
			<div
				class="out region"
				class:dim={dim('next-up')}
				class:on={on('next-up')}
				data-region="next-up"
			>
				<h3 class="rh"><Icon name="arrow-right" size={16} /> Next up</h3>
				{#if next}
					{@render face(next.item, next.slide, 'slide')}
					<p class="cap">
						{SERVICE[next.item].slides[next.slide].group}, {SERVICE[next.item].title}
					</p>
				{:else}
					{@render face(null, null, 'clear')}
					<p class="cap">Nothing after this slide</p>
				{/if}
			</div>
			<div
				class="out region live-out"
				class:dim={dim('live')}
				class:on={on('live')}
				data-region="live"
			>
				<h3 class="rh"><Icon name="live" size={16} /> Live</h3>
				{@render face(
					live.kind === 'slide' ? screen.cursor!.item : null,
					live.kind === 'slide' ? screen.cursor!.slide : null,
					live.kind,
					true
				)}
				<p class="cap" aria-live="polite">{liveWords}</p>
			</div>
		</section>

		<div class="actions" role="group" aria-label="Slide actions">
			{#if running && lead}<div class="runlead" aria-hidden="true">{@render lead()}</div>{/if}
			{#each ACTIONS as b (b.key)}
				{@const m = sem(b.sem)}
				<button
					type="button"
					class="act region"
					class:dim={dim(b.key)}
					class:on={on(b.key)}
					class:point={pointsAt(b.key)}
					data-region={b.key}
					aria-keyshortcuts={b.key === 'next'
						? 'ArrowRight Space'
						: b.key === 'previous'
							? 'ArrowLeft'
							: undefined}
					onclick={() => run(b.a)}
				>
					<span class="lbl"><Icon name={m.icon} size={18} /> {m.label}</span>
					{#if 'kbd' in b}<span class="kbd kbd-only">{b.kbd}</span>{/if}
				</button>
			{/each}
		</div>
	</div>
</div>

<style>
	.wrap {
		container: slides / inline-size;
	}
	.screen {
		display: grid;
		gap: var(--s-3);
		grid-template-columns: minmax(0, 1fr);
		grid-template-areas: 'practice' 'outputs' 'actions' 'grid' 'playlist';
		padding: var(--s-3);
		border-radius: var(--r-lg);
		background: var(--sf2);
		border: 1px solid var(--ln);
	}
	/* From 700px (polish 2026-12-05): the playlist on the left; on the right Next up and Live side
	   by side, the four actions in one row under them, then the item's slides. The Live screen
	   leads and the next press sits right under it (it was a third column with a tall empty
	   middle when an item had one slide). */
	@container slides (min-width: 700px) {
		.screen {
			grid-template-columns: minmax(11rem, 0.7fr) minmax(0, 2fr);
			grid-template-areas:
				'practice practice'
				'playlist outputs'
				'playlist actions'
				'playlist grid';
			grid-template-rows: auto auto auto 1fr;
		}
	}
	.practice {
		grid-area: practice;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.playlist {
		grid-area: playlist;
	}
	.grid {
		grid-area: grid;
		min-width: 0;
	}
	.outputs {
		grid-area: outputs;
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
		gap: var(--s-3);
		align-items: start;
	}
	/* During a run on a phone: the actions dock at the bottom, above the tab bar, with the
	   leader's line, and the playlist folds behind a button. Wider screens show it all. */
	.pl-fold,
	.runlead {
		display: none;
	}
	@container slides (max-width: 699px) {
		.screen.run {
			grid-template-areas: 'practice' 'outputs' 'grid' 'playlist' 'actions';
		}
		.run .actions {
			position: sticky;
			bottom: calc(var(--tabbar-h, var(--s-16)) + env(safe-area-inset-bottom) + var(--s-2));
			z-index: 2;
			grid-template-columns: repeat(4, minmax(0, 1fr));
			padding: var(--s-2);
			border: 1px solid var(--ln);
			border-radius: var(--r-sm);
			background: var(--card);
			box-shadow: var(--e-2, 0 4px 16px rgb(0 0 0 / 0.18));
		}
		.run .runlead {
			display: block;
			grid-column: 1 / -1;
			font-size: var(--t-sm);
			line-height: var(--lh-snug);
		}
		.run .actions .kbd {
			display: none;
		}
		.run .pl-fold {
			display: inline-flex;
			align-items: center;
			min-height: var(--control, 44px);
			padding: 0 var(--s-3);
			border: 1px solid var(--ln);
			border-radius: var(--r-pill);
			background: var(--card);
			color: var(--ink);
			font: inherit;
			font-weight: var(--w-semi);
		}
		.run .folded {
			display: none;
		}
	}
	/* Four across on a phone: the picture over the word, so "Previous" stays inside its button. */
	@container slides (max-width: 459.98px) {
		.run .act {
			padding-inline: 0;
		}
		.run .lbl {
			flex-direction: column;
			gap: var(--s-h);
			font-size: var(--t-sm);
			line-height: var(--lh-head);
		}
	}
	@container slides (max-width: 310px) {
		.run .actions {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.run .lbl {
			flex-direction: row;
		}
	}
	@media (min-width: 1024px) {
		.run .actions {
			bottom: var(--s-2);
		}
	}
	.actions {
		grid-area: actions;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-2);
		align-content: start;
	}
	@container slides (min-width: 460px) {
		.actions {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	.region {
		border-radius: var(--r-sm);
		transition:
			filter var(--dur-2) var(--ease-out),
			box-shadow var(--dur-2) var(--ease-out);
	}
	/* The parts not being explained step back by colour only: fading them made their words
	   fail contrast (WCAG 1.4.3, ui:a11y 2026-12-04). The lit part keeps its ring. */
	.region.dim {
		filter: saturate(0.2);
	}
	.region.on {
		--own-shadow: 0 0 0 2px var(--sf2), 0 0 0 5px var(--acc);
		box-shadow: var(--own-shadow);
	}
	.rh {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0 0 var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	ol {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.playlist ol {
		display: grid;
		gap: var(--s-h);
	}
	.playlist button {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		width: 100%;
		min-height: var(--tap);
		padding: var(--s-2) var(--s-3);
		border: 0;
		border-left: 4px solid transparent;
		border-radius: var(--r-xs);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.playlist button.picked {
		border-left-color: var(--pp);
		background: var(--ppbg);
		font-weight: var(--w-bold);
	}
	.it {
		min-width: 0;
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 8.5rem), 1fr));
		gap: var(--s-2);
	}
	.tile {
		display: grid;
		width: 100%;
		padding: 0;
		border: 2px solid var(--ln);
		border-radius: var(--r-xs);
		overflow: hidden;
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			border-color var(--dur-2) var(--ease-out),
			transform var(--dur-1) var(--press);
	}
	.tile:active,
	.act:active {
		transform: scale(0.98);
	}
	.tile.is-live {
		border-color: var(--acc);
		--own-shadow: 0 0 0 2px var(--acc);
		box-shadow: var(--own-shadow);
	}
	/* The one press to make while the leader waits: filled, among outlined ones. */
	.act.point {
		background: var(--btn);
		border-color: var(--btn);
		color: var(--btnink);
	}
	.tile.point {
		border-color: var(--btn);
		--own-shadow: 0 0 0 4px var(--btn);
		box-shadow: var(--own-shadow);
	}
	/* The number sits with the group's name: over the picture it ran into the words. */
	.num {
		margin-inline-end: var(--s-h);
		color: var(--ink2);
		font-weight: var(--w-medium);
	}
	.group {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-h) var(--s-2);
		min-height: 2rem;
		padding: var(--s-h) var(--s-2);
		border-top: 4px solid var(--pp);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	.group.on {
		background: var(--ppbg);
	}
	.face {
		display: grid;
		place-content: center;
		gap: var(--s-h);
		aspect-ratio: 16 / 9;
		padding: var(--s-2);
		background: var(--face);
		color: var(--faceink);
		text-align: center;
		font-size: var(--t-xs);
		line-height: var(--lh-head);
	}
	.face.big {
		font-size: var(--t-sm);
		border-radius: var(--r-sm);
	}
	.out .face {
		border-radius: var(--r-sm);
	}
	.logo {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
	}
	.cap {
		margin: var(--s-1) 0 0;
		font-size: var(--t-xs);
		color: var(--ink2);
	}
	.live-out .cap {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink);
	}
	.tag {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		padding: 0 var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--sf2);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		white-space: nowrap;
	}
	.live-tag {
		background: var(--acc);
		color: var(--sf);
	}
	.act {
		display: grid;
		place-content: center;
		justify-items: center;
		gap: var(--s-h);
		min-height: var(--tap);
		padding: var(--s-2);
		border: 2px solid var(--ln);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		font-weight: var(--w-bold);
		cursor: pointer;
	}
	.act :global(svg) {
		color: var(--pp);
	}
	.lbl {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
	}
	.kbd {
		text-align: center;
		font-size: var(--t-xs);
		font-weight: var(--w-medium);
		color: var(--ink3);
	}
	@media (pointer: coarse) {
		.playlist button,
		.act {
			min-height: 44px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.region,
		.tile {
			transition: none;
		}
	}
</style>
