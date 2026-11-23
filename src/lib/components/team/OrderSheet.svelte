<script lang="ts">
	// The order, as a run sheet (booth piece C): one column, each section a card, each item a
	// row with its number, what it is, who leads and what YOUR job does there. This week's items
	// when the planner's order of worship was read, otherwise the usual order (it says so).
	// Counts (no names) go to /admin/report so Nathan can see whether it gets used.
	import { onMount } from 'svelte';
	import {
		Avatar,
		Badge,
		Card,
		Field,
		JobCell,
		PageHeader,
		Segmented,
		Toolbar,
		Table
	} from '#lib/components/ui/index.js';
	import {
		ORDERS,
		firstJob,
		firstService,
		kindLabel,
		numbered,
		orderChecked
	} from '#lib/content/order.js';
	import type { UsageKey } from '#lib/order-use.js';
	import { rise } from '#lib/motion.js';
	import { longDate } from '#lib/team.js';
	import { receivedLabel } from '#lib/worship.js';
	import type { JobTone, ServiceName } from '#lib/team.js';
	import type { OrderPageData } from '#lib/server/team-order.js';

	// The order as a run sheet, for /my/this-sunday/order (the team) and /worship/order (the
	// worship team: the same sheet with first names and no "your job"). `countUrl` is where
	// the use counts go; the worship page passes none, so it counts nothing.
	let {
		data,
		back,
		countUrl,
		worship = false
	}: {
		data: OrderPageData;
		back: { href: string; label: string };
		countUrl?: string;
		worship?: boolean;
	} = $props();

	const JOB_NAMES: Record<JobTone, string> = {
		sound: 'Sound',
		pp: 'ProPresenter',
		cam: 'Camera',
		stream: 'Stream',
		photo: 'Photo',
		video: 'Video'
	};
	const SERVICES: ServiceName[] = ['Traditional', 'Contemporary'];

	// svelte-ignore state_referenced_locally
	let service = $state<ServiceName>(firstService(data.served));
	// svelte-ignore state_referenced_locally
	let job = $state<JobTone>(firstJob(ORDERS[firstService(data.served)], data.mine));

	// This Sunday's order when the planner's order of worship came in and could be read
	// (#lib/worship.ts); otherwise the usual order, which says so.
	const anyWeek = $derived(Object.keys(data.week).length > 0);
	const real = $derived(data.week[service]);
	const order = $derived(real?.order ?? ORDERS[service]);
	const items = $derived(numbered(order));
	const team = $derived(data.teams[service]);
	const mineHere = $derived(team?.some((m) => m.you && m.tone === job) ?? false);
	const jobOptions = $derived(
		order.jobs.map((j) => ({
			value: j,
			label: `${JOB_NAMES[j]}${data.mine.includes(j) ? ' (your job)' : ''}`
		}))
	);

	function count(key: UsageKey) {
		if (!countUrl) return;
		try {
			void fetch(countUrl, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ key }),
				keepalive: true
			}).catch(() => {});
		} catch {
			// counting must never get in the way of reading
		}
	}

	onMount(() => count('order.view'));

	function jump(e: MouseEvent, n: number) {
		const el = document.getElementById(`item-${n}`);
		if (!el) return;
		e.preventDefault();
		history.replaceState(history.state, '', `#item-${n}`);
		el.scrollIntoView({
			behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
			block: 'center'
		});
		el.focus({ preventScroll: true });
		el.classList.remove('landed');
		void el.offsetWidth;
		el.classList.add('landed');
		count('order.jump');
	}

	function pickService(v: string) {
		const s = v as ServiceName;
		if (s === service) return;
		service = s;
		job = firstJob(ORDERS[s], data.mine);
		count('order.service');
	}
</script>

<svelte:head>
	<title>{anyWeek ? "This Sunday's order" : 'The usual order'} · Crestview Media Team</title>
</svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title={anyWeek ? "This Sunday's order" : 'The usual order'}
		lede={anyWeek
			? worship
				? "This week's running order from the order of worship, with what each booth job does at each point. On the day, the person leading wins."
				: "This week's running order from the order of worship, with what your job does at each point. On the day, the person leading wins."
			: worship
				? "How each service usually runs, and what each booth job does at each point. It is the usual order, not this week's: on the day, the bulletin and the person leading win."
				: "How each service usually runs, and what your job does at each point. It is the usual order, not this week's: on the day, the bulletin and the person leading win."}
		{back}
		status={real
			? `From this week's order of worship, received ${receivedLabel(real.receivedAt)}`
			: orderChecked
				? undefined
				: 'Still being checked by the coordinators'}
	></PageHeader>

	<!-- The service switch comes before the running order it changes: on a phone the jump list
	     is first, so a switch under it meant scrolling past 17 items to reach it. -->
	<Toolbar label="Order options">
		{#snippet start()}
			<Segmented
				name="order-service"
				legend="Service"
				value={service}
				options={SERVICES.map((s) => ({ value: s, label: s }))}
				onchange={pickService}
			/>
		{/snippet}
		{#snippet end()}
			<Field
				label="Show cues for"
				id="cue-job"
				type="select"
				options={jobOptions}
				bind:value={job}
				onchange={() => count('order.job')}
			/>
		{/snippet}
	</Toolbar>

	<div class="col-rail rail-first">
		<div class="rail sticky jumpcol">
			<Card title="Running order" figure="{items.length} items, tap to jump" pad="flush">
				<ol class="jump">
					{#each items as i (i.n)}
						<li>
							<a href="#item-{i.n}" class="tap" onclick={(e) => jump(e, i.n)}>
								<span class="num" aria-hidden="true">{i.n}</span>
								<span>{i.title}</span>
							</a>
						</li>
					{/each}
				</ol>
			</Card>
		</div>
		<div class="stack">
			{#if !real && data.unread.includes(service)}
				<p class="note">
					This week's {service} order of worship came in, but it could not be read, so this is the usual
					order. <a href={back.href}>Open the file from {back.label}</a>.
				</p>
			{:else if real}
				<p class="note">
					{real.header.length ? `${real.header.slice(1).join(' · ')}. ` : ''}The items are this
					week's. The cues come from the usual order, so check anything new.
				</p>
			{:else if anyWeek}
				<p class="note">
					This service's order of worship has not come in yet, so this is the usual order.
				</p>
			{/if}

			{#key service}
				<div class="stack" in:rise={{ duration: 140 }}>
					{#each order.sections as sec (sec.title)}
						<Card title={sec.title} pad="flush">
							<ol class="ui-list sheet">
								{#each items.filter((i) => i.section === sec.title) as i (i.n)}
									{@const cue = i.cues[job]}
									<li class="item" id="item-{i.n}" tabindex="-1">
										<span class="num" aria-hidden="true">{i.n}</span>
										<div class="body">
											<p class="what">
												<strong>{i.title}</strong>
												<Badge>{kindLabel(i.kind)}</Badge>
											</p>
											{#if i.detail}<p class="meta">{i.detail}</p>{/if}
											{#if i.who || i.where}
												<p class="meta">{[i.who, i.where].filter(Boolean).join(' · ')}</p>
											{/if}
											{#if cue}
												<p class="cue">
													<Badge tone={job}>{JOB_NAMES[job]}</Badge>
													<span>{cue}</span>
												</p>
											{:else}
												<p class="meta">Nothing new for {JOB_NAMES[job]}</p>
											{/if}
										</div>
									</li>
								{/each}
							</ol>
						</Card>
					{/each}
				</div>
			{/key}
			{#if !mineHere && data.mine.length}
				<p class="meta">You are not on {JOB_NAMES[job]} this Sunday; these are that job's cues.</p>
			{/if}

			<Card title="On the team" figure={data.date ? longDate(data.date) : undefined} pad="flush">
				{#if team}
					<ul class="ui-list">
						{#each team as m (m.role)}
							<li class="item team">
								<Avatar name={m.needed ? '?' : m.name} size={32} />
								<span class="name">
									{m.needed ? 'Someone needed' : m.you ? `You (${m.name})` : m.name}
								</span>
								<JobCell job={m.tone} name={m.role} />
							</li>
						{/each}
					</ul>
				{:else}
					<p class="note">
						{data.date
							? `No ${service} service on the rota for ${longDate(data.date)}.`
							: 'Nothing on the rota in the next few weeks.'}
					</p>
				{/if}
			</Card>

			{#if service === 'Traditional' && data.blocking}
				{@const chart = data.blocking.chart}
				{@const cols = chart.head
					.map((h, i) => ({ h, i }))
					.filter(({ i }) => chart.rows.some((r) => r[i]))}
				<Card title="Blocking chart" figure="Received {receivedLabel(data.blocking.receivedAt)}">
					<Table caption="Blocking chart" captionHidden stack>
						<thead>
							<tr>
								{#each cols as c (c.i)}<th scope="col">{c.h}</th>{/each}
							</tr>
						</thead>
						<tbody>
							{#each chart.rows as r, ri (ri)}
								<tr>
									{#each cols as c (c.i)}
										{#if c.i === 0}
											<th scope="row">{r[c.i]}</th>
										{:else}
											<td data-label={c.h}>{r[c.i]}</td>
										{/if}
									{/each}
								</tr>
							{/each}
						</tbody>
					</Table>
					<p class="meta">
						<a href="/worship/{data.blocking.id}?download">Download the Word file</a>
					</p>
				</Card>
			{/if}
		</div>
	</div>
</div>

<style>
	.jump {
		list-style: none;
		margin: 0;
		padding: 0;
		max-height: 16rem;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	@media (min-width: 1024px) {
		.jump {
			max-height: calc(100dvh - 8rem);
		}
	}
	.jump a {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		padding: var(--s-2) var(--s-5);
		color: var(--ink);
		text-decoration: none;
	}
	.jump a:hover,
	.jump a:active {
		background: var(--sf2);
	}
	.jump li + li {
		border-top: 1px solid var(--ln);
	}
	.item:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	:global(.item.landed) {
		animation: landed var(--dur-3) var(--ease-out);
	}
	@keyframes landed {
		from {
			background: var(--skybg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		:global(.item.landed) {
			animation: none;
		}
	}
	.note,
	.meta {
		margin: 0;
		color: var(--ink2);
	}
	.meta {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	.note {
		max-width: 62ch;
	}
	.item {
		display: flex;
		align-items: flex-start;
		gap: var(--s-4);
		padding: var(--s-4) var(--s-5);
	}
	.item.team {
		align-items: center;
	}
	.name {
		flex: 1;
		min-width: 0;
		font-weight: 600;
	}
	.num {
		flex-shrink: 0;
		min-width: 2ch;
		font-size: var(--t-md);
		font-weight: 700;
		color: var(--ink3);
		font-variant-numeric: tabular-nums;
	}
	.body {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.what,
	.cue {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
	}
	.what strong {
		font-size: var(--t-md);
	}
	.cue {
		margin-top: var(--s-1);
	}
</style>
