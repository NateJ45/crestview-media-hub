<script lang="ts">
	import OpenJobs from '#lib/components/team/OpenJobs.svelte';
	import { Button, Card, EmptyState, PageHeader } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Open jobs · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap">
	<PageHeader
		title="Open jobs"
		lede="Jobs you are trained for, on days you are free."
		back={{ href: '/my', label: 'My Sundays' }}
	/>

	{#if data.jobs.length}
		<OpenJobs jobs={data.jobs} result={form} all />
	{:else}
		<Card>
			<EmptyState title="Nothing open for you right now" icon="calendar">
				Every job you are trained for has someone, or is on a day you are already down for or away.
				{#snippet action()}
					<Button href="/my/rota" variant="secondary">See the full rota</Button>
				{/snippet}
			</EmptyState>
		</Card>
	{/if}
</div>
