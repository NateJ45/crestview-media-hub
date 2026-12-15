<script lang="ts">
	// The stream trainer's practice screen (DESIGN.md "Stream trainer"): our own simplified layout
	// of the regions a volunteer meets, labelled as a practice version, never a copy of OBS or
	// ProPresenter. Traditional: scenes, preview, program, transition, meter, start and status.
	// Contemporary: the stream output, clear, meter, start and status. In Explore one region is lit
	// and the rest dimmed, a tap on a region picks it, and the controls do nothing (the region list
	// is the keyboard path). In Try it the controls work through the callbacks.
	import Icon from '../Icon.svelte';
	import StatusLamp from '../ui/StatusLamp.svelte';
	import StreamMeter from './StreamMeter.svelte';
	import StreamScene from './StreamScene.svelte';
	import {
		SCENES,
		type MeterState,
		type PictureState,
		type SceneId,
		type SetupId
	} from '#lib/content/stream-trainer.js';

	let {
		setup,
		lit = null,
		pick,
		preview = 'pulpit',
		program = 'wide',
		picture = 'good',
		meter = 'good',
		sending = false,
		closing = false,
		cleared = false,
		onscene,
		ontransition,
		onstart,
		onclear,
		busy = false
	}: {
		setup: SetupId;
		/** Explore: the region lit. Null in Try it. */
		lit?: string | null;
		/** Explore: a tap on a region. */
		pick?: (key: string) => void;
		preview?: SceneId;
		program?: SceneId;
		/** The program picture's state (frozen, black...). */
		picture?: PictureState;
		meter?: MeterState | 'off';
		sending?: boolean;
		closing?: boolean;
		cleared?: boolean;
		onscene?: (s: SceneId) => void;
		ontransition?: () => void;
		onstart?: () => void;
		onclear?: () => void;
		/** Controls shown but not pressable right now (a step is being judged). */
		busy?: boolean;
	} = $props();

	const exploring = $derived(lit !== null);
	const live = $derived(!exploring && !busy);
	const tool = $derived(setup === 'trad' ? 'OBS' : 'ProPresenter');
	// The scenes a learner can pick: the holding card plus the camera and slides pictures.
	const list = SCENES;

	function region(key: string) {
		return {
			'data-region': key,
			class: `region r-${key}${lit === key ? ' lit' : ''}${exploring && lit !== key ? ' dim' : ''}`,
			onclick: exploring ? () => pick?.(key) : undefined
		};
	}
</script>

