<script lang="ts">
	// This Sunday (Detail template): who is on each service, job colours beside the job
	// names, then the day's details, who is learning and who is on standby at the side.
	import Icon from '#lib/components/Icon.svelte';
	import WorshipDocs from '#lib/components/WorshipDocs.svelte';
	import {
		Badge,
		StatusMark,
		Button,
		Card,
		EmptyState,
		ListRow,
		PageHeader
	} from '#lib/components/ui/index.js';
	import { vtName } from '#lib/motion.js';
	import { longDate, withAmPm } from '#lib/team.js';
	import type { JobTone } from '#lib/team.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const t = $derived(data.team);
	const serving = $derived(t.people.length);
	const youServe = $derived(t.people.some((p) => p.you));
	const groups = $derived(t.rows.flatMap((r) => r.groups));
	const gaps = $derived(groups.reduce((n, g) => n + g.members.filter((m) => m.needed).length, 0));

	const label = (name: string) => (name === data.rota ? `You (${name})` : name);
	const time = (v: string | null) => (v ? withAmPm(v) : 'Time in the note');
</script>

<svelte:head><title>This Sunday · Crestview Media Team</title></svelte:head>

{#snippet avatar(name: string, tone: JobTone | 'none', you: boolean, needed = false)}
	<span class="av tone-{needed ? 'none' : tone}" class:you class:needed aria-hidden="true">
		{needed ? '?' : name.slice(0, 1)}
	</span>
{/snippet}

<div class="page-wrap">
	<div style:view-transition-name={t.date ? vtName('sunday', t.date) : undefined}>
		<PageHeader
			title={t.date ? "This Sunday's team" : 'No services coming up'}
			lede={t.date ? undefined : 'The rota has nothing in the next few weeks.'}
			back={{ href: '/my', label: 'My Sundays' }}
		>
			{#snippet actions()}
				{#if t.date}
					<Button variant="secondary" href="/my/this-sunday/order" icon="list">
						{data.worship?.ordered.length ? "This Sunday's order" : 'The usual order'}
					</Button>
				{/if}
			{/snippet}
			{#snippet meta()}
				{#if t.date}
					<Badge>{longDate(t.date)}</Badge>
					{#if serving}
						<span class="people">
							<span class="stack" aria-hidden="true">
								{#each t.people.slice(0, 7) as p, i (p.name)}
									<span
										class="dot tone-{p.tone}"
										class:you={p.you}
										style:z-index={20 - i}
										style:animation-delay="{80 + i * 40}ms"
									>
										{p.name.slice(0, 1)}
									</span>
								{/each}
							</span>
							<span class="count">{serving} {serving === 1 ? 'person' : 'people'} serving</span>
						</span>
					{/if}
					{#if gaps}<Badge tone="warn" dot>
							{gaps}
							{gaps === 1 ? 'job' : 'jobs'} still needed
						</Badge>{/if}
				{/if}
			{/snippet}
		</PageHeader>
	</div>

	{#if !t.date}
		<Card pad="lg" label="No services">
			<EmptyState title="Nothing on the rota yet" icon="calendar">
				When the coordinators add the next Sundays, the team shows here.
				{#snippet action()}
					<Button variant="secondary" href="/my">Back to My Sundays</Button>
				{/snippet}
			</EmptyState>
		</Card>
	{:else}
		<div class="grid-main">
			<div class="stack-col">
				{#each t.rows as row (row.id)}
					{#if row.special && t.rows.length > 1}
						<h2 class="row-h">{row.note || 'Special service'}</h2>
					{/if}
					<div class="services">
						{#each row.groups as g (g.title)}
							<Card pad="flush" label="{g.title} team">
								<div class="svc-head {g.kind}">
									<h2 class="h2">
										<Badge tone={g.kind}>{g.title}</Badge>
									</h2>
									<p class="svc-meta">
										<span><Icon name="clock" size={20} /> {time(g.time)}</span>
										<span><Icon name="route" size={20} /> {g.room}</span>
									</p>
								</div>
								<ul class="ui-list">
									{#each g.members as m (m.role)}
										<ListRow title={m.needed ? 'Someone needed' : label(m.name)} current={m.you}>
											{#snippet leading()}{@render avatar(
													m.name,
													m.tone,
													m.you,
													m.needed
												)}{/snippet}
											{#snippet trailing()}
												{#if m.confirmed}<StatusMark>Confirmed</StatusMark>{/if}
												<Badge tone={m.needed ? 'warn' : m.tone}>{m.role}</Badge>
											{/snippet}
										</ListRow>
									{/each}
								</ul>
							</Card>
						{/each}
					</div>
				{/each}
			</div>

			<div class="stack">
				<Card pad="lg" tone="tint" label="The day">
					<h2 class="h2">The day</h2>
					<dl class="facts">
						<div>
							<dt>Date</dt>
							<dd>{longDate(t.date)}</dd>
						</div>
						{#each groups as g (g.title)}
							<div>
								<dt>{g.title}</dt>
								<dd>{time(g.time)}, {g.room}</dd>
							</div>
						{/each}
					</dl>
					{#if youServe}
						<div class="side-btn">
							<Button variant="secondary" full href="/my" iconEnd="arrow-right">
								My time and checklist
							</Button>
						</div>
					{/if}
				</Card>

				{#if data.worship}
					<WorshipDocs week={data.worship} orderHref="/my/this-sunday/order" />
				{/if}

				{#each t.rows as row (row.id)}
					{#if row.learning || row.standby || row.away.length}
						<Card title="Also this week" pad="flush">
							<ul class="ui-list">
								{#if row.learning}
									<ListRow title={label(row.learning)} meta="Learning alongside the team">
										{#snippet leading()}{@render avatar(
												row.learning,
												'none',
												row.learning === data.rota
											)}{/snippet}
										{#snippet trailing()}<Badge tone="info">Learning</Badge>{/snippet}
									</ListRow>
								{/if}
								{#if row.standby}
									<ListRow title={label(row.standby)} meta="Ready to step in">
										{#snippet leading()}{@render avatar(
												row.standby,
												'none',
												row.standby === data.rota
											)}{/snippet}
										{#snippet trailing()}<Badge>On standby</Badge>{/snippet}
									</ListRow>
								{/if}
								{#if row.away.length}
									<ListRow title="Away this week" meta={row.away.join(', ')} />
								{/if}
							</ul>
						</Card>
					{/if}
				{/each}

				<p class="foot">
					Someone can't come? The coordinators sort it out, and you'll get an email if anything
					changes for you.
				</p>
			</div>
		</div>
	{/if}
</div>

<style>
	.people {
		display: inline-flex;
		align-items: center;
		gap: var(--s-3);
	}
	.stack {
		display: flex;
		flex-direction: column;
		gap: var(--s-6);
	}
	.people .stack {
		flex-direction: row;
		gap: 0;
	}
	.stack-col {
		display: flex;
		flex-direction: column;
		gap: var(--s-6);
	}
	.dot {
		width: 34px;
		height: 34px;
		margin-left: -8px;
		border-radius: var(--r-pill);
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 15px;
		font-weight: 700;
		box-shadow: 0 0 0 3px var(--sf);
		animation: dot var(--dur-3) var(--ease-spring) both;
	}
	.dot:first-child {
		margin-left: 0;
	}
	.count {
		font-weight: 600;
		color: var(--ink2);
	}
	.row-h {
		font-family: var(--serif);
		font-size: var(--t-lg);
	}
	.services {
		display: grid;
		gap: var(--s-5);
	}
	@media (min-width: 1280px) {
		.services:has(> :nth-child(2)) {
			grid-template-columns: 1fr 1fr;
		}
	}
	.svc-head {
		padding: var(--s-5) var(--s-5) var(--s-4);
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		border-bottom: 1px solid var(--ln);
		border-top: 5px solid var(--sc);
		border-radius: var(--r-lg) var(--r-lg) 0 0;
	}
	.svcC {
		--sc: var(--svcC);
	}
	.svcT {
		--sc: var(--svcT);
	}
	.svc-meta {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-5);
		color: var(--ink2);
	}
	.svc-meta span {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
	}
	.h2 {
		font-size: var(--t-md);
		font-weight: 700;
	}
	.av {
		flex-shrink: 0;
		width: 44px;
		height: 44px;
		border-radius: var(--r-pill);
		display: flex;
		align-items: center;
		justify-content: center;
		font-weight: 700;
		font-size: var(--t-base);
	}
	.tone-none {
		background: var(--sf2);
		color: var(--ink2);
	}
	.tone-sound {
		background: var(--soundbg);
		color: var(--sound);
	}
	.tone-pp {
		background: var(--ppbg);
		color: var(--pp);
	}
	.tone-stream {
		background: var(--streambg);
		color: var(--stream);
	}
	.tone-cam {
		background: var(--cambg);
		color: var(--cam);
	}
	.av.needed {
		background: var(--warnbg);
		color: var(--warn);
		box-shadow: inset 0 0 0 2px var(--warn);
	}
	.you {
		box-shadow:
			0 0 0 3px var(--sf),
			0 0 0 5px var(--sky);
	}
	.facts {
		margin: var(--s-3) 0 0;
	}
	.facts > div {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: var(--s-3) 0;
	}
	.facts > div + div {
		border-top: 1px solid var(--ln);
	}
	.facts dt {
		color: var(--ink2);
	}
	.facts dd {
		margin: 0;
		font-weight: 600;
	}
	.side-btn {
		margin-top: var(--s-4);
	}
	.foot {
		color: var(--ink2);
	}
	@keyframes dot {
		from {
			transform: scale(0.5);
			opacity: 0;
		}
		to {
			transform: scale(1);
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.dot {
			animation: none;
		}
	}
</style>
