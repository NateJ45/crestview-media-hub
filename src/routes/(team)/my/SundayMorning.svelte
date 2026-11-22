<script lang="ts">
	// The Sunday-morning layout (booth piece D): on a day you serve, My Sundays leads with what
	// you need in the booth. One dense band (arrive, job, where, the live/next lamp, your yes),
	// then three cards side by side: checklist progress, your team, and "Something's wrong?"
	// straight into the troubleshooting guides and search. Same theme as every other day;
	// dense through layout, never smaller text.
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';
	import { openSearch } from '#lib/components/wiki/search-state.svelte.js';
	import {
		Badge,
		Button,
		Card,
		ListRow,
		ProgressBar,
		StatusLamp,
		StatusMark
	} from '#lib/components/ui/index.js';
	import { inWords, type ServiceStatus } from '#lib/service-status.js';
	import { TROUBLESHOOTING_HREF, arriveBy, fixesFor } from '#lib/team-morning.js';
	import { withAmPm } from '#lib/team.js';
	import type { ReadyCard, SundayCard, TeamGroup } from '#lib/server/team-sundays.js';

	let {
		next,
		ready,
		status,
		groups,
		problem = '',
		oncant
	}: {
		next: SundayCard;
		ready: ReadyCard | null;
		status: ServiceStatus;
		/** This Sunday's teams for the services you serve. */
		groups: TeamGroup[];
		problem?: string;
		oncant: (e: MouseEvent) => void;
	} = $props();

	const arrive = $derived(arriveBy(next.jobs));
	const services = $derived([...new Set(next.jobs.map((j) => j.service))]);
	const rooms = $derived([...new Set(next.jobs.map((j) => j.room))]);
	const fixes = $derived(fixesFor([...new Set(next.jobs.map((j) => j.tone))]));
	const done = $derived(ready?.checklistDone ?? 0);
	const total = $derived(ready?.checklistSteps ?? 0);
	const checklistHref = $derived(`/my/checklist?id=${encodeURIComponent(next.id)}`);

	const lampWords = $derived(
		status.state === 'live' && status.service
			? `${status.service.name} should be on air now`
			: status.state === 'next' && status.service
				? `${status.service.name} starts in ${inWords(status.minutes)}`
				: 'Off air: your services are over for today'
	);

	let saying = $state(false);
	function sayIt() {
		saying = true;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			saying = false;
		};
	}
</script>

