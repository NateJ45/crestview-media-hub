<script lang="ts">
	// The foot of every public page: on the page colour (light or dark with the theme), quiet and
	// short. The way in for the team and the church on the left, Appearance and Text size on the
	// right, one line of fine print, and the church team's name as a large, faint, decorative
	// wordmark clipped by the bottom edge. It repeats neither the Dock nor the Menu. The panel above
	// it (the closing form or the join band) is the page's last big thing.
	// See docs/DESIGN.md "Public shell".
	import { page } from '$app/state';
	import ThemeChoice from '#lib/components/ThemeChoice.svelte';
	import TextSizeChoice from '#lib/components/TextSizeChoice.svelte';
	import Icon from '#lib/components/Icon.svelte';

	let { back = null }: { back?: string | null } = $props();
	// The sign-in pages have the form itself and the corner button: no second "Team sign in" here.
	const onSignIn = $derived(
		page.url.pathname === '/sign-in' || page.url.pathname.startsWith('/sign-in/')
	);
</script>

<footer class="foot">
	<div class="inner">
		<div class="row">
			<div class="links">
				{#if back || !onSignIn}
					<a href={back ?? '/sign-in'} class="link">
						<Icon name={back ? 'arrow-left' : 'user'} size={20} />
						{back ? 'Back to the hub' : 'Team sign in'}
					</a>
				{/if}
				<a href="https://www.crestviewchurch.com/" class="link">
					Crestview Presbyterian Church<Icon name="arrow-right" size={18} />
				</a>
			</div>
			<div class="choices"><ThemeChoice /><TextSizeChoice /></div>
		</div>
		<p class="fine">
			The volunteers behind the sound, the screens and the live stream at Crestview Presbyterian
			Church.
		</p>
	</div>
	<div class="mark" aria-hidden="true"><span class="word">Crestview Media</span></div>
</footer>

<style>
	.foot {
		background: var(--bg);
		color: var(--ink);
		overflow: clip;
	}
	.inner {
		display: grid;
		gap: var(--s-6);
		width: 100%;
		max-width: var(--pub-max);
		margin-inline: auto;
		padding: var(--pub-stack-3) var(--pub-gutter) var(--s-6);
		border-top: 1px solid var(--pub-rule);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-4) var(--s-8);
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-6);
	}
	.link {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		font-size: var(--t-base);
		font-weight: 600;
		color: var(--ink);
		text-decoration: none;
	}
	.link:hover {
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}
	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-4) var(--s-8);
	}
	.fine {
		max-width: 34rem;
		font-size: var(--t-sm);
		line-height: 1.5;
		color: var(--pub-quiet);
	}
	/* Decorative: about 7% ink on the page colour, clipped just under the baseline by its own
	   frame. The frame is at least as tall as the Dock's clearance, so the fixed Dock never sits
	   over a control above it, even when the page is scrolled to its end. */
	.mark {
		display: flex;
		align-items: flex-end;
		height: max(0.8em, var(--dock-clear));
		font-size: clamp(2.5rem, 12.5vw, 15rem);
		overflow: hidden;
		user-select: none;
		pointer-events: none;
	}
	.word {
		display: block;
		height: 0.8em;
		padding-inline: var(--pub-gutter);
		overflow: hidden;
		font-family: var(--sans);
		font-weight: 600;
		line-height: 1;
		letter-spacing: -0.05em;
		white-space: nowrap;
		color: color-mix(in srgb, var(--ink) 7%, transparent);
	}
</style>
