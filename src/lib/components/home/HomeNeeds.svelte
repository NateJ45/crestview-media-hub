<script lang="ts">
	// "Needs you" on Home, for leaders (DESIGN.md "Home, the calm page"): the first few things
	// waiting on them across the teams they lead, each with what it is, one line about it and the
	// one word it asks for. The full queue, with the decisions and "Remind me later", is `all`
	// (`/admin`). Streamed, so Home never waits on it.
	import { Skeleton } from '#lib/components/ui/index.js';
	import { HOME_NEEDS, type HomeNeedsData } from '#lib/home/home-needs.js';
	import HomeSection from './HomeSection.svelte';

	let { needs }: { needs: { all: string; list: Promise<HomeNeedsData> } } = $props();
</script>

<div data-tour="home-needs">
	{#await needs.list}
		<HomeSection title="Needs you">
			<!-- The blocks are in the server's own HTML (no delay), as many as the list can have, so a
			     slow phone sees a list on its way and a full one lands close to the same height. -->
			<div class="card wait">
				<Skeleton variant="rows" lines={HOME_NEEDS} delay={0} label="Getting what needs you" />
			</div>
		</HomeSection>
	{:then got}
		<HomeSection
			title="Needs you"
			count={got.total || undefined}
			link={{ href: needs.all, label: 'See all' }}
		>
			<div class="card">
				{#if got.rows.length}
					<ul>
						{#each got.rows as r (r.id)}
							<li>
								<a href={r.href}>
									<span class="words">
										<span class="t">{r.title}</span>
										{#if r.detail}<span class="d">{r.detail}</span>{/if}
									</span>
									<span class="do">{r.action}</span>
								</a>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="none">
						{got.failed
							? 'This list did not load. See all opens it.'
							: 'Nothing is waiting on you.'}
					</p>
				{/if}
			</div>
		</HomeSection>
	{/await}
</div>

<style>
	.card {
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow: var(--ring);
		overflow: hidden;
	}
	.wait,
	.none {
		padding: var(--s-4);
	}
	.none {
		margin: 0;
		color: var(--ink2);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li + li {
		border-top: var(--ring-w-1) solid var(--ln);
	}
	a {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--btn-h-lg);
		padding: var(--s-3) var(--s-4);
		color: var(--ink);
		text-decoration: none;
	}
	a:hover {
		background: var(--sf2);
	}
	a:focus-visible {
		outline-offset: calc(var(--ring-w-3) * -1);
	}
	.words {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: var(--s-h);
	}
	.t {
		font-size: var(--t-base);
		overflow-wrap: anywhere;
	}
	.d {
		font-size: var(--t-sm);
		color: var(--ink2);
		overflow-wrap: anywhere;
	}
	.do {
		flex: none;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--acc);
	}
</style>