<!-- The band: everything you need to walk in with, on the first screen. -->
<Card class="s-12" tone="sky" label="Today">
	<div class="band">
		<p class="lamp" role="status">
			<StatusLamp state={status.state} />
			<span>{lampWords}</span>
		</p>
		<dl class="facts">
			<div class="fact lead">
				<dt><Icon name="clock" size={20} /> Arrive by</dt>
				<dd>{arrive ?? 'See the note'}</dd>
			</div>
			<div class="fact">
				<dt><Icon name="user" size={20} /> Your job</dt>
				<dd class="chips">
					{#each next.jobs as j (j.slot)}
						<span class="chip">
							<Badge tone={j.tone}>{j.role}</Badge>
							<span>{j.service}{j.time ? ` ${withAmPm(j.time)}` : ''}</span>
						</span>
					{/each}
				</dd>
			</div>
			<div class="fact">
				<dt><Icon name="route" size={20} /> Where</dt>
				<dd>{rooms.join(' and ')}</dd>
			</div>
		</dl>
		<div class="say">
			{#if next.confirmed}
				<StatusMark>You've said you'll be there</StatusMark>
				<form method="POST" action="?/unconfirm" use:enhance={sayIt}>
					<input type="hidden" name="id" value={next.id} />
					<Button variant="quiet" type="submit" disabled={saying}>Change my mind</Button>
				</form>
			{:else}
				<form method="POST" action="?/confirm" use:enhance={sayIt}>
					<input type="hidden" name="id" value={next.id} />
					<Button variant="secondary" type="submit" icon="check" disabled={saying}>
						I'll be there
					</Button>
				</form>
				<Button
					variant="quiet"
					href="/my/cant-make-it?id={encodeURIComponent(next.id)}"
					onclick={oncant}
				>
					I can't make it
				</Button>
			{/if}
		</div>
		{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
		{#if next.note}<p class="quiet">{next.note}</p>{/if}
	</div>
</Card>

<Card
	class="s-4 m-6"
	title="Your checklist"
	figure={total ? `${done} of ${total}` : undefined}
	figureTone={total && done === total ? 'ok' : 'default'}
>
	<div class="col">
		{#if total}
			<ProgressBar
				value={done}
				max={total}
				label="Checklist steps done"
				tone={next.jobs[0].tone}
				status={done === total ? 'Done' : undefined}
				statusTone="ok"
			/>
			<p class="quiet">
				{done === total
					? 'Every step ticked. Thank you.'
					: done === 0
						? 'Start at the top and tick as you go.'
						: `${total - done} ${total - done === 1 ? 'step' : 'steps'} to go.`}
			</p>
		{:else}
			<p class="quiet">No checklist for your job yet. Ask a coordinator what to do first.</p>
		{/if}
		<div class="foot">
			<Button href={checklistHref} iconEnd="arrow-right" full>Open my checklist</Button>
		</div>
	</div>
</Card>

<Card
	class="s-4 m-6"
	title="Your team"
	link={{ href: '/my/this-sunday/order', label: 'The usual order' }}
	pad="flush"
>
	{#if groups.length === 0}
		<p class="pad quiet">The rota for today isn't out yet.</p>
	{:else}
		{#each groups as g, gi (gi)}
			{#if services.length > 1 || groups.length > 1}
				<p class="gh"><Badge tone={g.kind}>{g.title}</Badge></p>
			{/if}
			<ul class="strips">
				{#each g.members as m (m.role)}
					<li class="strip tone-{m.tone}" class:needed={m.needed} class:you={m.you}>
						<span class="role">{m.role}</span>
						<span class="name">
							{m.needed ? 'Someone needed' : m.you ? `You (${m.name})` : m.name}
						</span>
						{#if m.confirmed}<span class="ok"><StatusMark>Confirmed</StatusMark></span>{/if}
					</li>
				{/each}
			</ul>
		{/each}
	{/if}
</Card>

<Card class="s-4 m-12" tone="warn" title="Something's wrong?" pad="flush">
	<ul class="ui-list">
		{#each fixes as f (f.href)}
			<ListRow title={f.title} href={f.href} />
		{/each}
		<ListRow
			title="Every troubleshooting guide"
			meta="Sound, slides, stream, cameras"
			href={TROUBLESHOOTING_HREF}
		/>
	</ul>
	<div class="pad">
		<Button variant="secondary" icon="search" full onclick={() => openSearch()}>
			Search the guides
		</Button>
	</div>
</Card>

<style>
	.band {
		display: grid;
		gap: var(--s-4);
	}
	.lamp {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		font-weight: 700;
		font-size: var(--t-md);
	}
	.facts {
		margin: 0;
		display: grid;
		gap: var(--s-3);
	}
	@media (min-width: 640px) {
		.facts {
			grid-template-columns: auto minmax(0, 1.4fr) minmax(0, 1fr);
			gap: 0;
		}
		.fact + .fact {
			border-left: 1px solid var(--ln2);
			padding-left: var(--s-5);
		}
		.fact {
			padding-right: var(--s-5);
		}
	}
	.fact {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		min-width: 0;
	}
	.fact dt {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		color: var(--ink2);
		font-weight: 600;
	}
	.fact dd {
		margin: 0;
		font-weight: 700;
		font-size: var(--t-md);
		line-height: 1.3;
	}
	.fact.lead dd {
		font-size: var(--t-2xl);
		line-height: 1.05;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.chips {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.chip {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
	}
	.say {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	.problem {
		color: var(--bad);
		font-weight: 600;
	}
	.quiet {
		color: var(--ink2);
	}
	.col {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		height: 100%;
	}
	.foot {
		margin-top: auto;
		padding-top: var(--s-2);
	}
	.pad {
		padding: var(--s-4) var(--s-5) var(--s-5);
	}
	.gh {
		padding: var(--s-3) var(--s-5) 0;
	}
	.strips {
		list-style: none;
		margin: 0;
		padding: var(--s-3) var(--s-5) var(--s-5);
		display: grid;
		gap: var(--s-2);
	}
	/* Scribble strips, as on The usual order: the job's colour as a label, the name big. */
	.strip {
		display: grid;
		grid-template-columns: 8.5rem minmax(0, 1fr);
		align-items: stretch;
		border-radius: var(--r-sm);
		overflow: hidden;
		background: var(--jb);
		box-shadow: inset 0 0 0 1px var(--ln);
	}
	.strip .role {
		display: flex;
		align-items: center;
		background: var(--js);
		color: #fff;
		font-weight: 700;
		font-size: var(--t-sm);
		padding: var(--s-1) var(--s-3);
	}
	.strip .name {
		padding: var(--s-2) var(--s-3);
		font-weight: 700;
		overflow-wrap: anywhere;
		min-height: var(--tap);
		display: flex;
		align-items: center;
	}
	.strip .ok {
		grid-column: 2;
		padding: 0 var(--s-3) var(--s-2);
	}
	.strip.you {
		box-shadow:
			inset 0 0 0 1px var(--ln),
			0 0 0 2px var(--sf),
			0 0 0 4px var(--sky);
	}
	.strip.needed {
		background: var(--warnbg);
		box-shadow: inset 0 0 0 2px var(--warn);
	}
	.strip.needed .name {
		color: var(--warn);
	}
	.tone-sound {
		--jb: var(--soundbg);
		--js: var(--soundsolid);
	}
	.tone-pp {
		--jb: var(--ppbg);
		--js: var(--ppsolid);
	}
	.tone-stream {
		--jb: var(--streambg);
		--js: var(--streamsolid);
	}
	.tone-cam {
		--jb: var(--cambg);
		--js: var(--camsolid);
	}
	@media (prefers-color-scheme: dark) {
		.strip .role {
			color: var(--kink);
		}
	}
</style>
