<script lang="ts">
	// The foot of every public page, navy in both themes: a call to action, a site index, the
	// fine print, and "Crestview Media" at poster size, cropped by the bottom edge and dealt up
	// letter by letter when it scrolls into view. See docs/DESIGN.md "Public shell".
	import { onMount } from 'svelte';
	import { dockState } from './dock-state.svelte.js';
	import { page } from '$app/state';
	import ThemeChoice from '#lib/components/ThemeChoice.svelte';
	import TextSizeChoice from '#lib/components/TextSizeChoice.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { navItems } from '#lib/content/hub.js';
	import { tryHref } from '#lib/content/involved.js';

	let {
		headline = 'Come and try a Sunday',
		line = 'Sit beside someone who knows. See if you like it.'
	}: { headline?: string; line?: string } = $props();

	const signedIn = $derived(Boolean(page.data.signedIn));
	const places = [
		...navItems.map((n) => ({ href: n.href, label: n.label })),
		{ href: '/watch', label: 'Watch live' }
	];

	// The poster's two words, as letters, so each can be dealt up on its own.
	const words = ['Crestview', 'Media'];
	let poster = $state<HTMLElement>();
	let armed = $state(false);
	let shown = $state(false);
	let index = $state<HTMLElement>();
	// The Dock steps away while the site index is on screen or already scrolled past, so it
	// never sits on the poster.
	onMount(() => {
		if (!index || typeof IntersectionObserver === 'undefined') return;
		const dockIo = new IntersectionObserver(([e]) => {
			dockState.hidden = e.isIntersecting || e.boundingClientRect.top < 0;
		});
		dockIo.observe(index);
		return () => {
			dockIo.disconnect();
			dockState.hidden = false;
		};
	});
	onMount(() => {
		armed = true;
		if (!poster || typeof IntersectionObserver === 'undefined') {
			shown = true;
			return;
		}
		const io = new IntersectionObserver(
			(entries) => {
				if (entries.some((e) => e.isIntersecting)) {
					shown = true;
					io.disconnect();
				}
			},
			{ threshold: 0.2 }
		);
		io.observe(poster);
		return () => io.disconnect();
	});
</script>

