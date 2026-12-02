<script lang="ts">
	// The foot of every public page (polish round, stream 3, 2026-12-02; pattern from Details
	// Vault "Footer 1"). It waits under the page on the pale tint: as you reach the end, the page
	// above shrinks to the gutters and rounds its bottom corners, the footer's two bands come down
	// into place from under it (the top band faster than the giant line), and a giant line of the
	// team's name and two approved pictures drifts along the bottom, pushed faster by scrolling
	// down, backwards by scrolling up, slower while a mouse is over it. No smooth-scroll library
	// and no pin: one rAF-coalesced scroll handler writes transforms only, and the drift sleeps
	// while the footer is off screen. Reduced motion, Save-Data or no script: no shrink, no
	// drift, everything in place. The links stay the quiet pair (the team's way in and the
	// church's site) with Appearance and Text size; it repeats neither the Dock nor the Menu,
	// and the giant line is decoration (aria-hidden), never a link. DESIGN.md "Public shell".
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { mediaRef, resolvePhoto } from '#lib/blocks/photos.js';
	import { footPose, marqueeStep } from '#lib/blocks/footer.js';
	import ThemeChoice from '#lib/components/ThemeChoice.svelte';
	import TextSizeChoice from '#lib/components/TextSizeChoice.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { photoSrc, photos } from '#lib/content/photos.js';

	let { back = null }: { back?: string | null } = $props();
	// The sign-in pages have the form itself and the corner button: no second "Team sign in" here.
	const onSignIn = $derived(
		page.url.pathname === '/sign-in' || page.url.pathname.startsWith('/sign-in/')
	);
	const pics = $derived(
		[photos.hero, photos.christmasEve].map(
			(p) => resolvePhoto(mediaRef(p), page.data.libraryPhotos) ?? p
		)
	);

	let foot = $state<HTMLElement>();
	let trackEl = $state<HTMLElement>();
	let up = $state(false);

	onMount(() => {
		const el = foot;
		const track = trackEl;
		const main = el?.parentElement?.querySelector<HTMLElement>(':scope > main');
		if (!el || !track || !main) return;
		const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
		const rm = matchMedia('(prefers-reduced-motion: reduce)');
		const bands = [...el.querySelectorAll<HTMLElement>('[data-depth]')];
		const copy = track.firstElementChild as HTMLElement | null;
		let live = false;
		let raf = 0;
		let tickRaf = 0;
		let x = 0;
		let push = 0;
		let pace = 1;
		let calm = 1;
		let lastY = scrollY;
		let lastT = performance.now();
		let prevT = lastT;
		let velocity = 0;
		let visible = false;

		function reset() {
			main!.style.removeProperty('transform');
			main!.style.removeProperty('border-bottom-left-radius');
			main!.style.removeProperty('border-bottom-right-radius');
			main!.style.removeProperty('will-change');
			bands.forEach((b) => b.style.removeProperty('transform'));
			track!.style.removeProperty('transform');
		}
		function frame() {
			raf = 0;
			if (!live) return;
			const r = el!.getBoundingClientRect();
			const gutter = parseFloat(getComputedStyle(el!).getPropertyValue('--fg')) || 16;
			const pose = footPose(r.top, r.height, innerHeight, main!.offsetWidth, gutter);
			if (pose.p > 0) {
				main!.style.willChange = 'transform';
				main!.style.transform = `scale(${pose.scale})`;
				main!.style.borderBottomLeftRadius = `${pose.radius}px`;
				main!.style.borderBottomRightRadius = `${pose.radius}px`;
			} else if (main!.style.transform) {
				reset();
			}
			bands.forEach((b) => {
				const d = Number(b.dataset.depth) || 0;
				b.style.transform = `translateY(${Math.round(pose.lift * r.height * d)}px)`;
			});
			if (!up && pose.p >= 0.3) up = true;
		}
		function onScroll() {
			const now = performance.now();
			const dt = Math.max(1, now - lastT);
			velocity = ((scrollY - lastY) / dt) * 1000;
			lastY = scrollY;
			lastT = now;
			if (live && !raf) raf = requestAnimationFrame(frame);
		}
		// The giant line's drift: one rAF loop that runs only while the footer is on screen.
		function drift(t: number) {
			tickRaf = 0;
			if (!live || !visible || !copy) return;
			const s = marqueeStep({
				x,
				push,
				pace,
				calm,
				velocity,
				width: copy.offsetWidth,
				dt: t - prevT
			});
			prevT = t;
			x = s.x;
			push = s.push;
			pace = s.pace;
			velocity *= 0.9;
			track!.style.transform = `translateX(${x.toFixed(1)}px)`;
			tickRaf = requestAnimationFrame(drift);
		}
		const io = new IntersectionObserver(([e]) => {
			visible = e.isIntersecting;
			if (visible && live && !tickRaf) {
				prevT = performance.now();
				tickRaf = requestAnimationFrame(drift);
			}
		});
		io.observe(el);
		function sync() {
			live = !rm.matches && !nav.connection?.saveData;
			if (!live) {
				reset();
				up = true;
				return;
			}
			frame();
			if (visible && !tickRaf) tickRaf = requestAnimationFrame(drift);
		}
		sync();
		const enter = (e: PointerEvent) => {
			if (e.pointerType === 'mouse') calm = 0.15;
		};
		const leave = () => (calm = 1);
		track.addEventListener('pointerenter', enter);
		track.addEventListener('pointerleave', leave);
		rm.addEventListener('change', sync);
		addEventListener('scroll', onScroll, { passive: true });
		addEventListener('resize', onScroll);
		return () => {
			io.disconnect();
			rm.removeEventListener('change', sync);
			removeEventListener('scroll', onScroll);
			removeEventListener('resize', onScroll);
			track.removeEventListener('pointerenter', enter);
			track.removeEventListener('pointerleave', leave);
			if (raf) cancelAnimationFrame(raf);
			if (tickRaf) cancelAnimationFrame(tickRaf);
			reset();
		};
	});
