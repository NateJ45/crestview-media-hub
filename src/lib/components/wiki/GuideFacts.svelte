<script lang="ts">
	// The line under a guide's title: the jobs it is for, how long it takes and when it was edited,
	// with a leader's Edit at the far end. On a phone only the jobs and Edit are here; the edited
	// line waits at the end of the guide.
	import type { ComponentProps, Snippet } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { Badge } from '#lib/components/ui/index.js';

	let {
		jobs,
		edited,
		action
	}: {
		jobs: { id: string; label: string; tone: ComponentProps<typeof Badge>['tone'] }[];
		/** "4 min read · Edited 2 days ago by Sam" */
		edited: string;
		action?: Snippet;
	} = $props();
</script>

<div class="facts" class:bare={!jobs.length && !action}>
	<p class:bare={!jobs.length}>
		{#each jobs as j (j.id)}<Badge tone={j.tone}>{j.label}</Badge>{/each}
		<span class="edited"><Icon name="clock" size={16} />{edited}</span>
	</p>
	{@render action?.()}
</div>

<style>
	.facts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-1) var(--s-3);
		margin: var(--s-3) 0 0;
		padding-bottom: var(--s-3);
	}
	p {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.edited {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
	}
	@media (max-width: 1023.98px) {
		.bare,
		.edited {
			display: none;
		}
	}
	@media (min-width: 1024px) {
		.facts {
			padding-bottom: var(--s-4);
			border-bottom: 1px solid var(--ln);
		}
	}
</style>
