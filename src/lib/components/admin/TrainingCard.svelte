<script lang="ts">
	// One person on the Training board: avatar and name (a link to their page when the Roster
	// has them), a mark when they are waiting for a leader, and how far along the job's path they are.
	// Nothing is said about steps nobody has started: the column's own name says it once.
	import { Avatar, Badge, SegMeter } from '../ui/index.js';
	import type { LearnerNow } from '#lib/training-now.js';

	let {
		name,
		rota,
		job,
		tone,
		on
	}: {
		name: string;
		/** The rota name, or undefined when the Roster has no match (they cannot be moved). */
		rota: string | undefined;
		/** The job in words ("Sound"). */
		job: string;
		tone: 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
		/** Where they are on the path; undefined when they have not started or are trained. */
		on: LearnerNow | undefined;
	} = $props();
</script>

<div class="tc">
	<div class="who">
		<Avatar {name} size={32} />
		{#if rota}<a class="adm-rowname tap-hit" href={`/admin/people/${encodeURIComponent(rota)}`}>
				{name}
			</a>{:else}<span class="adm-rowname">{name}</span>{/if}
	</div>
	{#if on?.ready}<div><Badge tone="warn" dot>Waiting for you</Badge></div>{/if}
	{#if on?.done}
		<SegMeter
			value={on.done}
			max={on.total}
			label="{job} learning path"
			unit="steps"
			{tone}
			hideLabel
			thin
		/>
		<p class="next">Step {on.at} of {on.total}: {on.title}</p>
	{/if}
	{#if !rota}
		<p class="adm-meta">Not on the list of people, so change this one under Levels.</p>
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
	.next {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	.who :global(.adm-rowname) {
		display: inline-flex;
		align-items: center;
		min-block-size: var(--s-6); /* WCAG 2.5.8: a 24px target at every text size */
		min-width: 0;
		overflow-wrap: anywhere;
	}
</style>
