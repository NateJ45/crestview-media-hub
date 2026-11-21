<script lang="ts">
	import { reveal } from '#lib/motion.js';
	import { Badge, Button, Card, EmptyState, SectionHeader } from '#lib/components/ui/index.js';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	type Job = 'sound' | 'pp' | 'stream' | 'cam';

	let { data }: PageProps = $props();

	const tone: Record<string, Job> = {
		Sound: 'sound',
		ProPresenter: 'pp',
		Stream: 'stream',
		Camera: 'cam'
	};
	const services = $derived([...new Set(data.checklists.map((c) => c.service))]);
</script>

<AdminHeader>
	{#snippet meta()}
		<span class="adm-meta">Change the steps in the Checklists tab of the Sheet.</span>
	{/snippet}
</AdminHeader>

{#if data.checklists.length === 0}
	<Card>
		<EmptyState title="The Checklists tab is empty in the rota copy" icon="list">
			Steps added to the Checklists tab show up here and on each person's Sunday checklist.
		</EmptyState>
	</Card>
{/if}
<div class="adm-gap">
	{#each services as svc, si (svc)}
		{@const items = data.checklists.filter((c) => c.service === svc)}
		<section aria-labelledby="svc-{si}">
			<SectionHeader title={svc} count={items.length} id="svc-{si}" />
			<div class="grid-auto list">
				{#each items as c, i (c.role)}
					<div use:reveal={{ index: i }}>
						<Card as="article" job={tone[c.role]} pad="lg">
							<div class="top">
								<h3>
									{#if tone[c.role]}<Badge tone={tone[c.role]} dot>
											{c.role}
										</Badge>{:else}{c.role}{/if}
								</h3>
								{#if c.minutes}<span class="adm-meta">Start {c.minutes} min before</span>{/if}
							</div>
							<ol class="steps">
								{#each c.steps as step, n (n)}
									<li><span class="n" aria-hidden="true">{n + 1}</span><span>{step}</span></li>
								{/each}
							</ol>
							{#if c.link}
								<div class="more">
									<Button href={c.link} variant="secondary" iconEnd="arrow-right">
										Open the guide
									</Button>
								</div>
							{/if}
						</Card>
					</div>
				{/each}
			</div>
		</section>
	{/each}
</div>

<style>
	.list {
		margin-top: var(--s-4);
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		margin-bottom: var(--s-4);
	}
	.steps {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.steps li {
		display: grid;
		grid-template-columns: 32px minmax(0, 1fr);
		gap: var(--s-3);
		align-items: start;
	}
	.n {
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: 50%;
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.more {
		margin-top: var(--s-5);
	}
</style>
