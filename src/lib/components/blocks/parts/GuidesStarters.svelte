<script lang="ts">
	// Home: one start-here guide per job, as rows in a headed card.
	import type { GuidesBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import ListRow from '#lib/components/ui/ListRow.svelte';
	import { jobDetails, jobIcon } from '#lib/content/jobs.js';
	import { guideMeta, startHere } from '#lib/content/learn.js';
	import { page } from '$app/state';
	import { linksOf } from '#lib/training-links-page.js';

	let { block }: { block: GuidesBlock } = $props();
	const starters = $derived(
		jobDetails.flatMap((j) => {
			const guide = startHere(j.key, linksOf(page.data).guides);
			return guide ? [{ key: j.key, name: j.name, guide }] : [];
		})
	);
</script>

<Card
	class={block.span ?? ''}
	title={block.title}
	figure={block.figure}
	figureTone="ok"
	link={block.link ?? undefined}
	pad="flush"
>
	<ul class="ui-list">
		{#each starters as s (s.key)}
			<ListRow title={s.guide.title} meta="{s.name}. {guideMeta(s.guide)}" href={s.guide.href}>
				{#snippet leading()}
					<span
						class="job-ic"
						style:color="var(--{s.key})"
						style:background="var(--{s.key}bg)"
						aria-hidden="true"
					>
						<Icon name={jobIcon[s.key]} size={22} />
					</span>
				{/snippet}
			</ListRow>
		{/each}
	</ul>
</Card>

<style>
	.job-ic {
		display: inline-grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: var(--r-sm);
	}
</style>
