<script lang="ts">
	// The same form as the sheet on My Sundays, as a page: where it posts, and what a phone
	// without scripts (or a shared link) sees. Form template: form card, then what happens next.
	import { Button, Card, EmptyState, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import CantMakeItForm from '../CantMakeItForm.svelte';
	import StepMark from '../StepMark.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const canSwap = $derived(!!data.card && (data.card.jobs.length > 0 || !!form));
	const steps = [
		'Your job that day is marked as needed, and you are marked away.',
		'The coordinators get an email, and the hub shows them who could cover and who said yes.',
		'When someone takes it, the rota and this app show the change.'
	];
</script>

<svelte:head><title>Can't make it · Crestview Media Team</title></svelte:head>

<div class="page-wrap">
	<PageHeader
		title={canSwap ? "Can't make it?" : 'Nothing to swap'}
		back={{ href: '/my', label: 'My Sundays' }}
	/>
	<div class="grid-main">
		<Card pad="lg" label={canSwap ? 'Tell the coordinators' : undefined}>
			{#if data.card && canSwap}
				<CantMakeItForm
					card={data.card}
					coordinators={data.coordinators}
					cover={data.cover}
					result={form}
				/>
			{:else}
				<EmptyState title="There's nothing to tell the coordinators" icon="calendar">
					{data.card
						? "You're not on a job that day any more."
						: 'That Sunday is not on the rota, or it has already happened.'}
					{#snippet action()}
						<Button variant="secondary" href="/my">Back to My Sundays</Button>
					{/snippet}
				</EmptyState>
			{/if}
		</Card>
		<Card pad="flush" tone="tint">
			<h2 class="side-h">What happens next</h2>
			<ul class="ui-list">
				{#each steps as step, i (step)}
					<ListRow title={step}>
						{#snippet leading()}<StepMark done={false} n={i + 1} />{/snippet}
					</ListRow>
				{/each}
			</ul>
		</Card>
	</div>
</div>

<style>
	.side-h {
		padding: var(--s-5) var(--s-5) var(--s-2);
		font-size: var(--t-md);
		font-weight: 700;
	}
</style>
