<script lang="ts">
	// A person's jobs: the job's colour, an icon, the job's name and the level in words.
	import Icon from '#lib/components/Icon.svelte';
	import { JOB_ICONS, type DirectoryJob } from '#lib/profiles.js';

	let { jobs }: { jobs: DirectoryJob[] } = $props();
</script>

{#if jobs.length}
	<ul class="jobs">
		{#each jobs as j (j.job)}
			<li
				class:learning={j.level === 'training'}
				style:--c="var(--{j.tone})"
				style:--bg="var(--{j.tone}bg)"
			>
				<Icon name={JOB_ICONS[j.job]} size={14} stroke={2.2} />
				<span>{j.label}</span>
				<span class="level">{j.level === 'trained' ? 'Trained' : 'Training'}</span>
			</li>
		{/each}
	</ul>
{:else}
	<p class="none">No jobs on the Training list yet</p>
{/if}

<style>
	.jobs {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1h);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		min-height: 26px;
		padding: 0 var(--s-2h);
		border: 1.5px solid transparent;
		border-radius: var(--r-pill);
		background: var(--bg);
		color: var(--c);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
	}
	li.learning {
		background: transparent;
		border: 1.5px dashed var(--c);
	}
	.level {
		font-weight: var(--w-medium);
	}
	.none {
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
</style>
