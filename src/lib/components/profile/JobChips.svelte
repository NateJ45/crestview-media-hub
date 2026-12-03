<script lang="ts">
	// A person's jobs: the job's colour, an icon, the job's name and the level in words.
	import Icon from '#lib/components/Icon.svelte';
	import { JOB_ICONS, JOB_SHORT, type DirectoryJob } from '#lib/profiles.js';

	// `compact`: the phone directory row. Two chips with the short word ("Sound", "PP") and "+n"
	// for the rest; the full name and level stay in the words a screen reader hears.
	let { jobs, compact = false }: { jobs: DirectoryJob[]; compact?: boolean } = $props();
	const MAX = 2;
	const levelWord = (j: DirectoryJob) => (j.level === 'trained' ? 'trained' : 'training');
</script>

{#if compact}
	{#if jobs.length}
		<ul class="jobs compact">
			{#each jobs.slice(0, MAX) as j (j.job)}
				<li
					class:learning={j.level === 'training'}
					style:--c="var(--{j.tone})"
					style:--bg="var(--{j.tone}bg)"
				>
					<span aria-hidden="true">{JOB_SHORT[j.job]}</span>
					<span class="visually-hidden">{j.label}, {levelWord(j)}</span>
				</li>
			{/each}
			{#if jobs.length > MAX}
				<li class="more">
					<span aria-hidden="true">+{jobs.length - MAX}</span>
					<span class="visually-hidden">
						and {jobs
							.slice(MAX)
							.map((j) => j.label)
							.join(', ')}
					</span>
				</li>
			{/if}
		</ul>
	{/if}
{:else if jobs.length}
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
	li.more {
		background: var(--sf2);
		color: var(--ink2);
	}
	.compact {
		flex-wrap: nowrap;
		justify-content: flex-end;
	}
	.compact li {
		white-space: nowrap;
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
