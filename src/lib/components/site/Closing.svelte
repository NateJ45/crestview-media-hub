<script lang="ts">
	// The foot of every public page, navy in both themes and short: the way in for the team, the
	// church and the fine print, with room under it for the Dock. The last big thing a visitor
	// reads is the page's own invitation, not a wordmark. It repeats neither the Dock nor the Menu.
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
</footer>

<style>
	.foot {
		margin-top: var(--s-12);
		background: var(--chrome);
		color: #ffffff;
		overflow: clip;
	}
	/* A closing band ends the page: the footer meets it with no light strip between. */
	:global(main:has(> .page-wrap:last-child > .pub-closing-band:last-child)) ~ .foot {
		margin-top: 0;
	}
	.inner {
		display: grid;
		gap: var(--s-8);
		width: 100%;
		max-width: var(--public-max);
		margin-inline: auto;
		padding: var(--s-12) var(--public-pad) calc(var(--s-8) + var(--dock-clear));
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
</style>
