<script lang="ts">
	// After the "I'm here" tap on the booth page: the leaders can see you, and the two places
	// to go next (DESIGN.md "I'm here").
	import { ListRow } from '#lib/components/ui/index.js';

	let { ready }: { ready?: { checklistDone: number; checklistSteps: number } | null } = $props();
</script>

<p>Leaders can see you're here.</p>
<ul>
	{#if ready && ready.checklistSteps > 0}
		<ListRow
			title="Open your checklist"
			href="/my/checklist"
			size="dense"
			sem="checklists"
			meta="{ready.checklistDone} of {ready.checklistSteps} steps ticked"
		/>
	{/if}
	<ListRow title="This Sunday" href="/my/schedule/next" size="dense" sem="this-sunday" />
</ul>

<style>
	p {
		margin: var(--s-3) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	ul {
		margin: var(--s-2) 0 0;
		padding: 0;
		list-style: none;
	}
</style>
