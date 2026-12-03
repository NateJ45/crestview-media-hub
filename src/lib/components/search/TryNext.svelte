<script lang="ts">
	// When a search finds nothing, somewhere to go next, never a dead end: the "Something's
	// wrong?" door (for people with Sundays), every guide, and telling the coordinators what is
	// missing. docs/SEARCH.md "Answer first".
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import { sem } from '#lib/semantics.js';
	import Icon from '../Icon.svelte';

	let { onfollow }: { onfollow?: () => void } = $props();

	const roles = $derived((page.data as { myRoles?: Parameters<typeof can>[0] }).myRoles);
	const formUrl = $derived(
		(page.data as { settings?: { problemFormUrl?: string } }).settings?.problemFormUrl ?? ''
	);
</script>

<ul class="next" aria-label="Try instead">
	{#if can(roles, 'gear.read')}
		<li>
			<a class="row" href="/my/help" onclick={() => onfollow?.()}>
				<Icon name={sem('find-wrong').icon} size={20} /><span>
					Something's wrong? Help cards and who to grab
				</span>
			</a>
		</li>
	{/if}
	<li>
		<a class="row" href="/wiki" onclick={() => onfollow?.()}>
			<Icon name={sem('guides').icon} size={20} /><span>Browse every guide</span>
		</a>
	</li>
	{#if formUrl}
		<li>
			<a class="row" href={formUrl} target="_blank" rel="noopener">
				<Icon name={sem('feedback').icon} size={20} /><span>
					Tell the coordinators what is missing
				</span>
			</a>
		</li>
	{/if}
</ul>

<style>
	.next {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-list);
		padding: 0 var(--s-3);
		border-radius: var(--r-sm);
		color: var(--ink);
		text-decoration: none;
	}
	.row:hover,
	.row:focus-visible {
		background: var(--sf2);
	}
	.row :global(svg) {
		color: var(--acc);
		flex: none;
	}
</style>
