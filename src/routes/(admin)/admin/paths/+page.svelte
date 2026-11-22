<script lang="ts">
	// The learning paths, one card per job. Each opens its editor.
	import { Badge, Card } from '#lib/components/ui/index.js';
	import AdminHeader from '../AdminHeader.svelte';
	import { fmtAgo } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	type Job = 'sound' | 'pp' | 'stream' | 'cam';
</script>

<AdminHeader />

<div class="dash">
	{#each data.paths as p (p.job)}
		<Card
			class="s-6 m-12"
			job={p.tone as Job}
			title={p.label}
			figure={`${p.steps} steps`}
			link={{ href: `/admin/paths/${p.job}`, label: 'Edit' }}
		>
			<p class="t">{p.title}</p>
			<p>
				<Badge tone={p.status === 'published' ? (p.hasChanges ? 'warn' : 'ok') : 'neutral'}>
					{p.status === 'published'
						? p.hasChanges
							? 'Published, with changes not live yet'
							: 'Published'
						: 'Starter path (not published yet)'}
				</Badge>
			</p>
			{#if p.updatedBy && p.updatedAt}
				<p class="adm-muted">Last edited by {p.updatedBy}, {fmtAgo(p.updatedAt)}</p>
			{/if}
		</Card>
	{/each}
</div>

<style>
	.t {
		font-size: var(--t-md);
		margin: 0 0 var(--s-2);
	}
</style>
