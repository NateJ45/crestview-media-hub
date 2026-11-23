<script lang="ts">
	// The foot of every public page: who this is, the public places again, and the way in
	// for the team. Quiet on purpose; the page's own call to action sits above it.
	import { page } from '$app/state';
	import { navItems } from '#lib/content/hub.js';
	import ThemeChoice from './ThemeChoice.svelte';
	import TextSizeChoice from './TextSizeChoice.svelte';

	const signedIn = $derived(Boolean(page.data.signedIn));
</script>

<footer class="foot">
	<div class="inner">
		<p class="who">
			<strong>Crestview Media Team</strong>
			<span>
				The volunteers behind the sound, the screens and the live stream at
				<a href="https://www.crestviewchurch.com/">Crestview Presbyterian Church</a>.
			</span>
		</p>
		<nav aria-label="Footer">
			<ul>
				{#each navItems as item (item.href)}
					<li><a class="tap" href={item.href}>{item.label}</a></li>
				{/each}
				<li><a class="tap" href="/watch">Watch live</a></li>
				<li>
					{#if signedIn}
						<a class="tap" href="/my">My Sundays</a>
					{:else}
						<a class="tap" href="/team">For the team</a>
					{/if}
				</li>
			</ul>
		</nav>
		<div class="theme"><ThemeChoice /><TextSizeChoice /></div>
	</div>
</footer>

<style>
	.foot {
		margin-top: var(--s-8);
		border-top: 1px solid var(--ln);
		background: var(--sf2);
		color: var(--ink2);
	}
	.inner {
		display: grid;
		gap: var(--s-4);
		width: 100%;
		max-width: var(--public-max);
		margin-inline: auto;
		padding: var(--s-8) var(--public-pad);
	}
	.who {
		display: grid;
		gap: var(--s-1);
		max-width: 34rem;
		font-size: var(--t-sm);
		line-height: 1.5;
	}
	.who strong {
		font-size: var(--t-base);
		color: var(--ink);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--s-5);
	}
	a {
		color: var(--acc);
		font-weight: 600;
	}
	li a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		font-size: var(--t-sm);
		text-decoration: none;
	}
	li a:hover {
		text-decoration: underline;
		text-underline-offset: 4px;
	}
	.theme {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-4) var(--s-8);
	}
	@media (min-width: 1024px) {
		.inner {
			grid-template-columns: minmax(0, 1fr) auto;
			align-items: center;
			gap: var(--s-8);
		}
		.theme {
			grid-column: 1 / -1;
		}
		ul {
			justify-content: flex-end;
		}
	}
</style>
