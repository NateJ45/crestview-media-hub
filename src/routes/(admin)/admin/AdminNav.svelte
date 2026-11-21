<script lang="ts">
	// Title band and sub-navigation for every coordinator page.
	import { page } from '$app/state';
	import type { LiveStatus } from '#lib/live.svelte.js';
	import { adminPages, currentAdminPage } from './nav.js';

	let { status }: { status: LiveStatus } = $props();

	const current = $derived(currentAdminPage(page.url.pathname));
	const statusText: Record<LiveStatus, string> = {
		idle: 'Connecting',
		connecting: 'Connecting',
		live: 'Live: changes show up here at once',
		offline: 'Offline: trying again'
	};
</script>

<svelte:head>
	<title
		>{current.href === '/admin' ? current.title : `${current.title} · Coordinators`} · Crestview Media
		Team</title
	>
</svelte:head>

<section class="intro">
	<div class="inner">
		<div class="head">
			<h1>{current.title}</h1>
			<p class="live" class:on={status === 'live'} role="status">
				<span class="dot" aria-hidden="true"></span>{statusText[status]}
			</p>
		</div>
		<p class="lede">{current.lede}</p>
	</div>
</section>

<nav aria-label="Coordinator pages" class="sub">
	<ul>
		{#each adminPages as p (p.href)}
			<li>
				<a
					href={p.href}
					class="tap pill"
					class:on={p.href === current.href}
					aria-current={p.href === current.href ? 'page' : undefined}
				>
					{p.label}
				</a>
			</li>
		{/each}
	</ul>
</nav>

<style>
	.intro {
		background: var(--band);
		color: #ffffff;
	}
	.inner {
		max-width: var(--page-max);
		margin: 0 auto;
		padding: 24px var(--gutter) 26px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px 20px;
	}
	h1 {
		font-family: var(--serif);
		font-size: clamp(28px, 2.4vw, 36px);
		line-height: 1.25;
	}
	.lede {
		color: #d6e0f0;
		max-width: 60ch;
	}
	.live {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-size: 16px;
		color: #c7d4ea;
	}
	.dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: #a9bad3;
	}
	.live.on .dot {
		background: #7fe0c8;
	}
	.sub {
		background: var(--bar);
		border-bottom: 1px solid var(--ln);
	}
	ul {
		list-style: none;
		margin: 0 auto;
		max-width: var(--page-max);
		padding: 12px var(--gutter);
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.pill {
		display: inline-flex;
		align-items: center;
		min-height: 48px;
		padding: 0 18px;
		border-radius: 999px;
		border: 2px solid var(--ln);
		color: var(--ink2);
		font-weight: 600;
		text-decoration: none;
	}
	.pill.on {
		background: var(--accbg);
		border-color: var(--acc);
		color: var(--acc);
		font-weight: 700;
	}
</style>
