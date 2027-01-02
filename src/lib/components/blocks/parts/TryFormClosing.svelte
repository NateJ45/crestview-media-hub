<script lang="ts">
	// The closing panel: the page's last big thing is the invitation. One wide rounded navy panel
	// inset from the page edges, with the heading and one reassuring line, and the form as two
	// numbered steps (TryForm layout "closing"). The section keeps the `pub-closing-band` marker
	// (the Dock hides while a field inside has focus); the panel settles as it comes into view.
	import { page } from '$app/state';
	import type { LiveData, TryFormBlock } from '#lib/blocks/types.js';
	import { onMount } from 'svelte';
	import { backdropRef } from '#lib/blocks/closing.js';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import { pickVideo } from '#lib/blocks/videos.js';
	import IconButton from '#lib/components/ui/IconButton.svelte';
	import { photoSrc, photoSrcset } from '#lib/content/photos.js';
	import TryForm from '#lib/components/public/TryForm.svelte';
	import { lineReveal } from '#lib/components/public/page-motion.js';
	import { panelSettle } from '#lib/components/public/panel-settle.js';

	type Choice = import('svelte').ComponentProps<typeof TryForm>['job'];

	let {
		block,
		form,
		job,
		shadowSunday = null
	}: {
		block: TryFormBlock;
		form?: LiveData['form'];
		job?: LiveData['job'];
		shadowSunday?: LiveData['shadowSunday'];
	} = $props();
	const headId = $derived(`${block.id}-h`);
	// On /try this is the page, so its heading is the h1.
	const level = $derived(page.url.pathname === '/try' ? 'h1' : 'h2');
	// The block's facts (what it is, the time it asks, how to start; on /try, what happens next):
	// a quiet ruled list under the words from 1024px, so the column beside the form is never an
	// empty slab, and after the form on a phone, where the form comes first.
	// The picture behind the panel: the block's own photo or muted clip, else a picture of church
	// life (src/lib/blocks/closing.ts). Only what the library says is public ready; none = plain navy.
	const ref = $derived(backdropRef(block));
	const clip = $derived(pickVideo(ref, page.data.libraryVideos));
	const still = $derived(clip ? null : resolvePhoto(ref, page.data.libraryPhotos));
	let paused = $state(true); // starts paused: the script lets it play unless reduced motion / Save-Data
	let video = $state<HTMLVideoElement>();
	onMount(() => {
		const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || nav.connection?.saveData;
		paused = !!calm;
	});
	$effect(() => {
		if (!video) return;
		if (paused) video.pause();
		else video.play().catch(() => {});
	});
	const facts = $derived(block.items.filter((f) => f.title.trim() && f.text.trim()).slice(0, 3));
</script>

