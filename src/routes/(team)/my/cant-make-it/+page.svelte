<script lang="ts">
	// The same form as the sheet on My Sundays, as a page: where it posts, and what a phone
	// without scripts (or a shared link) sees. Form template: form card, then what happens next.
	import { Button, Card, EmptyState, PageHeader } from '#lib/components/ui/index.js';
	import StepRail from '#lib/components/ui/StepRail.svelte';
	import { dayDate } from '#lib/team.js';
	import CantMakeItForm from '../CantMakeItForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	/** The day the form opened for: it stays, with its thanks, when sending it takes the job away. */
	let openFor = $state('');
	$effect(() => {
		if (data.card?.jobs.length) openFor = data.id;
	});
	const canSwap = $derived(
		!!data.card && (data.card.jobs.length > 0 || !!form || openFor === data.id)
	);
	const steps = [
		'Your job that day is marked as needed, and you are marked away.',
		'The leaders get an email, and the hub shows them who could cover and who you suggested.',
		'When someone takes it, the rota and this app show the change.'
	];
</script>

<svelte:head><title>Can't make it · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<div class="head-col by-form-aside" style:--head-m="40rem">
		<PageHeader
			title={data.card && canSwap ? `Can't make ${dayDate(data.card.date)}?` : "Can't make it?"}
			back={{ href: '/my', label: 'My Schedule' }}
		/>
	</div>
	<div class="split-wrap">
		<div class="split form-aside">
			<div>
				<Card pad="lg" label={canSwap ? 'Tell the leaders' : undefined}>
					{#if data.card && canSwap}
						<CantMakeItForm
							card={data.card}
							coordinators={data.coordinators}
							cover={data.cover}
							result={form}
						/>
					{:else}
						<EmptyState title="No Sunday to miss" icon="calendar">
							{data.card
								? "You're not on a job that day any more, so there is nothing to tell the leaders."
								: 'You have no job coming up, or that Sunday has already happened.'}
							{#snippet action()}
								<Button variant="secondary" href="/my">Back to My Schedule</Button>
							{/snippet}
						</EmptyState>
					{/if}
				</Card>
			</div>
			<aside class="split-sticky" aria-label="What happens next">
				<Card pad="lg">
					<StepRail title="What happens next" {steps} />
				</Card>
			</aside>
		</div>
	</div>
</div>