</script>

{#snippet line()}
	<span class="copy">
		<span class="mask"><span class="w">Crestview</span></span>
		<span class="mask">
			<span class="w pic">
				<img
					src={photoSrc(pics[0])}
					alt=""
					width="160"
					height="100"
					loading="eager"
					draggable="false"
				/>
			</span>
		</span>
		<span class="mask"><span class="w">Media</span></span>
		<span class="mask">
			<span class="w pic">
				<img
					src={photoSrc(pics[1])}
					alt=""
					width="160"
					height="100"
					loading="eager"
					draggable="false"
				/>
			</span>
		</span>
	</span>
{/snippet}

<footer class="foot" class:up bind:this={foot}>
	<div class="inner" data-depth="0.3">
		<p class="say">
			The volunteers behind the sound, the screens and the live stream at Crestview Presbyterian
			Church.
		</p>
		<nav class="menu" aria-label="Footer">
			<ul>
				{#if back || !onSignIn}
					<li>
						<a href={back ?? '/sign-in'}>
							<span>
								<Icon name={back ? 'arrow-left' : 'user'} size={20} />{back
									? 'Back to the hub'
									: 'Team sign in'}
							</span>
						</a>
					</li>
				{/if}
				<li>
					<a href="https://www.crestviewchurch.com/">
						<span>Crestview Presbyterian Church<Icon name="arrow-right" size={18} /></span>
					</a>
				</li>
			</ul>
			<div class="choices"><ThemeChoice /><TextSizeChoice /></div>
		</nav>
	</div>
	<div class="closing" data-depth="0.13" aria-hidden="true">
		<div class="marquee">
			<span class="track" bind:this={trackEl}>
				{@render line()}{@render line()}{@render line()}{@render line()}
			</span>
		</div>
	</div>
</footer>

<style>
	.foot {
		/* The gutter the page above shrinks to (read by the script). */
		--fg: var(--pub-gutter);
		position: relative;
		z-index: 0;
		background: var(--pub-tint);
		color: var(--pub-ink);
		overflow: clip;
	}
	.inner {
		display: grid;
		gap: var(--pub-stack-2);
		width: 100%;
		max-width: var(--pub-max);
		margin-inline: auto;
		padding: var(--pub-stack-3) var(--pub-gutter) var(--pub-stack-2);
	}
	.say {
		margin: 0;
		max-width: 22em;
		font-size: clamp(1.5rem, 2.6vw, 2.5rem);
		font-weight: 500;
		line-height: 1.12;
		letter-spacing: -0.02em;
		text-wrap: balance;
	}
	.menu {
		display: grid;
		gap: var(--s-6);
		align-content: start;
	}
	ul {
		list-style: none;
		margin: calc(var(--s-2) * -1) 0;
		padding: 0;
		display: grid;
		justify-items: start;
	}
	/* Footer 1's links: a full-width row each, a short line drawing in from the left on hover
	   and keyboard focus while the label steps right, and the other link dimming. */
	ul a {
		position: relative;
		display: block;
		min-height: var(--tap);
		padding-block: var(--s-2);
		font-size: clamp(1.125rem, 1.6vw, 1.375rem);
		font-weight: 600;
		line-height: 1.25;
		color: var(--pub-ink);
		text-decoration: none;
	}
	ul a::before {
		content: '';
		position: absolute;
		top: 50%;
		left: 0;
		width: 0.9em;
		height: 2px;
		background: currentColor;
		transform: translateY(-50%) scaleX(0);
		transform-origin: left center;
		transition: transform 500ms cubic-bezier(0.19, 1, 0.22, 1);
	}
	ul a span {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		transition:
			transform 500ms cubic-bezier(0.19, 1, 0.22, 1),
			opacity var(--dur-2) ease;
	}
	@media (hover: hover) {
		ul:has(a:hover) a:not(:hover) span {
			opacity: 0.55;
		}
		ul a:hover::before {
			transform: translateY(-50%) scaleX(1);
		}
		ul a:hover span {
			transform: translateX(1.3em);
		}
	}
	ul a:focus-visible {
		outline: none;
	}
	ul a:focus-visible::before {
		transform: translateY(-50%) scaleX(1);
	}
	ul a:focus-visible span {
		transform: translateX(1.3em);
		outline: 3px solid var(--acc);
		outline-offset: 4px;
		border-radius: 2px;
	}
	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-4) var(--s-8);
	}

	/* The giant line: the team's name and two pictures, four identical copies drifting left.
	   Its frame is at least as tall as the Dock's clearance, so the fixed Dock never sits over a
	   control above it, even at the very end of the page. */
	.closing {
		padding-bottom: var(--dock-clear);
	}
	.marquee {
		overflow: hidden;
		padding-top: 0.06em;
		font-size: clamp(4rem, 15vw, 13rem);
		line-height: 0.9;
		white-space: nowrap;
		user-select: none;
	}
	.track {
		display: flex;
		width: max-content;
	}
	.copy {
		display: flex;
		flex: none;
		align-items: center;
		gap: 0.2em;
		padding-right: 0.2em;
	}
	.mask {
		display: block;
		overflow: hidden;
		margin: -0.15em -0.06em;
	}
	.w {
		display: block;
		padding: 0.15em 0.06em;
		font-family: var(--sans);
		font-weight: 600;
		letter-spacing: -0.05em;
		color: var(--pub-ink);
	}
	.pic img {
		display: block;
		width: auto;
		max-width: none;
		height: 0.72em;
		aspect-ratio: 16 / 10;
		object-fit: cover;
		border-radius: 0.12em;
	}
	/* The words rise out of their masks once the footer is a third of the way in (before then
	   they wait below, only with scripts on and motion allowed). */
	@media (prefers-reduced-motion: no-preference) {
		:global(html.js:not(.calm)) .w {
			transform: translateY(110%);
			transition: transform 1.3s cubic-bezier(0.215, 0.61, 0.355, 1);
		}
		:global(html.js:not(.calm)) .copy > .mask:nth-child(2) .w {
			transition-delay: 60ms;
		}
		:global(html.js:not(.calm)) .copy > .mask:nth-child(3) .w {
			transition-delay: 120ms;
		}
		:global(html.js:not(.calm)) .copy > .mask:nth-child(4) .w {
			transition-delay: 180ms;
		}
		:global(html.js:not(.calm)) .up .w {
			transform: none;
		}
	}

	@media (min-width: 900px) {
		.inner {
			grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
			align-items: start;
			column-gap: var(--pub-grid-gap);
		}
		.menu {
			justify-self: end;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		ul a::before,
		ul a span {
			transition: none;
		}
	}
</style>