<section class="band pub-closing-band" id={block.id} aria-labelledby={headId}>
	<div class="panel" class:pic={!!(clip || still)} class:whole={level === 'h1'} use:panelSettle>
		{#if clip || still}
			<div class="back" aria-hidden="true">
				{#if still}
					<img
						src={photoSrc(still, 2400)}
						srcset={photoSrcset(still)}
						sizes="100vw"
						alt=""
						width={still.width}
						height={still.height}
						loading="lazy"
						decoding="async"
						style:object-position={still.position}
					/>
				{:else if clip}
					<video
						bind:this={video}
						src={clip.src}
						poster={clip.poster ?? undefined}
						muted
						loop
						playsinline
						preload="none"
						tabindex="-1"
						style:object-position={clip.objectPosition}
					></video>
				{/if}
			</div>
			<div class="scrim" aria-hidden="true"></div>
		{/if}
		<div class="in">
			<div class="words">
				<svelte:element this={level} id={headId} class="pub-display-2" use:lineReveal>
					{block.title}
				</svelte:element>
				<p class="lede">{block.lede}</p>
			</div>
			<div class="form">
				<TryForm
					layout="closing"
					idPrefix="{block.id}-try"
					values={form?.values}
					errors={form?.errors}
					problem={form?.problem ?? null}
					job={job as Choice}
					team={block.team ?? 'all'}
					sunday={shadowSunday}
				/>
			</div>
			{#if clip}
				<span class="pause">
					<IconButton
						icon={paused ? 'resume' : 'pause'}
						label={paused ? 'Play the background clip' : 'Pause the background clip'}
						aria-pressed={paused}
						onclick={() => (paused = !paused)}
					/>
				</span>
			{/if}
			{#if facts.length}
				<dl class="facts">
					{#each facts as f (f.title)}
						<div>
							<dt>{f.title}</dt>
							<dd>{f.text}</dd>
						</div>
					{/each}
				</dl>
			{/if}
		</div>
	</div>
</section>

<style>
	.band {
		padding-inline: var(--pub-panel-inset);
		padding-bottom: var(--pub-panel-inset);
		scroll-margin-top: var(--pub-anchor);
	}
	/* /try: the panel is the page and starts below the corner controls (PublicShell sets the
	   first block's top padding). */
	.panel {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		display: flex;
		align-items: center;
		min-height: calc(100svh - 2 * var(--pub-panel-inset));
		padding-block: var(--pub-section) max(var(--pub-section), var(--dock-clear));
		border-radius: var(--r-xl);
		background: var(--pub-stage);
		color: var(--pub-on-stage);
		transition: background-color var(--dur-2) var(--press);
	}
	/* The form as the whole page (/try): no section above it to keep a distance from. */
	.whole {
		padding-block: var(--pub-section-tight);
	}
	/* The picture: a little taller than the panel so it can drift a few percent with the scroll
	   (CSS scroll timeline where the browser has one; still otherwise and under reduced motion). */
	.back {
		position: absolute;
		inset: -5% 0;
	}
	.back img,
	.back video {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	/* The scrim is strong only where words sit straight on the picture: the words column (the left
	   side from 1024px, the top on a phone). Elsewhere it is light, so the photo plainly reads as a
	   photo. The form is not on the picture at all: it has its own solid card (`.pic .form`), so its
	   fields stay AA however bright the photo is. The stage is dark in both themes. Contrast of the
	   words is measured against the lightest part of the picture behind them (DESIGN.md). */
	.scrim {
		position: absolute;
		inset: 0;
		background: linear-gradient(
			180deg,
			color-mix(in srgb, var(--pub-stage) 66%, transparent) 0%,
			color-mix(in srgb, var(--pub-stage) 64%, transparent) 30%,
			color-mix(in srgb, var(--pub-stage) 26%, transparent) 55%,
			color-mix(in srgb, var(--pub-stage) 64%, transparent) 80%,
			color-mix(in srgb, var(--pub-stage) 68%, transparent) 100%
		);
	}
	/* Over a picture the quiet words are full strength: more contrast than the plain panel needs. */
	.pic .lede,
	.pic .facts dd {
		color: var(--pub-on-stage);
	}
	.pic .form {
		padding: var(--pub-panel-pad);
		border-radius: var(--r-xl);
		background: color-mix(in srgb, var(--pub-stage) 92%, var(--pub-on-stage));
		box-shadow: var(--e-3);
	}
	.pic {
		background: var(--pub-stage);
	}
	.pause {
		--icon-btn: max(44px, var(--tap));
		display: inline-flex;
		justify-self: start;
	}
	.pause :global(.ib) {
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--pub-stage) 70%, transparent);
		color: var(--pub-on-stage);
		box-shadow: 0 0 0 var(--ring-w-1) var(--pub-quiet-on-stage);
	}
	.pause :global(.ib:focus-visible) {
		outline-color: var(--pub-on-stage);
	}
	@media (prefers-reduced-motion: no-preference) {
		@supports (animation-timeline: view()) {
			.back img,
			.back video {
				animation: drift linear both;
				animation-timeline: view();
				animation-range: entry 0% exit 100%;
			}
			@keyframes drift {
				from {
					transform: translateY(-3%);
				}
				to {
					transform: translateY(3%);
				}
			}
		}
	}
	/* A touch lighter while a pointer is over it or a field inside has focus. */
	@media (hover: hover) {
		.panel:hover {
			background: color-mix(in srgb, var(--pub-stage) 93%, var(--pub-on-stage));
		}
	}
	.panel:focus-within {
		background: color-mix(in srgb, var(--pub-stage) 93%, var(--pub-on-stage));
	}
	.in {
		position: relative;
		display: grid;
		gap: var(--pub-stack-2);
		width: 100%;
		max-width: var(--pub-max);
		margin-inline: auto;
		padding-inline: var(--pub-panel-pad);
		min-width: 0;
	}
	.words {
		display: grid;
		gap: var(--pub-stack-1);
		align-content: start;
		min-width: 0;
	}
	h2 {
		color: var(--pub-on-stage);
		overflow-wrap: break-word;
	}
	.lede {
		max-width: 32rem;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--pub-quiet-on-stage);
	}
	.form {
		min-width: 0;
	}
	.facts {
		display: grid;
		margin: 0;
		max-width: 32rem;
		min-width: 0;
		font-size: var(--t-base);
	}
	.facts div {
		display: grid;
		gap: var(--s-1);
		padding-block: var(--s-4);
		border-top: 1px solid color-mix(in srgb, var(--pub-on-stage) 18%, transparent);
	}
	.facts dt {
		font-weight: var(--w-semi);
		color: var(--pub-on-stage);
	}
	.facts dd {
		margin: 0;
		line-height: var(--lh-body);
		color: var(--pub-quiet-on-stage);
	}
	/* From 1024px the gradient stays in the left half (the heading and facts sit on it) and the
	   photograph shows at full strength across the top and right edges and around the form card. */
	@media (min-width: 1024px) {
		.scrim {
			background: linear-gradient(
				90deg,
				color-mix(in srgb, var(--pub-stage) 86%, transparent) 0%,
				color-mix(in srgb, var(--pub-stage) 80%, transparent) 38%,
				color-mix(in srgb, var(--pub-stage) 12%, transparent) 56%,
				color-mix(in srgb, var(--pub-stage) 0%, transparent) 100%
			);
		}
		.panel {
			min-height: 90vh;
		}
		.in {
			grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
			grid-template-rows: auto 1fr;
			column-gap: var(--pub-stack-3);
			align-items: start;
		}
		.words {
			grid-column: 1;
			grid-row: 1;
		}
		.form {
			grid-column: 2;
			grid-row: 1 / span 2;
		}
		.facts {
			grid-column: 1;
			grid-row: 2;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.panel {
			transition: none;
		}
	}
</style>
