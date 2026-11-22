<script lang="ts">
	// The usual order (booth piece C): a fixed template per service laid out the way the booth's
	// slide software lays out a service (a running order on the left, the items as tiles with a
	// coloured label bar for the kind of item), each tile carrying the cue for the job you pick,
	// and who is on each job this Sunday beside it. Never this week's order: it says so.
	// Counts (no names) go to /admin/report so Nathan can see whether it gets used.
	import { onMount } from 'svelte';
	import { Badge, Card, PageHeader } from '#lib/components/ui/index.js';
	import {
		KINDS,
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
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const JOB_NAMES: Record<JobTone, string> = {
		sound: 'Sound',
		pp: 'ProPresenter',
		cam: 'Camera',
		stream: 'Stream'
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

	function count(key: UsageKey) {
		try {
			void fetch('/my/this-sunday/order/use', {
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

	function pickService(s: ServiceName) {
		if (s === service) return;
		service = s;
		job = firstJob(ORDERS[s], data.mine);
		count('order.service');
	}

	function pickJob(e: Event) {
		job = (e.currentTarget as HTMLSelectElement).value as JobTone;
		count('order.job');
	}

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
</script>

<svelte:head>
	<title>{anyWeek ? "This Sunday's order" : 'The usual order'} · Crestview Media Team</title>
</svelte:head>

<div class="page-wrap">
	<PageHeader
		title={anyWeek ? "This Sunday's order" : 'The usual order'}
		lede={anyWeek
			? "This week's running order from the order of worship, with what your job does at each point. On the day, the person leading wins."
			: "How each service usually runs, and what your job does at each point. It is the usual order, not this week's: on the day, the bulletin and the person leading win."}
		back={{ href: '/my/this-sunday', label: 'This Sunday' }}
	>
		{#snippet meta()}
			{#if real}
				<Badge tone="info">From this week's order of worship</Badge>
				<Badge>Received {receivedLabel(real.receivedAt)}</Badge>
			{:else}
				<Badge tone="info">Usual order, not this week's</Badge>
				{#if !orderChecked}<Badge tone="warn">Being checked</Badge>{/if}
			{/if}
		{/snippet}
	</PageHeader>

	<div class="tools">
		<div class="seg" role="group" aria-label="Service">
			{#each SERVICES as s (s)}
				<button
					type="button"
					class="svc-{s === 'Contemporary' ? 'C' : 'T'}"
					aria-pressed={service === s}
					onclick={() => pickService(s)}
				>
					<span class="sq" aria-hidden="true"></span>{s}
				</button>
			{/each}
		</div>
		<label class="cue-pick">
			<span>Show cues for</span>
			<select class="input" value={job} onchange={pickJob}>
				{#each order.jobs as j (j)}
					<option value={j}>{JOB_NAMES[j]}{data.mine.includes(j) ? ' (your job)' : ''}</option>
				{/each}
			</select>
		</label>
	</div>

	{#if !real && data.unread.includes(service)}
		<p class="unread">
			This week's {service} order of worship came in, but it could not be read, so this is the usual order.
			<a href="/my/this-sunday">Open the file on This Sunday</a>.
		</p>
	{/if}

	<div class="dash">
		<Card class="s-3 m-12 run-list" title="Running order" figure="{items.length} items" pad="flush">
			<ol class="pl">
				{#each items as i (i.n)}
					{#if i.n === 1 || items[i.n - 2].section !== i.section}
						<li class="pl-h" aria-hidden="true">{i.section}</li>
					{/if}
					<li>
						<a href="#item-{i.n}" class="pl-row tap" onclick={(e) => jump(e, i.n)}>
							<span class="num">{i.n}</span>
							<span class="kq k-{i.kind}" aria-hidden="true"></span>
							<span class="pl-t">{i.title}</span>
						</a>
					</li>
				{/each}
			</ol>
		</Card>

		<Card
			class="s-3 m-12 run-team"
			title="On the team"
			figure={data.date ? longDate(data.date) : undefined}
		>
			{#if team}
				<ul class="strips">
					{#each team as m (m.role)}
						<li class="strip tone-{m.tone}" class:needed={m.needed} class:you={m.you}>
							<span class="strip-role">{m.role}</span>
							<span class="strip-name">
								{m.needed ? 'Someone needed' : m.you ? `You (${m.name})` : m.name}
							</span>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="calm">
					{data.date
						? `No ${service} service on the rota for ${longDate(data.date)}.`
						: 'Nothing on the rota in the next few weeks.'}
				</p>
			{/if}
		</Card>

		<Card
			class="s-6 m-12 run-main"
			title={real ? `${service}, this Sunday` : `${service}, usually`}
			figure={JOB_NAMES[job] + ' cues'}
		>
			{#if real}
				{#if real.header.length}
					<p class="week-head">{real.header.slice(1).join(' · ')}</p>
				{/if}
				<p class="calm">
					The items are this week's. The cues come from the usual order, so check anything new.
				</p>
			{:else if anyWeek}
				<p class="calm">
					This service's order of worship has not come in yet, so this is the usual order.
				</p>
			{/if}
			<p class="key" aria-label="What the colours mean">
				{#each KINDS as k (k.key)}
					<span><i class="kq k-{k.key}" aria-hidden="true"></i>{k.label}</span>
				{/each}
			</p>
			{#key service}
				<div class="sections" in:rise>
					{#each order.sections as sec (sec.title)}
						<section class="sec" aria-labelledby="sec-{sec.title}">
							<h3 id="sec-{sec.title}">{sec.title}</h3>
							<ol class="tiles">
								{#each items.filter((i) => i.section === sec.title) as i (i.n)}
									{@const cue = i.cues[job]}
									<li class="tile" id="item-{i.n}" tabindex="-1">
										<div class="tile-body">
											<span class="tile-n">{i.n}</span>
											<strong class="tile-t">{i.title}</strong>
											{#if i.detail}<span class="tile-d">{i.detail}</span>{/if}
											{#if i.who || i.where}
												<span class="tile-w">
													{[i.who, i.where].filter(Boolean).join(' · ')}
												</span>
											{/if}
											{#if cue}
												<span class="cue tone-{job}">
													<i class="jq" aria-hidden="true"></i>
													<span>
														<span class="visually-hidden">{JOB_NAMES[job]}: </span>{cue}
													</span>
												</span>
											{:else}
												<span class="cue quiet">Nothing new for {JOB_NAMES[job]}</span>
											{/if}
										</div>
										<span class="tile-k k-{i.kind}">{kindLabel(i.kind)}</span>
									</li>
								{/each}
							</ol>
						</section>
					{/each}
				</div>
			{/key}
			{#if !mineHere && data.mine.length}
				<p class="foot">You are not on {JOB_NAMES[job]} this Sunday; these are that job's cues.</p>
			{/if}
		</Card>

		{#if service === 'Traditional' && data.blocking}
			{@const chart = data.blocking.chart}
			{@const cols = chart.head
				.map((h, i) => ({ h, i }))
				.filter(({ i }) => chart.rows.some((r) => r[i]))}
			<Card
				class="s-12 run-block"
				title="Blocking chart"
				figure="Received {receivedLabel(data.blocking.receivedAt)}"
			>
				<div class="block-wrap">
					<table class="block">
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
											<td data-h={c.h}>{r[c.i]}</td>
										{/if}
									{/each}
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
				<p class="foot">
					<a href="/worship/{data.blocking.id}?download">Download the Word file</a>
				</p>
			</Card>
		{/if}
	</div>
</div>

<style>
	.unread {
		margin: var(--s-4) 0 0;
		max-width: 60ch;
		color: var(--ink2);
	}
	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--s-3) var(--s-5);
	}
	.seg {
		display: inline-flex;
		gap: var(--s-1);
		padding: var(--s-1);
		background: var(--sf2);
		border: 1px solid var(--ln);
		border-radius: calc(var(--r-md) + var(--s-1));
	}
	.seg button {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-4);
		border: 0;
		border-radius: var(--r-md);
		background: transparent;
		color: var(--ink2);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--press),
			color var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	.seg button[aria-pressed='true'] {
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--e-1);
	}
	.seg .sq {
		width: 12px;
		height: 12px;
		border-radius: 3px;
		background: var(--sc);
	}
	.svc-C {
		--sc: var(--svcC);
	}
	.svc-T {
		--sc: var(--svcT);
	}
	.cue-pick {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		font-weight: 600;
		min-width: min(100%, 16rem);
	}
	@media (max-width: 639px) {
		.seg {
			display: grid;
			grid-auto-flow: column;
			grid-auto-columns: minmax(0, 1fr);
			width: 100%;
		}
		.seg button {
			justify-content: center;
		}
		.cue-pick {
			width: 100%;
		}
	}

	/* Column order: running order, tiles, team from 1280px; the team comes first below that,
	   so who is on sits above the long list on a phone. Below 1280px the running order hides:
	   the tiles are already in order. */
	:global(.run-list) {
		order: 1;
	}
	:global(.run-team) {
		order: 0;
	}
	:global(.run-main) {
		order: 1;
	}
	@media (max-width: 1279px) {
		:global(.dash > .card.run-list) {
			display: none;
		}
	}
	@media (min-width: 1280px) {
		:global(.run-main) {
			order: 2;
		}
		:global(.run-team) {
			order: 3;
		}
		:global(.dash > .card.run-list),
		:global(.dash > .card.run-team) {
			align-self: start;
			position: sticky;
			top: var(--gutter);
		}
	}

	.pl {
		list-style: none;
		margin: 0;
		padding: var(--s-2);
	}
	.pl-h {
		padding: var(--s-3) var(--s-3) var(--s-1);
		color: var(--ink2);
		font-weight: 700;
		font-size: var(--t-sm);
	}
	.pl-row {
		display: grid;
		grid-template-columns: 1.75rem 12px minmax(0, 1fr);
		gap: var(--s-2);
		align-items: center;
		min-height: var(--tap);
		padding: var(--s-1) var(--s-3);
		border-radius: var(--r-sm);
		color: var(--ink);
		text-decoration: none;
		font-size: var(--t-sm);
		line-height: 1.3;
		transition: background-color var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.pl-row:hover {
			background: var(--sf2);
		}
	}
	.num {
		color: var(--ink2);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		text-align: right;
	}
	.kq {
		display: inline-block;
		width: 12px;
		height: 12px;
		border-radius: 2px;
		background: var(--kc);
		flex-shrink: 0;
	}
	.k-song {
		--kc: var(--k-song);
	}
	.k-read {
		--kc: var(--k-read);
	}
	.k-word {
		--kc: var(--k-word);
	}
	.k-talk {
		--kc: var(--k-talk);
	}

	.strips {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
		gap: var(--s-2);
	}
	/* A scribble strip: the job's colour as a solid label on top, the name big under it. */
	.strip {
		display: flex;
		flex-direction: column;
		border-radius: var(--r-sm);
		overflow: hidden;
		background: var(--jb);
		box-shadow: inset 0 0 0 1px var(--ln);
	}
	.strip-role {
		background: var(--js);
		color: #fff;
		font-weight: 700;
		font-size: var(--t-sm);
		padding: 2px var(--s-3);
	}
	.strip-name {
		padding: var(--s-2) var(--s-3) var(--s-3);
		font-weight: 700;
		font-size: var(--t-md);
		line-height: 1.2;
		color: var(--ink);
		overflow-wrap: anywhere;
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
	.strip.needed .strip-name {
		color: var(--warn);
	}
	.tone-sound {
		--j: var(--sound);
		--jb: var(--soundbg);
		--js: var(--soundsolid);
	}
	.tone-pp {
		--j: var(--pp);
		--jb: var(--ppbg);
		--js: var(--ppsolid);
	}
	.tone-stream {
		--j: var(--stream);
		--jb: var(--streambg);
		--js: var(--streamsolid);
	}
	.tone-cam {
		--j: var(--cam);
		--jb: var(--cambg);
		--js: var(--camsolid);
	}
	@media (prefers-color-scheme: dark) {
		.strip-role {
			color: var(--kink);
		}
	}

	.key {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-4);
		margin: 0 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.key span {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
	}
	.key .kq {
		width: 22px;
		height: 12px;
	}
	.sections {
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
	}
	.sec h3 {
		font-size: var(--t-base);
		font-weight: 700;
		padding-bottom: var(--s-2);
		margin-bottom: var(--s-3);
		border-bottom: 2px solid var(--ln2);
	}
	.tiles {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
		gap: var(--s-3);
	}
	/* A slide tile: square-ish corners like the booth, the kind as a solid bar along the
	   bottom with its word, the number in the corner. */
	.tile {
		display: flex;
		flex-direction: column;
		min-height: 9.5rem;
		background: var(--sf);
		border-radius: var(--r-sm);
		box-shadow: inset 0 0 0 1px var(--ln2);
		overflow: hidden;
		scroll-margin: var(--s-16);
	}
	.tile:focus {
		outline: none;
	}
	.tile:focus-visible,
	.tile:global(.landed) {
		box-shadow:
			inset 0 0 0 1px var(--ln2),
			0 0 0 3px var(--sky);
	}
	@media (prefers-reduced-motion: no-preference) {
		.tile:global(.landed) {
			animation: landed 1.6s var(--ease-out) both;
		}
	}
	@keyframes landed {
		0%,
		55% {
			box-shadow:
				inset 0 0 0 1px var(--ln2),
				0 0 0 3px var(--sky);
		}
		100% {
			box-shadow:
				inset 0 0 0 1px var(--ln2),
				0 0 0 0 transparent;
		}
	}
	.tile-body {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		padding: var(--s-3) var(--s-3) var(--s-3);
		flex: 1;
	}
	.tile-n {
		color: var(--ink2);
		font-weight: 700;
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	.tile-t {
		font-size: var(--t-md);
		line-height: 1.25;
		overflow-wrap: anywhere;
	}
	.cue {
		display: flex;
		gap: var(--s-2);
		align-items: baseline;
		margin-top: auto;
		padding-top: var(--s-2);
		color: var(--j);
		font-weight: 600;
		line-height: 1.35;
	}
	.cue .jq {
		flex-shrink: 0;
		width: 10px;
		height: 10px;
		border-radius: 2px;
		background: var(--js);
		transform: translateY(1px);
	}
	.cue.quiet {
		color: var(--ink3);
		font-weight: 400;
	}
	.tile-k {
		background: var(--kc);
		color: var(--kink);
		font-weight: 700;
		font-size: var(--t-sm);
		padding: 2px var(--s-3);
	}
	.calm,
	.foot {
		color: var(--ink2);
	}
	.foot {
		margin-top: var(--s-4);
	}
	.tile-d {
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	.tile-w {
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
	.week-head {
		margin: 0 0 var(--s-1);
		font-weight: 600;
	}
	:global(.run-main) .calm {
		margin: 0 0 var(--s-3);
	}
	:global(.run-block) {
		order: 2;
	}
	.block-wrap {
		overflow-x: auto;
	}
	.block {
		width: 100%;
		border-collapse: collapse;
	}
	.block th,
	.block td {
		text-align: left;
		vertical-align: top;
		padding: var(--s-2) var(--s-3);
		border-bottom: 1px solid var(--ln);
	}
	.block thead th {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: 600;
	}
	/* Phones: each row becomes a small card, column names beside the values. */
	@media (max-width: 639px) {
		.block thead {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip: rect(0 0 0 0);
		}
		.block,
		.block tbody,
		.block tr,
		.block th,
		.block td {
			display: block;
		}
		.block tr {
			padding: var(--s-2) 0;
			border-bottom: 1px solid var(--ln);
		}
		.block th,
		.block td {
			border: 0;
			padding: var(--s-1) 0;
		}
		.block td:empty {
			display: none;
		}
		.block td::before {
			content: attr(data-h) ': ';
			color: var(--ink2);
			font-weight: 600;
		}
	}
</style>
