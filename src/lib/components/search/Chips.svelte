<script lang="ts">
	// The small labels on a result: job (its colour and word), room and status.
	import { JOB_LABEL, STATUS_LABEL } from '#lib/search/view.js';
	import { sem } from '#lib/semantics.js';
	import Icon from '../Icon.svelte';

	let {
		jobs = [],
		room = '',
		status = '',
		page = null
	}: { jobs?: string[]; room?: string; status?: string; page?: number | null } = $props();
</script>

{#if jobs.length || room || status === 'superseded' || status === 'historical' || page}
	<span class="chips">
		{#each jobs.slice(0, 3) as j (j)}
			<span class="chip" data-hue={sem(`job-${j}`).hue}>
				<Icon name={sem(`job-${j}`).icon} size={13} />{JOB_LABEL[j] ?? j}
			</span>
		{/each}
		{#if room}<span class="chip" data-hue="slate"><Icon name="home" size={13} />{room}</span>{/if}
		{#if status === 'superseded' || status === 'historical'}
			<span class="chip" data-hue="warn">
				<Icon name="history" size={13} />{STATUS_LABEL[status]}
			</span>
		{/if}
		{#if page}<span class="chip" data-hue="neutral">Page {page}</span>{/if}
	</span>
{/if}

<style>
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1);
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		padding: 1px var(--s-2);
		border-radius: var(--r-pill);
		background: var(--huebg);
		color: var(--ink);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		line-height: var(--lh-read);
	}
	.chip :global(svg) {
		color: var(--hue);
	}
</style>
