<script lang="ts">
	// Checklists: one card per service and job, with where it stands (live, unpublished
	// changes, draft, or still the Sheet's copy), who changed it last, and Edit.
	import { enhance } from '$app/forms';
	import { reveal } from '#lib/motion.js';
	import { Badge, Button, Card, SectionHeader } from '#lib/components/ui/index.js';
	import AdminHeader from '../AdminHeader.svelte';
	import { fmtAgo, fmtStamp } from '../format.js';
	import type { PageProps } from './$types';

	type Job = 'sound' | 'pp' | 'stream' | 'cam';

	let { data, form }: PageProps = $props();
	let importing = $state(false);

	const tone: Record<string, Job> = {
		Sound: 'sound',
		ProPresenter: 'pp',
		Stream: 'stream',
		Camera: 'cam'
	};
	const stateWords = {
		live: { label: 'Live', tone: 'ok' },
		changes: { label: 'Unpublished changes', tone: 'warn' },
		draft: { label: 'Draft, not live yet', tone: 'neutral' },
		sheet: { label: 'From the Sheet', tone: 'neutral' }
	} as const;
	const services = ['Traditional', 'Contemporary'] as const;
	const PREVIEW = 4;
</script>

<AdminHeader>
	{#snippet meta()}
		<span class="adm-meta">Volunteers see the published version on their Sunday checklist.</span>
	{/snippet}
</AdminHeader>

{#if data.canImport}
	<Card pad="lg" label="Bring the checklists in from the Sheet">
		<div class="import">
			<div>
				<h2 class="h3">Bring the checklists in from the Sheet</h2>
				<p class="quiet">
					Copies each job's steps from the Checklists tab into the hub, word for word, and makes
					them live. After that you edit them here. Ticks people have already made stay ticked.
				</p>
			</div>
			<form
				method="POST"
				action="?/import"
				use:enhance={() => {
					importing = true;
					return async ({ update }) => {
						await update();
						importing = false;
					};
				}}
			>
				<Button type="submit" disabled={importing}>
					{importing ? 'Bringing them in...' : 'Bring them in'}
				</Button>
			</form>
		</div>
	</Card>
{/if}
{#if form?.message}
	<p class="flash" role="status">{form.message}</p>
{/if}

<div class="adm-gap">
	{#each services as svc, si (svc)}
		{@const items = data.slots.filter((c) => c.service === svc)}
		<section aria-labelledby="svc-{si}">
			<SectionHeader title={svc} count={items.length} id="svc-{si}" />
			<div class="grid-auto list">
				{#each items as c, i (c.slug)}
					{@const st = stateWords[c.state]}
					<div use:reveal={{ index: i }}>
						<Card as="article" job={tone[c.role]} pad="lg">
							<div class="top">
								<h3>
									<Badge tone={tone[c.role]} dot>{c.role}</Badge>
								</h3>
								<Badge tone={st.tone}>{st.label}</Badge>
							</div>
							{#if c.steps.length}
								<ol class="steps">
									{#each c.steps.slice(0, PREVIEW) as step, n (n)}
										<li>
											<span class="n" aria-hidden="true">{n + 1}</span><span>{step}</span>
										</li>
									{/each}
								</ol>
								{#if c.steps.length > PREVIEW}
									<p class="quiet more-steps">
										and {c.steps.length - PREVIEW} more step{c.steps.length - PREVIEW === 1
											? ''
											: 's'}
									</p>
								{/if}
							{:else}
								<p class="quiet">No steps yet.</p>
							{/if}
							<div class="foot">
								<p class="adm-meta">
									{#if c.minutes}Arrive {c.minutes} min before.{/if}
									{#if c.editedBy && c.editedAt}
										Last edited by {c.editedBy},
										<time datetime={c.editedAt} title={fmtStamp(c.editedAt)}>
											{fmtAgo(c.editedAt)}
										</time>.
									{:else if c.state === 'sheet'}
										Not in the hub yet.
									{/if}
								</p>
								{#if c.state !== 'sheet' || !c.inSheet}
									<Button
										href="/admin/checklists/{c.slug}"
										variant="secondary"
										icon="edit"
										aria-label="Edit the {svc} {c.role} checklist"
									>
										Edit
									</Button>
								{/if}
							</div>
						</Card>
					</div>
				{/each}
			</div>
		</section>
	{/each}
</div>

<style>
	.import {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-4);
	}
	.import p {
		margin: var(--s-2) 0 0;
		max-width: 60ch;
	}
	.flash {
		margin: var(--s-4) 0 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-md);
		background: var(--okbg);
		color: var(--ok);
		font-weight: 600;
	}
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
	.more-steps {
		margin: var(--s-3) 0 0 44px;
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		margin-top: var(--s-5);
		padding-top: var(--s-4);
		border-top: 1px solid var(--ln);
	}
	.foot p {
		margin: 0;
	}
</style>
