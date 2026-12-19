<script lang="ts">
	// One service day on the Full rota (from 1024px): the date, what is still needed, then each
	// service's jobs with who is on them. A day the reader is on says so in one accent line at
	// the top of the card ("You're on Camera, Traditional") and bolds their row, so the header
	// keeps the whole date. When the card is the wide last one of its month the services sit
	// side by side (DESIGN.md "Full rota").
	import { serviceName } from '#lib/catalog.js';
	import { orderedServiceIds } from '#lib/service-sort.js';
	import Icon from '#lib/components/Icon.svelte';
	import { dayDate } from '#lib/team.js';
	import { contextMenu } from '#lib/components/ui/context-menu.svelte.js';
	import {
		Badge,
		Button,
		Card,
		FootLink,
		JobCell,
		PersonLink,
		StatusChip
	} from '#lib/components/ui/index.js';
	import type { RotaDay } from '#lib/full-rota.js';

	type Job = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';

	let {
		day,
		me,
		past = false,
		profileHref,
		jobHref,
		dateHref,
		onplaces
	}: {
		day: RotaDay;
		/** The reader's rota name. */
		me: string;
		past?: boolean;
		/** Where a name goes, when the reader may open profiles. */
		profileHref?: (name: string, mine: boolean) => string;
		/** Where a job goes, when the reader may open job pages. */
		jobHref?: (tone: string) => string;
		/** The day's service page (`/my/schedule/<date>`). */
		dateHref?: string;
		/** A leader who may change this date's places: opens them in a sheet (Many weeks). */
		onplaces?: () => void;
	} = $props();

	// The jobs grouped by service, then the whole-day ones; empty groups are left out.
	const groups = $derived(
		[...orderedServiceIds(true, day.date), 'Both services']
			.map((service) => ({
				service,
				jobs: day.jobs.filter(
					(j) =>
						j.service === service && j.name !== '—' && !(service === 'Both services' && !j.name)
				)
			}))
			.filter((g) => g.jobs.length)
	);
	// A special with jobs at one service only is its own service, not the one it started from.
	const oneOff = $derived(
		day.special && groups.filter((g) => g.service !== 'Both services').length <= 1
	);
	const mine = $derived(
		day.jobs
			.filter((j) => j.mine)
			.map((j) =>
				oneOff || j.service === 'Both services' ? j.job : `${j.job}, ${serviceName(j.service)}`
			)
			.join(' and ')
	);
</script>

{#snippet who(name: string, you: boolean, small = false)}
	<PersonLink {name} {you} size={small ? 24 : 32} href={profileHref?.(name, you)} />
{/snippet}

<Card title={dayDate(day.date)} level={3}>
	{#snippet action()}
		<span class="cluster">
			{#if day.open && !past}
				<StatusChip state="state-needed" variant="dashed" label="{day.open} needed" />
			{/if}
		</span>
	{/snippet}
	{#if day.mine}
		<p class="you">
			<Icon name="check" size={16} stroke={2.6} />
			<span>{past ? 'You were on' : "You're on"}{mine ? ` ${mine}` : ''}</span>
		</p>
	{/if}
	{#if day.special || day.note}
		<p class="cluster fine">
			{#if day.special}<Badge tone="info">Special</Badge>{/if}
			{#if day.note}<span>{day.note}</span>{/if}
		</p>
	{/if}
	<div
		class="services"
		use:contextMenu={() =>
			onplaces && !past
				? {
						label: dayDate(day.date),
						groups: [[{ label: 'Fill or change places', icon: 'edit', onselect: onplaces }]]
					}
				: null}
	>
		{#each groups as g (g.service)}
			<section>
				{#if !oneOff}<h4 class="fine">{serviceName(g.service)}</h4>{/if}
				<ul class="pa-list rows">
					{#each g.jobs as j (j.key)}
						<li class:mine={j.mine}>
							<JobCell job={j.tone as Job} name={j.job} href={jobHref?.(j.tone)} />
							{#if j.name}
								<span class="person">
									{@render who(j.name, j.mine, j.yes !== undefined && !past)}
									{#if !past && j.yes !== undefined}
										<span class="answer">
											<StatusChip
												state={j.yes ? 'state-confirmed' : 'state-not-yet'}
												label={j.yes ? 'Said yes' : 'Not answered yet'}
												variant="text"
												short="always"
											/>
										</span>
									{/if}
								</span>
							{:else}
								<span>
									{#if past}
										<StatusChip label="Nobody" variant="dashed" />
									{:else}
										<StatusChip state="state-needed" variant="dashed" />
									{/if}
								</span>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/each}
	</div>
	{#if day.standby || day.learning}
		<p class="cluster fine">
			{#if day.standby}<span class="cluster">
					Standby: {@render who(day.standby, day.standby === me, true)}
				</span>{/if}
			{#if day.learning}<span class="cluster">
					Learning: {@render who(day.learning, day.learning === me, true)}
				</span>{/if}
		</p>
	{/if}
	{#if onplaces && !past}
		<p class="edit">
			<Button variant="quiet" size="sm" icon="edit" onclick={onplaces}>
				Fill or change places
			</Button>
		</p>
	{/if}
	{#if dateHref}
		<FootLink href={dateHref} label="Open this service" />
	{/if}
</Card>

<style>
	.you {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--accbg);
		color: var(--acc);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	/* One column in a card of ordinary width; side by side when the card spans the row. */
	.services {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(17rem, 100%), 1fr));
		gap: var(--s-3) var(--s-6);
		align-items: start;
	}
	.services section {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
	}
	h4 {
		margin: 0;
	}
	.edit {
		margin: 0;
	}
	/* The name takes what the row has left (a smaller picture beside an answer); the answer sits at the end and never costs it width. */
	.person {
		display: flex;
		align-items: center;
		gap: var(--s-1);
		flex: 1 1 0;
		min-width: 0;
		justify-content: space-between;
	}
	.answer {
		flex: none;
	}
</style>
