<script lang="ts">
	// All content: every editable thing in the hub, by where people see it. Each row says what
	// it is, who changed it last and whether a published thing has changes waiting; the Edit
	// button opens its own editor. A neutral badge, never red: unpublished is not a fault.
	import { Badge, Button, Card, ListRow } from '#lib/components/ui/index.js';
	import AdminHeader from '../AdminHeader.svelte';
	import { fmtAgo } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const sems: Record<string, string> = {
		public: 'pages',
		booth: 'checklists',
		academy: 'academy',
		team: 'people',
		emails: 'emails',
		settings: 'hub-settings'
	};
	const last = (by: string | null, at: string | null) =>
		by && at
			? `Last edited by ${by}, ${fmtAgo(at).replace(/^(Just|An|Yesterday)/, (w) => w.toLowerCase())}`
			: '';
</script>

<AdminHeader status="{data.total} {data.total === 1 ? 'thing' : 'things'} you can change" />

<div class="stack">
	{#each data.groups as g (g.key)}
		<Card title={g.label} titleId="g-{g.key}" sem={sems[g.key]} pad="flush">
			<ul class="ui-list" aria-labelledby="g-{g.key}">
				{#each g.rows as r (r.id)}
					<ListRow title={r.name} meta={[r.hint, last(r.by, r.at)].filter(Boolean).join(' ')}>
						{#snippet trailing()}
							{#if r.unpublished}<Badge tone="neutral">Unpublished changes</Badge>{/if}
							<Button size="sm" variant="secondary" icon="edit" href={r.href}>
								Edit<span class="visually-hidden"> {r.name}</span>
							</Button>
						{/snippet}
					</ListRow>
				{/each}
			</ul>
		</Card>
	{/each}
</div>
