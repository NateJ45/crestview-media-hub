<script lang="ts">
	// Reach on /admin/report: how many have the app and notifications, and what this week sent
	// and opened. Counts only, never who. Each number has an icon and its words.
	import Icon from '../Icon.svelte';
	import Card from '../ui/Card.svelte';
	import { countUp } from '#lib/motion.js';
	import type { Reach } from '#lib/server/push.js';

	let { reach, class: extra = '' }: { reach: Reach; class?: string } = $props();

	const items = $derived([
		{ icon: 'smartphone', value: reach.installed, label: 'Have the app on a home screen' },
		{ icon: 'bell', value: reach.pushOn, label: 'Have notifications on' },
		{ icon: 'mail', value: reach.sent, label: 'Notifications sent this week' },
		{ icon: 'check', value: reach.opened, label: 'Of those, opened' }
	] as const);
</script>

<Card class={extra} sem="reach" title="Reach to phones" level={3} figure="counts only">
	<ul aria-label="Reach to phones, counts only">
		{#each items as i (i.label)}
			<li>
				<span class="n readout" use:countUp>{i.value}</span>
				<span class="what"><Icon name={i.icon} size={18} /> {i.label}</span>
			</li>
		{/each}
	</ul>
	<p>
		"On a home screen" counts people whose phone opened the hub from its icon in the last 90 days.
		Nobody is listed.
	</p>
</Card>

<style>
	ul {
		list-style: none;
		margin: 0 0 var(--s-3);
		padding: 0;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-2);
	}
	@media (min-width: 1024px) {
		ul {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	li {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: var(--ring);
		min-width: 0;
	}
	.n {
		font-size: var(--t-2xl, 1.75rem);
		font-weight: var(--w-bold);
		line-height: var(--lh-tight);
	}
	.what {
		display: flex;
		gap: var(--s-2);
		align-items: flex-start;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.what :global(svg) {
		flex: none;
		margin-top: 1px;
	}
	p {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