<section class="screen" class:exploring aria-label="Practice version of {tool}">
	<header class="bar">
		<span class="tag">
			<Icon name="info" size={16} /> Practice version, not the real app
		</span>
	</header>

	{#if setup === 'trad'}
		<div class="trad">
			<div {...region('scenes')}>
				<p class="rl">Scenes</p>
				<ul class="scenes">
					{#each list as s (s.id)}
						<li>
							<button
								type="button"
								class:on={preview === s.id}
								aria-pressed={preview === s.id}
								disabled={!live || !onscene}
								onclick={() => onscene?.(s.id)}
							>
								{s.name}
								{#if program === s.id}<span class="dot">Out</span>{/if}
							</button>
						</li>
					{/each}
				</ul>
			</div>
			<div {...region('preview')}>
				<p class="rl">Preview <span class="hint">next, not seen</span></p>
				<StreamScene scene={preview} {closing} />
			</div>
			<div {...region('program')}>
				<p class="rl">Program <span class="hint">what home sees</span></p>
				<StreamScene scene={program} {picture} {closing} />
			</div>
			<div {...region('meter')}>
				<StreamMeter state={meter} />
			</div>
			<div {...region('transition')}>
				<button
					type="button"
					class="ctl"
					disabled={!live || !ontransition || preview === program}
					onclick={() => ontransition?.()}
				>
					<Icon name="arrow-right" size={18} /> Transition
				</button>
			</div>
			<div {...region('start')}>
				<button
					type="button"
					class="ctl go"
					class:sending
					disabled={!live || !onstart}
					onclick={() => onstart?.()}
				>
					<Icon name={sending ? 'pause' : 'live'} size={18} />
					{sending ? 'Stop streaming' : 'Start streaming'}
				</button>
			</div>
			<div {...region('status')}>
				{@render status()}
			</div>
		</div>
	{:else}
		<div class="contemp">
			<div {...region('output')}>
				<p class="rl">Stream output <span class="hint">what home sees</span></p>
				<StreamScene scene={program} {picture} {closing} {cleared} />
				{#if cleared && picture !== 'black'}
					<p class="note">Words cleared: the background shows.</p>
				{/if}
			</div>
			<div {...region('clear')}>
				<button type="button" class="ctl" disabled={!live || !onclear} onclick={() => onclear?.()}>
					<Icon name="close" size={18} /> Clear slides
				</button>
			</div>
			<div {...region('meter')}>
				<StreamMeter state={meter} />
			</div>
			<div {...region('start')}>
				<button
					type="button"
					class="ctl go"
					class:sending
					disabled={!live || !onstart}
					onclick={() => onstart?.()}
				>
					<Icon name={sending ? 'pause' : 'live'} size={18} />
					{sending ? 'Stop stream' : 'Start stream'}
				</button>
			</div>
			<div {...region('status')}>
				{@render status()}
			</div>
		</div>
	{/if}
</section>

{#snippet status()}
	<p class="status" aria-live="polite">
		{#if sending}
			<StatusLamp state="live" label="Sending (practice)" />
		{:else}
			<StatusLamp state="off" label="Not sending" />
		{/if}
	</p>
{/snippet}

<style>
	.screen {
		/* The pretend picture keeps its own palette; the hub tokens do not apply to it. */
		display: grid;
		gap: var(--s-2h);
		padding: var(--s-2h);
		border-radius: var(--r-lg);
		background: var(--face);
		color: var(--faceink);
		min-width: 0;
	}
	.bar {
		display: flex;
	}
	.tag {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		opacity: 0.9;
	}
	.trad {
		display: grid;
		gap: var(--s-2h);
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		grid-template-areas:
			'preview program'
			'scenes scenes'
			'meter meter'
			'transition start'
			'status status';
	}
	.contemp {
		display: grid;
		gap: var(--s-2h);
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		grid-template-areas:
			'output output'
			'meter meter'
			'clear start'
			'status status';
	}
	/* A small phone: the two big buttons take a row each, so their words stay on one line. */
	@media (max-width: 479.98px) {
		.trad {
			grid-template-areas:
				'preview program'
				'scenes scenes'
				'meter meter'
				'transition transition'
				'start start'
				'status status';
		}
		.contemp {
			grid-template-areas:
				'output output'
				'meter meter'
				'clear clear'
				'start start'
				'status status';
		}
	}
	@media (min-width: 1024px) {
		.trad {
			grid-template-columns: minmax(9rem, 0.7fr) minmax(0, 1fr) minmax(0, 1fr);
			grid-template-areas:
				'scenes preview program'
				'scenes meter meter'
				'scenes transition start'
				'scenes status status';
		}
		.contemp {
			grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
			grid-template-areas:
				'output meter'
				'output clear'
				'output start'
				'output status';
			align-items: start;
		}
	}
	.region {
		min-width: 0;
		padding: var(--s-2);
		border-radius: var(--r-xs);
		background: color-mix(in srgb, var(--white) 5%, transparent);
		outline: 2px solid transparent;
		transition:
			filter var(--dur-2) var(--ease-out),
			outline-color var(--dur-2) var(--ease-out);
	}
	.exploring .region {
		cursor: pointer;
	}
	.exploring .region :global(button) {
		pointer-events: none;
	}
	/* Steps back by colour only, so its words keep their contrast (WCAG 1.4.3, ui:a11y). */
	.region.dim {
		filter: saturate(0.2);
	}
	.region.lit {
		outline-color: var(--game-gold);
		outline-offset: 2px;
	}
	.r-scenes {
		grid-area: scenes;
	}
	.r-preview {
		grid-area: preview;
	}
	.r-program {
		grid-area: program;
	}
	.r-meter {
		grid-area: meter;
	}
	.r-transition {
		grid-area: transition;
	}
	.r-start {
		grid-area: start;
	}
	.r-status {
		grid-area: status;
	}
	.r-output {
		grid-area: output;
	}
	.r-clear {
		grid-area: clear;
	}
	.rl {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-h) var(--s-2);
		margin: 0 0 var(--s-1h);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.hint {
		font-size: var(--t-xs);
		font-weight: var(--w-medium);
	}
	.scenes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1h);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	@media (min-width: 1024px) {
		.scenes {
			display: grid;
		}
	}
	.scenes button,
	.ctl {
		display: inline-flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		width: 100%;
		min-height: var(--btn-h, 44px);
		padding: var(--s-1h) var(--s-3);
		border: 1px solid color-mix(in srgb, var(--white) 25%, transparent);
		border-radius: var(--r-xs);
		background: color-mix(in srgb, var(--white) 8%, transparent);
		color: var(--faceink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-align: left;
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--ease-out),
			transform var(--dur-1) var(--press);
	}
	.scenes button {
		width: auto;
	}
	@media (min-width: 1024px) {
		.scenes button {
			width: 100%;
		}
	}
	.ctl {
		justify-content: center;
	}
	.scenes button.on {
		border-color: var(--game-gold);
		background: color-mix(in srgb, var(--white) 15%, transparent);
	}
	.dot {
		padding: 0 var(--s-1h);
		border-radius: var(--r-hair);
		background: var(--faceink);
		color: var(--face);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	button:not(:disabled):hover {
		background: color-mix(in srgb, var(--white) 15%, transparent);
	}
	button:not(:disabled):active {
		transform: scale(0.98);
	}
	button:disabled {
		cursor: default;
		opacity: 0.75;
	}
	.exploring button:disabled {
		opacity: 1;
	}
	button:focus-visible {
		outline: 3px solid var(--faceink);
		outline-offset: 2px;
	}
	.go.sending {
		border-color: var(--faceink);
	}
	.status {
		margin: 0;
	}
	.note {
		margin: var(--s-1h) 0 0;
		font-size: var(--t-xs);
	}
	@media (prefers-reduced-motion: reduce) {
		.region,
		button {
			transition: none;
		}
	}
</style>
