<script lang="ts">
	// "Your first Sunday" as stacked panels (polish round, stream 3, 2026-12-02). It carries on
	// the dark path band above it ("You will never be guessing"), so the two read as one story:
	// how you learn, then how your first Sunday goes. Each step is one light panel: its picture,
	// a quiet numeral, the title, the words and the time as a pill ({streamTimes} stays live).
	// From 1024px with motion allowed the panels stick under the corners (CSS sticky, never a
	// pin) and each new one slides up over the last, which tips back round its foot, shrinks,
	// dims and fades (`panelPose`, one rAF-coalesced scroll handler, transform and opacity
	// only). Below 1024px they are plain stacked cards that grow a little as they arrive. With no
	// script or with reduced motion: plain stacked cards, nothing moves. The band rounds its
	// bottom corners as it leaves into the pictures. More detail (2026-12-03): a step may list up
	// to four "what happens" lines (`points`, a tick beside each) and name a drawn hub screen
	// (`screen`), which rises out of the picture's lower corner in the generic phone, placeholder
	// data only, like the path band's cards. When and Where (2026-12-03, wave 2.7): the time pill
	// is labelled "When"; a step with `place` adds a "Where" pill (the rooms, from {rooms}), an
	// optional line of directions (`find`, nothing while empty) and a quiet "Add to calendar"
	// link to the existing /this-sunday.ics. No rooms from the Sheet: no Where pill, never an
	// empty one.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import '../../public/round-edge.css';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import { enterProgress, panelPose, retireProgress } from '#lib/blocks/stack.js';
	import { fillTokens } from '#lib/blocks/tokens.js';
	import type { StepsBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import DeviceFrame from '#lib/components/public/DeviceFrame.svelte';
	import PreviewScreen from '#lib/components/public/preview/PreviewScreen.svelte';
	import { previewFixture } from '#lib/content/preview-fixture.js';
	import { thisSunday as fallbackSunday } from '#lib/content/hub.js';
	import { photoSrc, photoSrcset } from '#lib/content/photos.js';

	let { block }: { block: StepsBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const thisSunday = $derived(page.data.sunday ?? fallbackSunday);
	const streamTimes = $derived(
		thisSunday.services.map((s) => `${s.name} at ${s.time}`).join(' and ')
	);
	// The distinct rooms, in service order, joined in words ("A and B").
	const rooms = $derived.by(() => {
		const list = [
			...new Set(thisSunday.services.map((s) => (s.room ?? '').trim()).filter(Boolean))
		];
		return list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : (list[0] ?? '');
	});
	const steps = $derived(
		block.items.map((it, i) => ({
			title: it.title,
			text: it.text,
			num: String(i + 1).padStart(2, '0'),
			time: it.time ? fillTokens(it.time, { streamTimes }) : '',
			place: it.place ? fillTokens(it.place, { rooms }).trim() : '',
			find: it.find?.trim() ?? '',
			points: it.points ?? [],
			screen: it.screen || null,
			photo: resolvePhoto(it.photo, page.data.libraryPhotos)
		}))
	);

	let list = $state<HTMLElement>();

	onMount(() => {
		const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
		const rm = matchMedia('(prefers-reduced-motion: reduce)');
		const wide = matchMedia('(min-width: 1024px)');
		let raf = 0;
		let on = false;

		function clear() {
			list?.querySelectorAll<HTMLElement>('.inner').forEach((el) => {
				el.style.removeProperty('transform');
				el.style.removeProperty('opacity');
				el.style.removeProperty('visibility');
				el.style.removeProperty('--veil');
			});
		}
		function frame() {
			raf = 0;
			if (!list) return;
			const shells = [...list.children] as HTMLElement[];
			const view = innerHeight;
			const stick = wide.matches ? parseFloat(getComputedStyle(shells[0]).top) || 0 : 0;
			shells.forEach((shell, i) => {
				const inner = shell.querySelector<HTMLElement>('.inner');
				if (!inner) return;
				const next = shells[i + 1];
				const retire =
					wide.matches && next ? retireProgress(next.getBoundingClientRect().top, stick, view) : 0;
				const p = panelPose(
					enterProgress(shell.getBoundingClientRect().top, view),
					retire,
					i === 0
				);
				inner.style.transform = `translateY(${p.y}%) scale(${p.scale}) rotateX(${p.tilt}deg)`;
				inner.style.opacity = String(p.opacity);
				inner.style.visibility = retire >= 1 ? 'hidden' : '';
				inner.style.setProperty('--veil', String(p.veil));
			});
		}
		const queue = () => {
			if (on && !raf) raf = requestAnimationFrame(frame);
		};
		function sync() {
			on = !rm.matches && !nav.connection?.saveData;
			if (on) queue();
			else clear();
		}
		sync();
		rm.addEventListener('change', sync);
		wide.addEventListener('change', sync);
		addEventListener('scroll', queue, { passive: true });
		addEventListener('resize', queue);
		return () => {
			rm.removeEventListener('change', sync);
			wide.removeEventListener('change', sync);
			removeEventListener('scroll', queue);
			removeEventListener('resize', queue);
			if (raf) cancelAnimationFrame(raf);
		};
	});
</script>

<section
	class="stack edge-bottom-before"
	id={block.id}
	aria-labelledby={headId}
	data-ground="stage"
>
	{#if block.title}<h2 id={headId} class="pub-display-2">{block.title}</h2>{/if}
	<ol bind:this={list}>
		{#each steps as s, i (i)}
			<li class="shell">
				<article class="inner">
					<div class="media">
						{#if s.photo}
							<img
								src={photoSrc(s.photo, 1200)}
								srcset={photoSrcset(s.photo)}
								sizes="(min-width: 1024px) 50vw, 92vw"
								alt={s.photo.alt}
								loading="lazy"
								decoding="async"
								style:object-position={s.photo.position}
							/>
						{:else}
							<span class="big" aria-hidden="true">{s.num}</span>
						{/if}
						{#if s.screen}
							<div class="phone">
								<DeviceFrame label={previewFixture.describe[s.screen]}>
									<PreviewScreen kind={s.screen} />
								</DeviceFrame>
							</div>
						{/if}
					</div>
					<div class="words">
						<p class="num" aria-hidden="true">{s.num}</p>
						<h3>{s.title}</h3>
						<p class="text">{s.text}</p>
						{#if s.points.length}
							<ul class="points">
								{#each s.points as point (point)}
									<li>
										<span class="tick"><Icon name="check" size={14} stroke={2.5} /></span>{point}
									</li>
								{/each}
							</ul>
						{/if}
						{#if s.place}
							<dl class="facts">
								{#if s.time}
									<div class="pill">
										<Icon name="clock" size={16} />
										<dt>When</dt>
										<dd>{s.time}</dd>
									</div>
								{/if}
								<div class="pill">
									<Icon name="pin" size={16} />
									<dt>Where</dt>
									<dd>{s.place}</dd>
								</div>
							</dl>
							{#if s.find}<p class="find">{s.find}</p>{/if}
							<a class="cal" href="/this-sunday.ics" download>
								<Icon name="calendar" size={18} />Add to calendar
							</a>
						{:else if s.time}
							<span class="pill"><Icon name="clock" size={16} />{s.time}</span>
						{/if}
					</div>
				</article>
			</li>
		{/each}
	</ol>
</section>

<style>
	.stack {
		position: relative;
		isolation: isolate;
		display: grid;
		gap: var(--pub-stack-2);
		padding-block: var(--pub-section);
		scroll-margin-top: var(--pub-anchor);
		color: var(--pub-on-stage);
		min-width: 0;
	}
	/* Right after the joined hub band it carries the same story on, flush (DESIGN.md "Spacing system"). */
	:global(section[data-joined]) + .stack {
		padding-top: 0;
	}
	.stack::before {
		content: '';
		position: absolute;
		z-index: -1;
		inset: 0 calc(50% - 50vw);
		background: var(--pub-stage);
	}
	h2 {
		color: var(--pub-on-stage);
		overflow-wrap: break-word;
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--pub-grid-gap);
	}
	.shell {
		perspective: 1200px;
		min-width: 0;
	}
	.inner {
		--veil: 0;
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		overflow: hidden;
		border-radius: calc(var(--r-xl) + var(--r-xs));
		background: var(--pub-paper);
		color: var(--pub-ink);
		transform-origin: 50% 100%;
		will-change: transform, opacity;
	}
	/* The veil dims a panel as the next one covers it. */
	.inner::after {
		content: '';
		position: absolute;
		inset: 0;
		background: var(--pub-stage);
		opacity: var(--veil);
		pointer-events: none;
	}
	.media {
		position: relative;
		aspect-ratio: 16 / 10;
		margin: var(--s-2) var(--s-2) 0;
		overflow: hidden;
		border-radius: var(--r-xl);
		background: var(--pub-tint);
	}
	.media img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	/* The phone rises out of the picture's lower right corner: only its top shows. */
	.media:has(.phone)::after {
		content: '';
		position: absolute;
		inset: 0;
		background: linear-gradient(
			to top left,
			color-mix(in srgb, var(--pub-stage) 55%, transparent),
			transparent 60%
		);
		pointer-events: none;
	}
	.phone {
		--frame-w: 100%;
		position: absolute;
		z-index: 1;
		right: 6%;
		top: 22%;
		width: clamp(120px, 34%, 230px);
	}
	.points {
		display: grid;
		width: 100%;
		max-width: 32em;
		margin: 0;
		padding: 0;
		list-style: none;
		border-top: 1px solid var(--pub-rule);
	}
	.points li {
		display: grid;
		grid-template-columns: auto 1fr;
		align-items: start;
		gap: var(--s-3);
		padding-block: var(--s-3);
		line-height: var(--lh-body);
		border-bottom: 1px solid var(--pub-rule);
	}
	.tick {
		display: grid;
		place-items: center;
		width: 24px;
		height: 24px;
		margin-top: -1px;
		border-radius: 50%;
		background: var(--pub-tint);
		color: var(--pub-ink);
	}
	.big {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		font-size: clamp(
			5rem,
			14vw,
			11rem
		); /* raw-ok: clamp tied to viewport height or container width, no --pub step (reported) */
		font-weight: var(--w-medium);
		letter-spacing: var(--track-tight);
		color: var(--pub-quiet);
	}
	.words {
		display: grid;
		align-content: start;
		justify-items: start;
		gap: var(--s-3);
		padding: var(--pub-card-pad);
		min-width: 0;
	}
	.num {
		margin: 0;
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
		color: var(--pub-quiet);
	}
	h3 {
		margin: 0;
		font-size: var(--pub-statement);
		font-weight: var(--w-medium);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		text-wrap: balance;
	}
	.text {
		margin: 0;
		max-width: 30em;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--ink2);
		text-wrap: pretty;
	}
	.pill {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 36px;
		padding: var(--s-1h) var(--s-4);
		border-radius: var(--r-pill);
		background: var(--pub-tint);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	/* When and Where: two labelled pills, one above the other on a phone, side by side from 1024px. */
	.facts {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-2);
		margin: 0;
		min-width: 0;
	}
	.facts .pill {
		align-items: flex-start;
		padding-block: var(--s-3);
		border-radius: var(--r-lg);
		line-height: var(--lh-head);
		min-width: 0;
	}
	.facts .pill :global(svg) {
		flex: none;
		margin-top: var(--s-h);
	}
	.facts dt {
		flex: none;
		color: var(--pub-quiet);
	}
	.facts dd {
		margin: 0;
		min-width: 0;
		overflow-wrap: break-word;
	}
	.find {
		margin: 0;
		max-width: 30em;
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.cal {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-4);
		border-radius: var(--r-pill);
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--pub-rule);
		color: var(--pub-ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-decoration: none;
	}
	@media (hover: hover) {
		.cal:hover {
			background: var(--pub-tint);
		}
	}
	.cal:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 3px;
	}

	@media (min-width: 1024px) {
		.facts {
			flex-direction: row;
			flex-wrap: wrap;
		}
		.inner {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			min-height: min(70svh, 600px);
		}
		.media {
			aspect-ratio: auto;
			margin: var(--s-2) 0 var(--s-2) var(--s-2);
		}
		.words {
			align-content: center;
			padding: clamp(var(--s-8), 4vw, var(--s-16));
		}
		/* Stacked: each panel sticks under the corners and the next slides over it. */
		:global(html.js:not(.calm)) .shell {
			position: sticky;
			top: calc(var(--sticky-top) + 2svh);
		}
		:global(html.js:not(.calm)) ol {
			gap: 28svh;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.inner {
			will-change: auto;
		}
	}
</style>
