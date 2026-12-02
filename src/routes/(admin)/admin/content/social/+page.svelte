<script lang="ts">
	// Social lists: pick one of the eight lists to edit. A neutral badge says whether it is
	// live or still the built-in list, and whether changes are waiting to be published.
	import { Badge, Button, Card, ListRow } from '#lib/components/ui/index.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<AdminHeader status="{data.lists.length} lists for the social desk" />

<div class="stack">
	<Card title="Social desk lists" titleId="tl" sem="social" pad="flush">
		<ul class="ui-list" aria-labelledby="tl">
			{#each data.lists as l (l.key)}
				<ListRow
					title={l.title}
					meta="{l.hint} Shown on: {l.where}.{l.by && l.at
						? ` Last edited by ${l.by}, ${fmtAgo(l.at)}.`
						: ' Using the built-in list until you save.'}"
				>
					{#snippet trailing()}
						{#if l.unpublished}<Badge tone="neutral">Unpublished changes</Badge>{/if}
						<Badge tone={l.live ? 'ok' : 'neutral'}>{l.live ? 'Live' : 'Built-in'}</Badge>
						<Button size="sm" variant="secondary" icon="edit" href="/admin/content/social/{l.key}">
							Edit<span class="visually-hidden"> {l.title}</span>
						</Button>
					{/snippet}
				</ListRow>
			{/each}
		</ul>
	</Card>
</div>
