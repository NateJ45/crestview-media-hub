<script lang="ts">
	// One person on the Training board: avatar and name (a link to their page when the Roster
	// has them), and how far along the job's learning path they are.
	import { Avatar, ProgressBar } from '../ui/index.js';

	let {
		name,
		rota,
		job,
		tone,
		done,
		total
	}: {
		name: string;
		/** The rota name, or undefined when the Roster has no match (they cannot be moved). */
		rota: string | undefined;
		/** The job in words ("Sound"). */
		job: string;
		tone: 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
		done: number;
		total: number;
	} = $props();
</script>

<div class="tc">
	<div class="who">
		<Avatar {name} size={32} />
		{#if rota}<a class="adm-rowname tap-hit" href={`/admin/people/${encodeURIComponent(rota)}`}>
				{name}
			</a>{:else}<span class="adm-rowname">{name}</span>{/if}
	</div>
	{#if total > 0}
		<ProgressBar value={done} max={total} label="{job} learning path" unit="steps" {tone} />
	{/if}
	{#if !rota}
		<p class="adm-meta">Not on the Roster, so change this one on the table.</p>
	{/if}
</div>

<style>
	.tc {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.who {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
	}
	.who :global(.adm-rowname) {
		display: inline-flex;
		align-items: center;
		min-block-size: var(--s-6); /* WCAG 2.5.8: a 24px target at every text size */
		min-width: 0;
		overflow-wrap: anywhere;
	}
</style>
