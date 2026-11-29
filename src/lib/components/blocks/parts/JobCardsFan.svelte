<script lang="ts">
	// The AV jobs as a fan of overlapping, tilted cards (home). Photo cards open a quick
	// look; solid panels carry a big figure. From 1024px: moving across the row raises the
	// card under the pointer (straight, larger, neighbours step aside; GSAP elastic), and
	// keyboard focus does the same. Below 1024px: a scroll-snap deck, one card at a time,
	// with Previous and Next buttons and no tilt. Reduced motion: no tween. GSAP loads in
	// onMount only (DESIGN.md "Motion").
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { aside, DEFAULT_PANELS, fanCards, portionIndex } from '#lib/blocks/fan.js';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { JobCardsBlock, JobItem } from '#lib/blocks/types.js';
	import { loadMotion } from '#lib/components/public/gsap.js';
	import Icon from '#lib/components/Icon.svelte';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import { Button, IconButton, SectionHeader, Sheet } from '#lib/components/ui/index.js';
	import { jobIcon } from '#lib/content/jobs.js';

	let { block }: { block: JobCardsBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const cards = $derived(fanCards(block.jobs, block.panels ?? DEFAULT_PANELS));
	const firstSentence = (t: string) => t.split(/(?<=\.)\s/)[0];

	let row = $state<HTMLUListElement>();
	let lookOpen = $state(false);
	let look = $state<JobItem>();
	let at = $state(0);

	function openLook(job: JobItem) {
		look = job;
		lookOpen = true;
	}

	// ---- phones: the deck ----
	function stepDeck(by: -1 | 1) {
		const first = row?.querySelector<HTMLElement>('li');
		if (!row || !first) return;
		const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
		row.scrollBy({ left: by * (first.offsetWidth + 12), behavior: reduce ? 'auto' : 'smooth' });
	}
	function onDeckScroll() {
		const first = row?.querySelector<HTMLElement>('li');
		if (!row || !first) return;
		at = Math.round(row.scrollLeft / (first.offsetWidth + 12));
	}

	// ---- desktop: the fan ----
	onMount(() => {
		let alive = true;
		let mm: { revert: () => void } | undefined;
		loadMotion()
			.then(({ gsap }) => {
				if (!alive || !row) return;
				const items = [...row.querySelectorAll<HTMLElement>('li.card')];
				const m = gsap.matchMedia();
				mm = m;
				m.add(
					{
						fan: '(min-width: 1024px) and (prefers-reduced-motion: no-preference)',
						pointer: '(hover: hover) and (pointer: fine)'
					},
					(ctx) => {
						const { fan, pointer } = ctx.conditions as Record<string, boolean>;
						if (!fan || !row) return;
						const tilt = items.map((el) => Number(el.dataset.tilt));
						gsap.set(items, { rotation: (i) => tilt[i], zIndex: (i) => i });
						let current: number | null = null;
						const go = (i: number | null) => {
							if (i === current) return;
							current = i;
							items.forEach((el, j) => {
								gsap.set(el, { zIndex: j === i ? 20 : j });
								gsap.to(el, {
									rotation: j === i ? 0 : tilt[j],
									scale: j === i ? 1.08 : 1,
									xPercent: aside(j, i),
									duration: 0.8,
									ease: 'elastic.out(1, 0.75)',
									overwrite: 'auto'
								});
							});
						};
						const onMove = (e: PointerEvent) => {
							const r = row!.getBoundingClientRect();
							go(portionIndex(e.clientX, r.left, r.width, items.length));
						};
						const onLeave = () => go(null);
						const onFocusIn = (e: FocusEvent) => {
							const li = (e.target as HTMLElement).closest('li.card');
							const i = li ? items.indexOf(li as HTMLElement) : -1;
							go(i >= 0 ? i : null);
						};
						const onFocusOut = (e: FocusEvent) => {
							if (!row!.contains(e.relatedTarget as Node | null)) go(null);
						};
						if (pointer) {
							row.addEventListener('pointermove', onMove);
							row.addEventListener('pointerleave', onLeave);
						}
						row.addEventListener('focusin', onFocusIn);
						row.addEventListener('focusout', onFocusOut);
						return () => {
							row?.removeEventListener('pointermove', onMove);
							row?.removeEventListener('pointerleave', onLeave);
							row?.removeEventListener('focusin', onFocusIn);
							row?.removeEventListener('focusout', onFocusOut);
						};
					}
				);
			})
			.catch(() => {});
		return () => {
			alive = false;
			mm?.revert();
		};
	});
</script>

<section class="fan-block" id={block.id} aria-labelledby={headId}>
	<SectionHeader
		display
		id={headId}
		title={block.title}
		lede={block.lede}
		link={block.link ?? undefined}
	/>

	<div class="wrap">
		<ul
			class="row"
			role="list"
			bind:this={row}
			onscroll={onDeckScroll}
			style:--n={cards.length}
			aria-label="The AV jobs and what they ask"
		>
			{#each cards as card, i (i)}
				<li class="card" data-tilt={card.tilt} style:--tilt="{card.tilt}deg">
					{#if card.kind === 'job'}
						{@const job = card.job}
						<button
							type="button"
							class="face photo"
							aria-haspopup="dialog"
							onclick={() => openLook(job)}
						>
							<span class="shot">
								<PhotoPlaceholder
									tone={job.key}
									icon={jobIcon[job.key]}
									photo={resolvePhoto(job.photo, page.data.libraryPhotos)}
									sizes="(min-width: 1024px) 20vw, 76vw"
								/>
							</span>
							<span class="bar" style:background="var(--{job.key})"></span>
							<span class="cap">
								<span class="nm">{job.name}</span>
								<span class="ln">{firstSentence(job.text)}</span>
							</span>
						</button>
					{:else}
						<div class="face panel" style:background="var(--{card.tone}solid)">
							<span class="big">{card.panel.big}</span>
							<span class="say">{card.panel.text}</span>
						</div>
					{/if}
				</li>
			{/each}
		</ul>

		<div class="deck-nav">
			<IconButton
				icon="arrow-left"
				label="Previous card"
				disabled={at <= 0}
				onclick={() => stepDeck(-1)}
			/>
			<span class="count" aria-live="polite">
				Card {Math.min(at + 1, cards.length)} of {cards.length}
			</span>
			<IconButton
				icon="arrow-right"
				label="Next card"
				disabled={at >= cards.length - 1}
				onclick={() => stepDeck(1)}
			/>
		</div>
	</div>

	<div data-no-reveal>
		<Sheet bind:open={lookOpen} title={look?.name ?? ''}>
			{#if look}
				<div class="look">
					<p>{look.text}</p>
					<p><strong>On a Sunday.</strong> {look.when}</p>
					<p><strong>To start.</strong> {look.need}</p>
					<p class="time"><Icon name="clock" size={18} />{look.time}</p>
				</div>
			{/if}
			{#snippet footer()}
				{#if look}
					<Button href="/try?job={look.key}" iconEnd="arrow-right">Try {look.name}</Button>
					<Button href="/learn" variant="quiet">Watch a video first</Button>
				{/if}
			{/snippet}
		</Sheet>
	</div>
</section>

<style>
	.fan-block {
		scroll-margin-top: var(--sticky-top);
		display: grid;
		gap: var(--s-5);
	}
	.wrap {
		container-type: inline-size;
	}
	/* ---------- Phones and tablets: a scroll-snap deck, no tilt ---------- */
	.row {
		list-style: none;
		margin: 0;
		padding: var(--s-2) 0 var(--s-3);
		display: flex;
		gap: 12px;
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		scrollbar-width: none;
	}
	.card {
		flex: 0 0 min(76cqw, 320px);
		scroll-snap-align: center;
		aspect-ratio: 3 / 4;
	}
	.face {
		display: flex;
		flex-direction: column;
		width: 100%;
		height: 100%;
		margin: 0;
		padding: 0;
		border: 0;
		border-radius: var(--r-xl);
		overflow: hidden;
		text-align: left;
		font: inherit;
		color: var(--ink);
	}
	.photo {
		background: var(--sf);
		box-shadow: var(--e-2);
		cursor: pointer;
		transition: box-shadow var(--dur-2) var(--ease-out);
	}
	.photo:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 3px;
	}
	.shot {
		flex: 1 1 0;
		min-height: 0;
		overflow: hidden;
	}
	.shot :global(.photo),
	.shot :global(.ph) {
		border-radius: 0;
		height: 100%;
	}
	.bar {
		flex: none;
		height: 6px;
	}
	.cap {
		flex: none;
		display: grid;
		gap: var(--s-1);
		padding: var(--s-3) var(--s-4) var(--s-4);
	}
	.nm {
		font-size: var(--t-md);
		font-weight: 700;
	}
	.ln {
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		color: var(--ink2);
		line-height: 1.4;
	}
	.panel {
		justify-content: flex-end;
		gap: var(--s-2);
		padding: var(--s-5);
		color: #fff;
		box-shadow: var(--e-2);
	}
	.big {
		font-family: var(--serif);
		font-weight: 600;
		font-size: clamp(4rem, 22cqw, 6.5rem);
		line-height: 0.95;
		letter-spacing: -0.02em;
	}
	.say {
		font-size: var(--t-md);
		font-weight: 700;
		line-height: 1.25;
	}
	.deck-nav {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-4);
	}
	.deck-nav :global(.ib) {
		background: var(--sf);
		box-shadow: 0 0 0 1px var(--ln);
		color: var(--ink);
		border-radius: 999px;
	}
	.count {
		min-width: 9ch;
		text-align: center;
		color: var(--ink2);
		font-size: var(--t-base);
	}
	.look {
		display: grid;
		gap: var(--s-3);
		line-height: 1.5;
	}
	.look p {
		margin: 0;
	}
	.time {
		display: flex;
		align-items: flex-start;
		gap: var(--s-2);
	}
	.time :global(svg) {
		flex: none;
		margin-top: 3px;
		color: var(--ink3);
	}

	/* ---------- From 1024px: the fan ---------- */
	@media (min-width: 1024px) {
		.row {
			justify-content: center;
			overflow: visible;
			scroll-snap-type: none;
			gap: 0;
			padding: var(--s-6) 0;
		}
		.card {
			flex: 0 0 min(calc((100cqw + (var(--n) - 1) * 6cqw) / var(--n)), 17rem);
			margin-left: -6cqw;
			scroll-snap-align: none;
			transform: rotate(var(--tilt));
			will-change: transform;
		}
		.card:first-child {
			margin-left: 0;
		}
		.deck-nav {
			display: none;
		}
	}
	@media (hover: hover) and (min-width: 1024px) {
		.photo:hover {
			box-shadow: var(--e-3);
		}
	}
</style>