<footer class="foot">
	<div class="inner">
		<section class="cta" aria-labelledby="closing-h">
			<h2 id="closing-h">{headline}</h2>
			<p class="line">{line}</p>
			<div class="acts">
				<a href={tryHref} class="primary">
					Try a Sunday<Icon name="arrow-right" size={20} stroke={2.2} />
				</a>
				<a href="/jobs" class="ghost">See the four jobs</a>
			</div>
		</section>

		<nav class="index" aria-label="Site index" bind:this={index}>
			<div class="col">
				<h3>The places</h3>
				<ul>
					{#each places as p (p.href)}
						<li><a href={p.href}>{p.label}</a></li>
					{/each}
				</ul>
			</div>
			<div class="col">
				<h3>The team</h3>
				<ul>
					<li>
						{#if signedIn}<a href="/my">My Sundays</a>{:else}<a href="/team">For the team</a>{/if}
					</li>
					<li><a href={tryHref}>Try a Sunday</a></li>
				</ul>
			</div>
			<div class="col">
				<h3>The church</h3>
				<ul>
					<li>
						<a href="https://www.crestviewchurch.com/">Crestview Presbyterian Church</a>
					</li>
				</ul>
			</div>
		</nav>

		<div class="fine">
			<p>
				The volunteers behind the sound, the screens and the live stream at Crestview Presbyterian
				Church.
			</p>
			<div class="choices"><ThemeChoice onDark /><TextSizeChoice onDark /></div>
		</div>
	</div>

	<div class="poster" class:armed class:shown bind:this={poster}>
		<span class="visually-hidden">Crestview Media</span>
		<div class="letters" aria-hidden="true">
			{#each words as w, wi (w)}
				<span class="word">
					{#each w.split('') as ch, i (i)}
						<span class="ch" style:--i={wi * 9 + i}><span>{ch}</span></span>
					{/each}
				</span>
			{/each}
		</div>
	</div>
</footer>

<style>
	.foot {
		margin-top: var(--s-12);
		background: var(--chrome);
		color: #ffffff;
		overflow: clip;
	}
	.inner {
		display: grid;
		gap: var(--s-12);
		width: 100%;
		max-width: var(--public-max);
		margin-inline: auto;
		padding: var(--s-16) var(--public-pad) var(--s-8);
	}
	.cta {
		display: grid;
		gap: var(--s-5);
		justify-items: start;
	}
	h2 {
		max-width: 14ch;
		font-family: var(--serif);
		font-weight: 600;
		font-size: clamp(2.75rem, 8vw, 6.5rem);
		line-height: 0.98;
		letter-spacing: -0.02em;
	}
	.line {
		max-width: 32rem;
		font-size: var(--t-md);
		line-height: 1.5;
		color: var(--side-ink);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	.primary,
	.ghost {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 3.5rem;
		padding: 0 var(--s-8);
		border-radius: var(--r-pill);
		font-size: var(--t-md);
		font-weight: 700;
		text-decoration: none;
	}
	.primary {
		background: #ffffff;
		color: #032868;
	}
	.ghost {
		color: #ffffff;
		box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.5);
	}
	a:focus-visible {
		outline-color: #ffffff;
	}
	.index {
		display: grid;
		gap: var(--s-8) var(--s-10);
		grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
		padding-top: var(--s-8);
		border-top: 1px solid var(--side-line);
	}
	h3 {
		margin-bottom: var(--s-2);
		font-size: var(--t-sm);
		font-weight: 600;
		letter-spacing: normal;
		color: var(--side-label);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.col a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		color: var(--side-ink);
		font-size: var(--t-base);
		font-weight: 600;
		text-decoration: none;
	}
	.col a:hover {
		color: #ffffff;
		text-decoration: underline;
	}
	.fine {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--s-5);
		font-size: var(--t-sm);
		color: var(--side-ink);
	}
	.fine p {
		max-width: 28rem;
		line-height: 1.5;
	}
	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-4) var(--s-8);
	}

	/* The poster: huge, tight, and cut off by the foot of the page. */
	.poster {
		overflow: hidden;
		padding: 0 var(--public-pad);
		/* Cut by the foot of the page: two lines on a phone, one from 720px. The Dock floats
		   over the cut, which is only decoration. */
		height: calc(var(--poster-size) * 1.58 + var(--dock-clear) - 16px);
		--poster-size: 19vw;
		font-family: var(--sans);
		font-weight: 700;
		font-size: var(--poster-size);
		line-height: 0.86;
		letter-spacing: -0.045em;
		color: #ffffff;
		user-select: none;
	}
	.letters {
		transform: translateY(0.04em);
	}
	.word {
		display: block;
		white-space: nowrap;
	}
	.ch {
		display: inline-block;
		overflow: clip;
		overflow-clip-margin: 0;
		/* Clip each letter to its own line box so the deal-up has an edge to rise from. */
		padding-block: 0.06em;
		margin-block: -0.06em;
	}
	.ch > span {
		display: inline-block;
	}
	.armed .ch > span {
		transform: translateY(105%);
	}
	.armed.shown .ch > span {
		transform: none;
		transition: transform 700ms var(--ease-out);
		transition-delay: calc(var(--i) * 30ms);
	}
	@media (min-width: 720px) {
		.poster {
			--poster-size: 12.2vw;
			height: calc(var(--poster-size) * 0.8);
		}
		.word {
			display: inline;
		}
		.word + .word {
			margin-left: 0.22em;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.armed .ch > span {
			transform: none;
		}
		.armed.shown .ch > span {
			transition: none;
		}
	}
</style>
