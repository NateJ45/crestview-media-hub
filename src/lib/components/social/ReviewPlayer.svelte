<script lang="ts">
	// The review player (docs/REFERENCE.md "Video review", DESIGN.md "Video review"): a video with our own
	// control bar so comment markers can sit on the scrub bar. Every action has a button or key
	// beside the scrub bar (no drag-only control, WCAG 2.5.7): play, back and forward 5 seconds,
	// the scrub bar is a range input (arrow keys), each marker is a button that seeks to its comment.
	// Keys (when the focus is not in a field or on a button): Space or K play, J and L 5 seconds,
	// Left and Right 1 second, C comment here, [ and ] the previous and next comment.
	import { singleKeys } from '#lib/single-keys.svelte.js';
	import Icon from '#lib/components/Icon.svelte';
	import { PLAYER_KEYS, markerSpan, timecode, type ReviewComment } from '#lib/video-review.js';

	let {
		src,
		durationMs = 0,
		marks,
		currentMs = $bindable(0),
		activeId = null,
		onmark,
		oncomment,
		commentButton = true
	}: {
		src: string;
		/** From the library (the file's own length); the element's own value wins once it loads. */
		durationMs?: number;
		marks: Pick<ReviewComment, 'id' | 'atMs' | 'endMs' | 'resolved' | 'who'>[];
		currentMs?: number;
		activeId?: string | null;
		onmark?: (id: string) => void;
		/** The C key (or the Comment here button) asked to comment at the current time. */
		oncomment?: () => void;
		/** false where the page docks its own comment button (a phone). The C key still works. */
		commentButton?: boolean;
	} = $props();

	let video = $state<HTMLVideoElement>();
	let playing = $state(false);
	let total = $state(0);
	let failed = $state(false);
	const length = $derived(total || durationMs);

	export function seek(ms: number, play = false) {
		if (!video) return;
		video.currentTime = Math.max(0, Math.min(ms, length || ms)) / 1000;
		currentMs = Math.round(video.currentTime * 1000);
		if (play) void video.play();
	}
	export function pause() {
		video?.pause();
	}

	const toggle = () => {
		if (!video) return;
		if (video.paused) void video.play();
		else video.pause();
	};
	const nudge = (secs: number) => seek(currentMs + secs * 1000);

	const timed = $derived(
		marks.filter((m) => m.atMs !== null).sort((a, b) => (a.atMs ?? 0) - (b.atMs ?? 0))
	);
	function jump(dir: 1 | -1) {
		const here = currentMs;
		const pick =
			dir === 1
				? timed.find((m) => (m.atMs ?? 0) > here + 500)
				: [...timed].reverse().find((m) => (m.atMs ?? 0) < here - 500);
		if (pick) {
			seek(pick.atMs ?? 0);
			onmark?.(pick.id);
		}
	}

	function onkey(e: KeyboardEvent) {
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		const t = e.target as HTMLElement | null;
		if (t?.closest('input, textarea, select, button, a, [contenteditable="true"], dialog')) return;
		const k = e.key.toLowerCase();
		if (!singleKeys.on && k.length === 1 && k !== ' ') return;
		const run = (fn: () => void) => {
			e.preventDefault();
			fn();
		};
		if (k === ' ' || k === 'k') run(toggle);
		else if (k === 'j') run(() => nudge(-5));
		else if (k === 'l') run(() => nudge(5));
		else if (k === 'arrowleft') run(() => nudge(-1));
		else if (k === 'arrowright') run(() => nudge(1));
		else if (k === 'c') run(() => oncomment?.());
		else if (k === '[') run(() => jump(-1));
		else if (k === ']') run(() => jump(1));
	}

	const pct = $derived(length ? Math.min(100, (currentMs / length) * 100) : 0);
</script>

<svelte:window onkeydown={onkey} />

<!-- One dark unit, like a review tool's viewer: the picture on a 16:9 stage, then the
     timeline (comment markers in a lane right above the scrub bar, so they read as on it), then
     the controls. The unit uses the frame's chrome colours in both themes. -->
