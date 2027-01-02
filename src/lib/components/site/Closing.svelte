<script lang="ts">
	// The foot of every public page (rebuilt 2026-12-02; the giant drifting "Crestview Media" line
	// came out the same day: too loud for the last thing on the page). It waits under the page on
	// the pale tint: as you reach the end, the page above shrinks to the gutters and rounds its
	// bottom corners, and the footer's two bands come down into place from under it. No pin and no
	// smooth-scroll library: one rAF-coalesced scroll handler writes transforms only. Reduced
	// motion, Save-Data or no script: no shrink, everything in place. Top band: who the team is and
	// the quiet links (the team's way in, the church's site, and Privacy once that page is published). Bottom band: the wordmark,
	// then Appearance and Text size. It repeats neither the Dock nor the Menu. DESIGN.md "Public shell".
	import { page } from '$app/state';
	import { footPose } from '#lib/blocks/footer.js';
	import ThemeChoice from '#lib/components/ThemeChoice.svelte';
	import TextSizeChoice from '#lib/components/TextSizeChoice.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import StudioCredit from '#lib/components/StudioCredit.svelte';
	import Logo from './Logo.svelte';

	let { back = null }: { back?: string | null } = $props();
	// Signing in or out and answering an email are one question each, so the foot keeps quiet under
	// them: just the links in a row, and no second "Team sign in" (the corner has it).
	const quiet = $derived(/^\/(go|sign-in|sign-out)(\/|$)/.test(page.url.pathname));

	let foot = $state<HTMLElement>();

	// The words drift into place as the foot comes up. Not under a page that asks one question: it is
	// short, so its foot is already on screen, and the drift would leave the first links cut off.
	$effect(() => {
		if (quiet) return;
		const el = foot;
		const main = el?.parentElement?.querySelector<HTMLElement>(':scope > main');
		if (!el || !main) return;
		const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
		const rm = matchMedia('(prefers-reduced-motion: reduce)');
		const bands = [...el.querySelectorAll<HTMLElement>('[data-depth]')];
		let live = false;
		let raf = 0;

		function reset() {
			main!.style.removeProperty('transform');
			main!.style.removeProperty('border-bottom-left-radius');
			main!.style.removeProperty('border-bottom-right-radius');
			main!.style.removeProperty('will-change');
			bands.forEach((b) => b.style.removeProperty('transform'));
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
		}
		function onScroll() {
			if (live && !raf) raf = requestAnimationFrame(frame);
		}
		function sync() {
			live = !rm.matches && !nav.connection?.saveData;
			if (!live) reset();
			else frame();
		}
		sync();
		rm.addEventListener('change', sync);
		addEventListener('scroll', onScroll, { passive: true });
		addEventListener('resize', onScroll);
		return () => {
			rm.removeEventListener('change', sync);
			removeEventListener('scroll', onScroll);
			removeEventListener('resize', onScroll);
			if (raf) cancelAnimationFrame(raf);
			reset();
		};
	});
</script>

<footer class="foot" bind:this={foot}>
	<!-- The church's name, very large, a faint backdrop behind the footer's words. Decoration: the name is
	     already read in the description and the logo. -->
	<div class="word" aria-hidden="true"><span>Crestview</span></div>
	<div class="inner" class:quiet data-depth="0.3">
		{#if !quiet}
			<p class="say">
				The AV, Creative and Worship teams at Crestview Presbyterian Church: the volunteers behind
				the sound and screens, the photos and videos, and the music.
			</p>
		{/if}
		<nav class="menu" aria-label="Footer">
			<ul>
				{#if back || !quiet}
					<li>
						<a href={back ?? '/sign-in'} data-signin-twin>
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
				{#if page.data.privacyLive}
					<li>
						<a href="/privacy" aria-current={page.url.pathname === '/privacy' ? 'page' : undefined}>
							<span>Privacy</span>
						</a>
					</li>
				{/if}
			</ul>
		</nav>
	</div>
	<div class="base" data-depth="0.13">
		<div class="mark">
			<Logo height={30} />
		</div>
		<div class="choices"><ThemeChoice /><TextSizeChoice /></div>
		<div class="made"><StudioCredit tone="pub" /></div>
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
		font-size: var(--t-2xl);
		font-weight: var(--w-medium);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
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
		font-size: var(--pub-lede);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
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
		transition: transform var(--dur-3) cubic-bezier(0.19, 1, 0.22, 1);
	}
	ul a span {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		transition:
			transform var(--dur-3) cubic-bezier(0.19, 1, 0.22, 1),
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
		border-radius: var(--r-hair);
	}
	.quiet {
		padding-block: var(--s-8) var(--s-6);
	}
	.quiet ul {
		grid-auto-flow: column;
		justify-content: start;
		column-gap: var(--s-8);
	}
	.quiet ul a {
		font-size: var(--t-base);
	}
	@media (max-width: 479.98px) {
		.quiet ul {
			grid-auto-flow: row;
		}
	}
	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-4) var(--s-8);
	}

	/* The base: a hairline, then the wordmark and the two display choices. Its bottom padding is
	   at least the Dock's clearance, so the fixed Dock never sits over a control, even at the very
	   end of the page. */
	.base {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-6) var(--pub-grid-gap);
		width: min(100% - 2 * var(--pub-gutter), var(--pub-max) - 2 * var(--pub-gutter));
		margin-inline: auto;
		padding: var(--s-6) 0 var(--dock-clear);
		border-top: 1px solid var(--pub-rule);
	}
	/* The maker's credit: the last line of the page, a full row under the wordmark. */
	.made {
		flex-basis: 100%;
	}
	/* The wordmark is a faint backdrop behind the footer's words (Nathan, 2026-12-11: the solid row
	   under the footer did not work): very large, spanning the gutters, at 5% of the text colour in
	   both themes, set into the foot of the footer. Decoration only: no pointer events, never in
	   the tab order, `aria-hidden`. Its size is a share of its own width (container units), so it
	   fits at every width and in Large text; the footer clips what overflows. The footer's own
	   content sits above it, and the Dock clearance is the base's bottom padding. */
	.word {
		container-type: inline-size;
		position: absolute;
		/* On a phone the Dock would sit over it: lift it clear of the Dock. */
		inset: auto var(--pub-gutter) calc(var(--dock-clear) - var(--s-4));
		pointer-events: none;
		user-select: none;
	}
	.word span {
		display: block;
		font-size: 22.8cqi;
		font-weight: var(--w-bold);
		line-height: 0.8; /* raw-ok: a display wordmark set solid, no token that tight */
		letter-spacing: -0.045em; /* raw-ok: display wordmark tracking, tighter than --track-tight */
		white-space: nowrap;
		color: color-mix(in srgb, var(--pub-ink) 5%, transparent);
		padding-bottom: 0.04em;
	}
	.inner,
	.base {
		position: relative;
	}
	.mark {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-weight: var(--w-semi);
		color: var(--pub-ink);
	}

	@media (min-width: 1024px) {
		.word {
			bottom: 0;
		}
		.inner:not(.quiet) {
			grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
			align-items: start;
			column-gap: var(--pub-grid-gap);
		}
		.inner:not(.quiet) .menu {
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
