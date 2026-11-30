<script lang="ts">
	// The foot of every public page, navy in both themes: the way in for the team, the church,
	// the fine print, and "Crestview Media" at poster size, cropped by the bottom edge and dealt
	// up letter by letter when it scrolls into view. It repeats neither the Dock nor the Menu.
	// See docs/DESIGN.md "Public shell".
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import ThemeChoice from '#lib/components/ThemeChoice.svelte';
	import TextSizeChoice from '#lib/components/TextSizeChoice.svelte';
	import Icon from '#lib/components/Icon.svelte';

	let { back = null }: { back?: string | null } = $props();
	// The sign-in pages have the form itself and the corner button: no second "Team sign in" here.
	const onSignIn = $derived(
		page.url.pathname === '/sign-in' || page.url.pathname.startsWith('/sign-in/')
	);
	// The poster's two words, as letters, so each can be dealt up on its own.
	const words = ['Crestview', 'Media'];
	let poster = $state<HTMLElement>();
	let armed = $state(false);
	let shown = $state(false);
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
		<div class="team-row" class:solo={!back && onSignIn}>
			{#if back || !onSignIn}
				<a href={back ?? '/sign-in'} class="signin">
					<Icon name={back ? 'arrow-left' : 'user'} size={20} />
					{back ? 'Back to the hub' : 'Team sign in'}
				</a>
			{/if}
			<a href="https://www.crestviewchurch.com/" class="church">
				Crestview Presbyterian Church<Icon name="arrow-right" size={18} />
			</a>
		</div>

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
		gap: var(--s-8);
		width: 100%;
		max-width: var(--public-max);
		margin-inline: auto;
		padding: var(--s-12) var(--public-pad) var(--s-8);
	}
	.team-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-4);
		padding-bottom: var(--s-8);
		border-bottom: 1px solid var(--side-line);
	}
	.team-row.solo {
		justify-content: flex-start;
	}
	.signin,
	.church {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		font-size: var(--t-base);
		font-weight: 700;
		text-decoration: none;
	}
	.signin {
		min-height: 3.5rem;
		padding: 0 var(--s-8);
		border-radius: var(--r-pill);
		box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--side-ink-strong) 50%, transparent);
		color: var(--side-ink-strong);
		font-size: var(--t-md);
	}
	.church {
		color: var(--side-ink);
	}
	.church:hover {
		color: #ffffff;
		text-decoration: underline;
	}
	a:focus-visible {
		outline-color: #ffffff;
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
		/* Two lines on a phone, one from 720px, with room below for the Dock to float. */
		height: calc(var(--poster-size) * 1.72 + var(--dock-clear) + var(--s-8));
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
			height: calc(var(--poster-size) * 0.86 + var(--dock-clear));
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
