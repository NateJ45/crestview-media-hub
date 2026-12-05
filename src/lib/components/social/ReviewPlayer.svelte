<script lang="ts">
	// The review player (docs/REFERENCE.md "Video review", DESIGN.md "Video review"): a video with our own
	// control bar so comment markers can sit on the scrub bar. Every action has a button or key
	// beside the scrub bar (no drag-only control, WCAG 2.5.7): play, back and forward 5 seconds,
	// the scrub bar is a range input (arrow keys), each marker is a button that seeks to its comment.
	// Keys (when the focus is not in a field or on a button): Space or K play, J and L 5 seconds,
	// Left and Right 1 second, C comment here, [ and ] the previous and next comment.
	import Icon from '#lib/components/Icon.svelte';
	import { IconButton } from '#lib/components/ui/index.js';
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
	</div>

	<div class="bar">
		<IconButton
			icon={playing ? 'pause' : 'play'}
			label={playing ? 'Pause' : 'Play'}
			onclick={toggle}
		/>
		<IconButton icon="arrow-left" label="Back 5 seconds" onclick={() => nudge(-5)} />
		<IconButton icon="arrow-right" label="Forward 5 seconds" onclick={() => nudge(5)} />
		<span class="time" aria-live="off">{timecode(currentMs)} / {timecode(length)}</span>
		{#if commentButton}
			<button type="button" class="here" onclick={() => oncomment?.()}>
				<Icon name="plus" size={16} /> Comment here
			</button>
		{/if}
	</div>

	<div class="scrub">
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
						aria-label="{m.who}'s comment at {timecode(m.atMs ?? 0)}{m.resolved
							? ', resolved'
							: ''}"
						onclick={() => {
							seek(m.atMs ?? 0);
							onmark?.(m.id);
						}}
					></button>
				{/if}
			{/each}
		</div>
	</div>

	<details class="keys">
		<summary>Keyboard shortcuts</summary>
		<dl>
			{#each PLAYER_KEYS as k (k.key)}
				<dt>{k.key}</dt>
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
		background: var(--scrim);
		border-radius: var(--r-sm);
		overflow: hidden;
	}
	video {
		display: block;
		width: 100%;
		max-height: 70vh;
		background: var(--scrim);
	}
	.fail {
		position: absolute;
		inset: auto 0 0;
		margin: 0;
		padding: var(--s-2) var(--s-3);
		background: var(--sf);
		color: var(--ink);
		font-size: var(--t-sm);
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1);
	}
	.time {
		font-variant-numeric: tabular-nums;
		color: var(--ink2);
		font-size: var(--t-sm);
		margin-inline: var(--s-2);
	}
	.here {
		margin-left: auto;
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--btn-h);
		padding: 0 var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-btn);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		cursor: pointer;
	}
	.here:hover {
		background: var(--sf2);
	}
	.scrub {
		position: relative;
		padding-top: var(--s-5);
	}
	input[type='range'] {
		width: 100%;
		margin: 0;
		height: var(--tap);
		accent-color: var(--acc);
		background: transparent;
	}
	.marks {
		position: absolute;
		inset: 0 0 auto 0;
		height: var(--s-6);
		pointer-events: none;
	}
	/* The button is a 24px square (the smallest target WCAG 2.2 allows); the pip inside it is
	   what you see. */
	.mark {
		position: absolute;
		top: 0;
		width: var(--s-6);
		height: var(--s-6);
		padding: 0;
		border: 0;
		border-radius: var(--r-xs);
		background: transparent;
		cursor: pointer;
		pointer-events: auto;
		transform: translateX(-50%);
	}
	.mark::before {
		content: '';
		position: absolute;
		inset: var(--s-1) var(--s-2);
		border-radius: var(--r-xs);
		background: var(--acc);
	}
	.mark.done::before {
		background: var(--ink2);
		opacity: 0.6;
	}
	.mark.on::before {
		outline: var(--ring-w-2) solid var(--ink);
		outline-offset: var(--ring-w-1);
	}
	.mark:focus-visible {
		outline: var(--ring-w-2) solid var(--ring);
	}
	.keys {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.keys summary {
		cursor: pointer;
	}
	.keys dl {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--s-1) var(--s-3);
		margin: var(--s-2) 0 0;
	}
	.keys dt {
		font-weight: var(--w-semi);
		color: var(--ink);
	}
	.keys dd {
		margin: 0;
	}
	@media (prefers-reduced-motion: no-preference) {
		.mark::before {
			transition: background var(--dur-1) var(--ease-out);
		}
	}
</style>
