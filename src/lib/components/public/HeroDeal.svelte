<script lang="ts" module>
	import { dealSlug, mayDeal } from './deal.js';

	// Back and forward: SvelteKit handles them from a popstate, so note when one just happened.
	let poppedAt = -1e9;
	if (typeof window !== 'undefined') {
		addEventListener('popstate', () => (poppedAt = performance.now()), { passive: true });
	}
	const KEY = 'hub-deal:';

	const read = (slug: string): boolean => {
		try {
			return sessionStorage.getItem(KEY + slug) === '1';
		} catch {
			return false;
		}
	};
	const write = (slug: string) => {
		try {
			sessionStorage.setItem(KEY + slug, '1');
		} catch {
			/* private window: it may play again */
		}
	};

	/** True when this page load should open with the deal (browser only; false on the server). */
	export function shouldDeal(pathname: string): boolean {
		if (typeof window === 'undefined') return false;
		const nav = performance.getEntriesByType('navigation')[0] as
			PerformanceNavigationTiming | undefined;
		const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
		return mayDeal({
			reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
			saveData: !!conn?.saveData,
			slug: dealSlug(pathname),
			history:
				performance.now() - poppedAt < 1500 ||
				(performance.now() < 4000 && nav?.type === 'back_forward'),
			alreadyPlayed: read(dealSlug(pathname)),
			scrollY: window.scrollY,
			preview: pathname.startsWith('/preview')
		});
	}
</script>

<script lang="ts">
	// The inner-page hero "deal": a few approved photos rise one after another into a loose stack
	// while a counter runs and a hairline fills the top; then the front card flies (FLIP) into
	// the page's real hero picture, the rest drop away and the overlay goes. About 2.5s. The page
	// is in the DOM and readable underneath the whole time; this layer is aria-hidden and never
	// takes a pointer event. GSAP only through loadMotion(), reverted on destroy.
	import { onMount } from 'svelte';
	import { photoSrc, type Photo } from '#lib/content/photos.js';
	import { dealPlan } from './deal.js';
	import { loadMotion } from './gsap.js';

	let {
		target,
		images,
		slug,
		ondone
	}: { target: HTMLElement; images: Photo[]; slug: string; ondone: () => void } = $props();

	let root = $state<HTMLElement>();
	let line = $state<HTMLElement>();
	let count = $state<HTMLElement>();
	let cards = $state<HTMLElement[]>([]);

	const STEP = 0.28;
	const FLY_AT = 1.3;

	onMount(() => {
		let revert: (() => void) | undefined;
		// Someone who scrolls straight away is not waiting for the show.
		const bail = () => {
			if (scrollY > 50) ondone();
		};
		addEventListener('scroll', bail, { passive: true });
		let gone = false;
		const plan = dealPlan(slug, images.length);
		const imgs = cards.map((c) => c.querySelector('img') as HTMLImageElement);
		const ready = Promise.race([
			Promise.all(imgs.map((i) => i.decode().catch(() => undefined))),
			new Promise((r) => setTimeout(r, 700))
		]);
		Promise.all([loadMotion(), ready])
			.then(([{ gsap }]) => {
				if (gone || !root || !line || !count) return;
				const lineEl = line;
				const countEl = count;
				write(slug);
				const vw = innerWidth;
				const vh = innerHeight;
				const h = Math.min(vh * 0.54, 520, (vw - 48) * 1.25);
				const w = h * 0.8;
				const cx = vw >= 1024 ? vw * 0.72 : vw / 2;
				const cy = vh * 0.5;
				const radius = getComputedStyle(target).borderTopLeftRadius;
				const front = cards[cards.length - 1];
				const others = cards.slice(0, -1);
				const proxy = { v: 0 };

				const ctx = gsap.context(() => {
					target.style.opacity = '0';
					cards.forEach((c, i) => {
						gsap.set(c, {
							width: w,
							height: h,
							x: cx - w / 2 + plan[i].dx * w,
							y: vh + 80,
							rotation: plan[i].rot * 1.8,
							skewY: plan[i].bend,
							transformPerspective: 900,
							autoAlpha: 1
						});
					});
					const tl = gsap.timeline({
						onComplete: () => {
							target.style.opacity = '';
							ondone();
						}
					});
					cards.forEach((c, i) => {
						tl.to(
							c,
							{
								y: cy - h / 2 + plan[i].dy * h,
								rotation: plan[i].rot,
								skewY: 0,
								duration: 1,
								ease: 'expo.out'
							},
							i * STEP
						);
					});
					tl.to(
						proxy,
						{
							v: 100,
							duration: 1.4,
							ease: 'power2.out',
							onUpdate: () => {
								countEl.textContent = String(Math.round(proxy.v));
							}
						},
						0
					);
					tl.fromTo(lineEl, { scaleX: 0 }, { scaleX: 1, duration: 2.5, ease: 'none' }, 0);
					// FLIP: the front card to the real picture's box, measured as the flight starts.
					tl.to(
						front,
						{
							x: () => target.getBoundingClientRect().left,
							y: () => target.getBoundingClientRect().top,
							width: () => target.getBoundingClientRect().width,
							height: () => target.getBoundingClientRect().height,
							rotation: 0,
							borderRadius: radius,
							duration: 1.2,
							ease: 'expo.inOut'
						},
						FLY_AT
					);
					tl.to(imgs[imgs.length - 1], { scale: 1.18, duration: 1.2, ease: 'expo.inOut' }, FLY_AT);
					tl.to(
						others,
						{
							y: vh + 140,
							rotation: '+=9',
							duration: 0.7,
							ease: 'power3.in',
							stagger: { each: 0.045, from: 'end' }
						},
						FLY_AT + 0.1
					);
					tl.to(countEl, { autoAlpha: 0, duration: 0.3 }, FLY_AT + 0.7);
				}, root);
				revert = () => {
					ctx.revert();
					target.style.opacity = '';
				};
			})
			.catch(() => {
				/* no GSAP: the page simply shows */
				ondone();
			});
		return () => {
			gone = true;
			removeEventListener('scroll', bail);
			revert?.();
		};
	});
</script>

<div class="deal" bind:this={root} aria-hidden="true">
	<span class="line" bind:this={line}></span>
	{#each images as p, i (p.stem)}
		<div class="card" bind:this={cards[i]}>
			<img
				src={photoSrc(p, 1200)}
				alt=""
				width={p.width}
				height={p.height}
				loading="eager"
				decoding="async"
				style:object-position={p.position}
			/>
		</div>
	{/each}
	<span class="count" bind:this={count}>0</span>
</div>

<style>
	.deal {
		position: fixed;
		inset: 0;
		z-index: 20;
		overflow: hidden;
		pointer-events: none;
	}
	.line {
		position: absolute;
		inset: 0 0 auto 0;
		height: 1px;
		background: var(--sky);
		transform-origin: left center;
		transform: scaleX(0);
	}
	.card {
		position: absolute;
		top: 0;
		left: 0;
		overflow: hidden;
		border-radius: var(--r-lg);
		background: var(--sf2);
		box-shadow: 0 24px 48px -20px rgba(2, 16, 40, 0.45);
		opacity: 0;
		will-change: transform;
	}
	.card img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.count {
		position: absolute;
		right: var(--public-pad);
		bottom: 6.5rem;
		font-family: var(--serif);
		font-weight: 300;
		font-size: clamp(4rem, 10vw, 9rem);
		line-height: 1;
		letter-spacing: -0.03em;
		font-variant-numeric: tabular-nums;
		color: var(--ink);
	}
	@media (min-width: 1024px) {
		.count {
			bottom: 1rem;
		}
	}
</style>
