<script lang="ts">
	// One answer as words beside an icon and a colour: agreed, not agreed, or not recorded.
	import Icon from '../Icon.svelte';
	import { Badge } from '../ui/index.js';
	import { answerWords, type Answer } from '#lib/minors.js';

	let { label, value }: { label: string; value: Answer } = $props();
</script>

<div class="row">
	<span class="what">{label}</span>
	<Badge tone={value === true ? 'ok' : value === false ? 'warn' : 'neutral'}>
		<Icon name={value === true ? 'check' : value === false ? 'info' : 'clock'} size={14} />
		{answerWords(value)}
	</Badge>
</div>

<style>
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: 2rem;
	}
	.what {
		min-width: 0;
		overflow-wrap: anywhere;
	}
</style>