<div class="player">
	<div class="frame">
		{#if failed}
			<p class="fail" role="alert">This video would not play. Try the page again in a moment.</p>
		{/if}
		<!-- svelte-ignore a11y_media_has_caption -->
		<video
			bind:this={video}
			{src}
			preload="metadata"
			playsinline
			onplay={() => (playing = true)}
			onpause={() => (playing = false)}
			onended={() => (playing = false)}
			ontimeupdate={() => video && (currentMs = Math.round(video.currentTime * 1000))}
			onloadedmetadata={() => video && (total = Math.round(video.duration * 1000))}
			onerror={() => (failed = true)}
			onclick={toggle}
			aria-label="The video under review"
		></video>
		{#if !playing && !failed}
			<button type="button" class="big" onclick={toggle} tabindex="-1" aria-hidden="true">
				<Icon name="play" size={28} stroke={2.4} />
			</button>
		{/if}
	</div>

	<div class="deck">
		<div class="scrub">
			<div class="marks" aria-label="Comments on the video">
				{#each timed as m (m.id)}
					{@const span = markerSpan(m, length)}
					{#if span}
						<button
							type="button"
							class="mark"
							class:on={m.id === activeId}
							class:done={m.resolved}
							style="left: {span.left}%; --w: {span.width}%"
							title="{m.who}, {timecode(m.atMs ?? 0)}"
							aria-label="{m.who}'s comment at {timecode(m.atMs ?? 0)}{m.resolved
								? ', resolved'
								: ''}"
							onclick={() => {
								seek(m.atMs ?? 0);
								onmark?.(m.id);
							}}
						>
							<span class="pip" aria-hidden="true">{m.who.slice(0, 1)}</span>
						</button>
					{/if}
				{/each}
			</div>
			<input
				type="range"
				min="0"
				max={Math.max(length, 1)}
				step="100"
				value={currentMs}
				aria-label="Position in the video"
				aria-valuetext="{timecode(currentMs)} of {timecode(length)}"
				oninput={(e) => seek(Number(e.currentTarget.value))}
				style="--pct: {pct}%"
			/>
		</div>

		<div class="bar">
			<button
				type="button"
				class="play"
				aria-label={playing ? 'Pause' : 'Play'}
				title={playing ? 'Pause (K)' : 'Play (K)'}
				onclick={toggle}
			>
				<Icon name={playing ? 'pause' : 'play'} size={20} stroke={2.4} />
			</button>
			<button
				type="button"
				class="ctl"
				aria-label="Back 5 seconds"
				title="Back 5 seconds (J)"
				onclick={() => nudge(-5)}
			>
				<Icon name="arrow-left" size={18} /><span class="n" aria-hidden="true">5</span>
			</button>
			<button
				type="button"
				class="ctl"
				aria-label="Forward 5 seconds"
				title="Forward 5 seconds (L)"
				onclick={() => nudge(5)}
			>
				<span class="n" aria-hidden="true">5</span><Icon name="arrow-right" size={18} />
			</button>
			<span class="time" aria-live="off">
				<strong>{timecode(currentMs)}</strong> / {timecode(length)}
			</span>
			{#if commentButton}
				<button type="button" class="here" onclick={() => oncomment?.()}>
					<Icon name="chat" size={16} /> Comment here <kbd>C</kbd>
				</button>
			{/if}
		</div>
	</div>

	<details class="keys">
		<summary>Keyboard shortcuts</summary>
		<dl>
			{#each PLAYER_KEYS as k (k.key)}
				<dt><kbd>{k.key}</kbd></dt>
				<dd>{k.does}</dd>
			{/each}
		</dl>
	</details>
</div>

<style>
	.player {
		display: grid;
		gap: var(--s-2);
	}
	.frame {
		position: relative;
		display: grid;
		place-items: center;
		aspect-ratio: 16 / 9;
		max-height: 68vh;
		border-radius: var(--r-lg) var(--r-lg) 0 0;
		background: var(--black);
		overflow: hidden;
	}
	video {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
		background: var(--black);
	}
	.big {
		position: absolute;
		display: grid;
		place-items: center;
		width: var(--btn-h-xl);
		height: var(--btn-h-xl);
		padding: 0;
		border: 0;
		border-radius: var(--r-pill);
		background: var(--scrim);
		color: var(--white);
		cursor: pointer;
	}
	.fail {
		position: absolute;
		inset: auto 0 0;
		z-index: 1;
		margin: 0;
		padding: var(--s-2) var(--s-3);
		background: var(--sf);
		color: var(--ink);
		font-size: var(--t-sm);
	}
	.deck {
		margin-top: calc(var(--s-2) * -1);
		padding: var(--s-1) var(--s-3) var(--s-2);
		border-radius: 0 0 var(--r-lg) var(--r-lg);
		background: var(--chrome);
		color: var(--side-ink);
	}
	.scrub {
		position: relative;
		padding-top: var(--s-6);
	}
	input[type='range'] {
		display: block;
		width: 100%;
		height: var(--s-6);
		margin: 0;
		accent-color: var(--side-mark);
		background: transparent;
		cursor: pointer;
	}
	.marks {
		position: absolute;
		inset: 0 var(--s-2) auto;
		height: var(--s-6);
		pointer-events: none;
	}
	/* Each marker is a 24px button (the smallest target WCAG 2.2 allows): a lettered pip with
	   the commenter's initial, a stem down to the bar,. */
	.mark {
		position: absolute;
		top: 0;
		width: var(--s-6);
		height: var(--s-6);
		padding: 0;
		border: 0;
		background: transparent;
		cursor: pointer;
		pointer-events: auto;
		transform: translateX(-50%);
	}
	.pip {
		display: grid;
		place-items: center;
		width: var(--s-5);
		height: var(--s-5);
		margin: 0 auto;
		border-radius: var(--r-pill);
		background: var(--side-mark);
		color: var(--chrome);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		line-height: var(--lh-none);
		transition:
			transform var(--dur-1) var(--ease-out),
			background var(--dur-1) var(--ease-out);
	}
	.mark:hover .pip {
		transform: translateY(calc(var(--s-h) * -1));
	}
	.mark.done .pip {
		background: var(--side-line);
		color: var(--side-ink);
	}
	.mark.on .pip {
		background: var(--side-ink-strong);
		outline: var(--ring-w-2) solid var(--side-mark);
		outline-offset: var(--ring-w-1);
	}
	.mark:focus-visible {
		outline: var(--ring-w-2) solid var(--side-focus);
		border-radius: var(--r-pill);
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1);
	}
	.play,
	.ctl,
	.here {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-1);
		min-height: var(--btn-h);
		border: 0;
		background: transparent;
		color: var(--side-ink-strong);
		font: inherit;
		cursor: pointer;
	}
	.play {
		width: var(--btn-h);
		border-radius: var(--r-pill);
		background: var(--side-ink-strong);
		color: var(--chrome);
	}
	.ctl {
		min-width: var(--btn-h);
		padding: 0 var(--s-1);
		border-radius: var(--r-sm);
	}
	.ctl .n {
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	.ctl:hover,
	.here:hover {
		background: var(--side-hover);
	}
	.play:focus-visible,
	.ctl:focus-visible,
	.here:focus-visible {
		outline: var(--ring-w-2) solid var(--side-focus);
		outline-offset: var(--ring-w-1);
	}
	.time {
		margin-inline: var(--s-2);
		color: var(--side-ink);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	.time strong {
		color: var(--side-ink-strong);
	}
	.here {
		margin-left: auto;
		padding: 0 var(--s-3);
		border: 1px solid var(--side-edge);
		border-radius: var(--r-btn);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	kbd {
		padding: 0 var(--s-1);
		border-radius: var(--r-xs);
		background: var(--sf2);
		color: var(--ink);
		font-family: var(--mono);
		font-size: var(--t-xs);
	}
	.here kbd {
		background: var(--side-on);
		color: var(--side-ink-strong);
	}
	.keys {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.keys summary {
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h);
		cursor: pointer;
	}
	.keys dl {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--s-1) var(--s-3);
		margin: var(--s-1) 0 0;
	}
	.keys dt {
		font-weight: var(--w-semi);
		color: var(--ink);
	}
	.keys dd {
		margin: 0;
	}
	@media (prefers-reduced-motion: reduce) {
		.big,
		.pip {
			transition: none;
		}
		.mark:hover .pip {
			transform: none;
		}
	}
</style>
