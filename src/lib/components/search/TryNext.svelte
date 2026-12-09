<script lang="ts">
	// When a search finds nothing, somewhere to go next, never a dead end: the "Something's
	// wrong?" door (for people with Sundays), every guide, and telling the leaders what is
	// missing. docs/SEARCH.md "Answer first". Drawn as one card of rows (2026-12-05 polish), each
	// with a line saying what is behind it, so the way on reads at a glance.
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import { sem } from '#lib/semantics.js';
	import Icon from '../Icon.svelte';

	let { onfollow }: { onfollow?: () => void } = $props();

	const roles = $derived((page.data as { myRoles?: Parameters<typeof can>[0] }).myRoles);
	// The in-hub report form (FORMS_IN_APP); off, the help row above is the way to the leaders.
	const formsInApp = $derived(!!(page.data as { formsInApp?: boolean }).formsInApp);
</script>

<ul class="next" aria-label="Try instead">
	{#if can(roles, 'gear.read')}
		<li>
			<a class="row warm" href="/my/help" onclick={() => onfollow?.()}>
				<span class="ic"><Icon name={sem('find-wrong').icon} size={20} /></span>
				<span class="t">
					<span class="h">Something's wrong? Help cards and who to grab</span>
					<span class="s">The fix for the usual Sunday problems, step by step</span>
				</span>
				<span class="go"><Icon name="chevron" size={16} /></span>
			</a>
		</li>
	{/if}
	<li>
		<a class="row" href="/wiki" onclick={() => onfollow?.()}>
			<span class="ic"><Icon name={sem('guides').icon} size={20} /></span>
			<span class="t">
				<span class="h">Browse every guide</span>
				<span class="s">Grouped by job, with the ones you have read ticked</span>
			</span>
			<span class="go"><Icon name="chevron" size={16} /></span>
		</a>
	</li>
	{#if formsInApp}
		<li>
			<a class="row" href="/my/problem" onclick={() => onfollow?.()}>
				<span class="ic"><Icon name={sem('feedback').icon} size={20} /></span>
				<span class="t">
					<span class="h">Tell the leaders what is missing</span>
					<span class="s">They can write the guide you looked for</span>
				</span>
				<span class="go"><Icon name="chevron" size={16} /></span>
			</a>
		</li>
	{/if}
</ul>

<style>
	.next {
		list-style: none;
		margin: 0;
		padding: 0;
		border: 1px solid var(--ln); /* raw-ok: hairline */
		border-radius: var(--r-lg);
		background: var(--sf);
		overflow: hidden;
	}
	li + li {
		border-top: 1px solid var(--ln); /* raw-ok: hairline */
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-3);
		color: var(--ink);
		text-decoration: none;
		transition: background-color var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.row:hover {
			background: var(--sf2);
		}
	}
	.row:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: -3px;
	}
	.ic {
		display: inline-grid;
		place-items: center;
		flex: none;
		width: var(--s-8);
		height: var(--s-8);
		border-radius: var(--r-sm);
		background: var(--skybg);
		color: var(--acc);
	}
	.warm .ic {
		background: var(--warnbg);
		color: var(--warn);
	}
	.t {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.h {
		font-weight: var(--w-semi);
	}
	.s {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.go {
		display: inline-flex;
		flex: none;
		color: var(--ink3);
	}
	@media (prefers-reduced-motion: reduce) {
		.row {
			transition: none;
		}
	}
</style>
