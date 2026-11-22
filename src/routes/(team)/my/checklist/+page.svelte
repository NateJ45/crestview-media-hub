<script lang="ts">
	// My checklist: each of my jobs' steps (a checklist edited in the hub at
	// /admin/checklists, or the Sheet's Checklists tab where none is published), ticks saved in
	// D1. Works offline: the service worker keeps this page, ticks wait in a queue on the
	// phone and are sent when it is back online. Built for a dim booth on a Sunday morning:
	// whole-row tap targets, a tick that pops, and the count always in view.
	import { onMount } from 'svelte';
	import { invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import BlockBody from '#lib/editor/BlockBody.svelte';
	import type { Block } from '#lib/editor/types.js';
	import { can } from '#lib/capabilities.js';
	import Icon from '#lib/components/Icon.svelte';
	import {
		Badge,
		Button,
		Card,
		EmptyState,
		ListRow,
		PageHeader,
		SegMeter
	} from '#lib/components/ui/index.js';
	import { brushUpFor } from '#lib/content/brush-up.js';
	import { rise } from '#lib/motion.js';
	import { PROBLEM_FORM_URL, longDate, withAmPm } from '#lib/team.js';
	import {
		enqueue,
		loadQueue,
		removeSent,
		saveQueue,
		tickedNow,
		type QueuedTick
	} from '#lib/tick-queue.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const c = $derived(data.checklist);

	let queue = $state<QueuedTick[]>([]);
	let status = $state<'saved' | 'saving' | 'queued' | 'idle'>('idle');
	let sending = false;

	const store = () => (typeof localStorage === 'undefined' ? undefined : localStorage);

	async function flush() {
		if (sending || !queue.length) return;
		if (!navigator.onLine) {
			status = 'queued';
			return;
		}
		sending = true;
		status = 'saving';
		const batch = [...queue];
		try {
			const res = await fetch('/my/checklist/ticks', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ ops: batch })
			});
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			// Reload the ticks before dropping the queued copies, so nothing flickers back.
			await invalidate('rota:data');
			queue = removeSent(queue, batch);
			saveQueue(store(), queue);
			status = queue.length ? 'queued' : 'saved';
		} catch {
			status = 'queued';
		} finally {
			sending = false;
		}
		if (queue.length && navigator.onLine && status !== 'queued') void flush();
	}

	function change(serviceId: string, step: string, ticked: boolean) {
		queue = enqueue(queue, { serviceId, step, ticked, at: new Date().toISOString() });
		saveQueue(store(), queue);
		void flush();
	}

	onMount(() => {
		queue = loadQueue(store());
		void flush();
		const online = () => void flush();
		window.addEventListener('online', online);
		return () => window.removeEventListener('online', online);
	});

	const lists = $derived(
		c.lists.map((l) => ({
			...l,
			steps: l.steps.map((s) => ({
				...s,
				done: c.card ? tickedNow(queue, c.card.id, s.key, s.done) : s.done
			}))
		}))
	);
	const total = $derived(lists.reduce((n, l) => n + l.steps.length, 0));
	const done = $derived(lists.reduce((n, l) => n + l.steps.filter((s) => s.done).length, 0));
	const allDone = $derived(total > 0 && done === total);
	const roles = $derived([...new Set(lists.map((l) => l.role))].join(' and '));
	const arrive = $derived(c.card?.jobs.find((j) => j.arrive)?.arrive ?? null);
	const brush = $derived(brushUpFor(c.card?.jobs.map((j) => j.role) ?? []));
	const job = $derived(c.card?.jobs[0]);

	function clearAll() {
		if (!c.card) return;
		for (const l of lists) for (const s of l.steps) if (s.done) change(c.card.id, s.key, false);
	}

	const canEdit = $derived(can(page.data.myRoles, 'checklists.edit'));
	const docOf = (blocks: Block[]) => ({ blocks, headings: [] });
	const editedWhen = (iso: string) =>
		new Intl.DateTimeFormat('en-US', {
			timeZone: 'America/New_York',
			weekday: 'short',
			month: 'short',
			day: 'numeric'
		}).format(new Date(iso));

	const statusWords = {
		idle: '',
		saving: 'Saving...',
		saved: 'Saved',
		queued: "Saved on this phone. It will sync when you're back online."
	};
</script>

<svelte:head><title>My checklist · Crestview Media Team</title></svelte:head>

<div class="page-wrap">
	<PageHeader
		title={c.card ? `${roles || 'Your'} checklist` : 'My checklist'}
		lede={c.card ? undefined : "Your job's steps for Sunday show here when you're on the rota."}
		back={{ href: '/my', label: 'My Sundays' }}
	>
		{#snippet meta()}
			{#if c.card}
				<Badge>{longDate(c.card.date)}</Badge>
				{#if job}
					<Badge tone={job.service === 'Contemporary' ? 'svcC' : 'svcT'}>
						{c.card.special && c.card.note ? c.card.note : job.service}{job.time
							? ` ${withAmPm(job.time)}`
							: ''}
					</Badge>
					<Badge>{job.room}</Badge>
				{/if}
			{/if}
		{/snippet}
	</PageHeader>

	{#if !c.card}
		<Card pad="lg" label="No checklist yet">
			<EmptyState title="No checklist to tick yet" icon="list">
				You're not on a job in the coming weeks. When you are, its steps show here.
				{#snippet action()}
					<Button variant="secondary" href="/my">Back to My Sundays</Button>
				{/snippet}
			</EmptyState>
		</Card>
	{:else}
		<div class="grid-main">
			<div class="stack">
				<div class="progress-strip">
					<SegMeter
						value={done}
						max={total}
						label="Steps done"
						tone={lists.length === 1 ? lists[0].tone : undefined}
					/>
					<p class="save s-{status}" aria-live="polite">
						{#if status === 'saved'}<Icon name="check" size={20} stroke={2.6} />{/if}
						{statusWords[status]}
					</p>
				</div>

				{#each lists as l (l.role + l.service)}
					{@const n = l.steps.filter((s) => s.done).length}
					<Card pad="flush" job={l.tone} label="{l.role} checklist, {l.service}">
						<div class="list-head">
							<div class="list-title">
								<h2 class="h2">
									<Badge tone={l.tone}>{l.role}</Badge>
									<span class="svc">{l.service}</span>
								</h2>
								<span class="count" class:all={n === l.steps.length && n > 0}>
									{n} of {l.steps.length} done
								</span>
							</div>
							{#if l.steps.length && lists.length > 1}
								<SegMeter
									value={n}
									max={l.steps.length}
									label="{l.role} steps done"
									tone={l.tone}
									hideLabel
								/>
							{/if}
							{#if l.minutes}<p class="callout">
									<Icon name="clock" size={20} />
									<span>Arrive {l.minutes} minutes before the service.</span>
								</p>{/if}
							{#if data.guides?.[l.role + l.service]}
								{@const g = data.guides[l.role + l.service]!}
								<a class="guide-link" href="/wiki/{g.slug}">
									<Icon name="book" size={20} />
									<span><span class="gl-word">Step by step guide</span>{g.title}</span>
									<Icon name="chevron" size={18} />
								</a>
							{/if}
							{#if l.intro?.length}
								<div class="extra"><BlockBody doc={docOf(l.intro)} interactive={false} /></div>
							{/if}
						</div>
						<ul class="steps">
							{#each l.steps as s, i (s.key)}
								<li>
									<form
										method="POST"
										action="?/tick"
										onsubmit={(e) => {
											e.preventDefault();
											change(c.card!.id, s.key, !s.done);
										}}
									>
										<input type="hidden" name="serviceId" value={c.card.id} />
										<input type="hidden" name="step" value={s.key} />
										<input type="hidden" name="ticked" value={s.done ? '0' : '1'} />
										<button class="step" type="submit" aria-pressed={s.done}>
											<span class="box" class:on={s.done} aria-hidden="true">
												{#if s.done}
													<span class="pop"><Icon name="check" size={24} stroke={3} /></span>
												{/if}
											</span>
											<span class="nlab tone-{l.tone}">
												<span class="visually-hidden">Step </span>{i + 1}
											</span>
											<span class="txt" class:struck={s.done}>{s.text}</span>
										</button>
									</form>
									{#if l.more?.[s.key]}
										<div class="step-more">
											<BlockBody doc={docOf(l.more[s.key])} interactive={false} />
										</div>
									{/if}
								</li>
							{/each}
						</ul>
						{#if l.after?.length}
							<div class="extra after"><BlockBody doc={docOf(l.after)} interactive={false} /></div>
						{/if}
						{#if l.link || l.doc}
							<div class="list-foot">
								{#if l.link && !l.doc}
									<Button variant="quiet" href={l.link} iconEnd="arrow-right">
										The full guide for {l.role}
									</Button>
								{/if}
								{#if l.doc}
									<p class="edited">
										Last changed by {l.doc.by}, {editedWhen(l.doc.at)}.
										{#if canEdit}<a href="/admin/checklists/{l.doc.slug}">
												Edit this checklist
											</a>{/if}
									</p>
								{/if}
							</div>
						{/if}
					</Card>
				{:else}
					<Card pad="lg" label="No checklist">
						<EmptyState title="No checklist for this job yet" icon="list">
							The coordinators haven't added steps for it yet. Ask them if you're not sure what to
							do.
						</EmptyState>
					</Card>
				{/each}

				{#if allDone}
					<div class="ready" role="status" transition:rise>
						<span class="big-tick" aria-hidden="true">
							<span class="ring"></span>
							<Icon name="check" size={34} stroke={2.8} />
						</span>
						<span>
							<span class="ready-h">You're ready for Sunday</span>
							<span class="quiet">
								Thanks, {data.rota}.{arrive ? ` See you at ${arrive}.` : ''}
							</span>
						</span>
					</div>
				{/if}
			</div>

			<div class="stack">
				{#if brush.length}
					<Card title="Brush up before Sunday" figure="free" figureTone="ok" pad="flush">
						<p class="quiet card-lede">Short, free videos and courses for your job.</p>
						<ul class="ui-list">
							{#each brush as b (b.role)}
								{#each b.links as link (link.href)}
									<ListRow
										title={link.title}
										meta="{link.minutes} min, {link.kind === 'video'
											? 'free video'
											: 'free Churchfront account'}"
										href={link.href}
									>
										{#snippet leading()}
											<span class="lead-ic" aria-hidden="true">
												<Icon name={link.kind === 'video' ? 'play' : 'book'} size={22} />
											</span>
										{/snippet}
									</ListRow>
								{/each}
							{/each}
						</ul>
					</Card>
				{/if}

				<Card pad="lg" label="Your progress">
					<div class="side-stack">
						<h2 class="h2">Start again</h2>
						<p class="quiet">
							Clear every tick if you want to go through it fresh. The coordinators keep these steps
							up to date, so a change they publish shows here straight away.
						</p>
						<Button variant="secondary" full onclick={clearAll} disabled={!done}>
							Clear all ticks
						</Button>
					</div>
				</Card>

				{#if c.others.length}
					<Card title="Other Sundays" figure={c.others.length} pad="flush">
						<ul class="ui-list">
							{#each c.others as o (o.id)}
								<ListRow
									title={longDate(o.date)}
									href="/my/checklist?id={encodeURIComponent(o.id)}"
								/>
							{/each}
						</ul>
					</Card>
				{/if}

				<Card title="Something's wrong?" tone="warn" pad="md">
					<p class="quiet">
						The guides have a fix for most things you can see or hear going wrong.
					</p>
					<div class="wrong-acts">
						<Button href="/wiki/troubleshooting" icon="wrench">Find the fix</Button>
					</div>
				</Card>

				<Button
					variant="quiet"
					href={data.formsInApp ? '/my/problem' : PROBLEM_FORM_URL}
					iconEnd="arrow-right"
				>
					Report a problem from Sunday
				</Button>
			</div>
		</div>
	{/if}
</div>

<style>
	/* A Notion-style callout: a tinted box with an icon for the one thing to remember. */
	.callout {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		margin: var(--s-2) 0 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-md);
		background: var(--sf2);
		color: var(--ink);
		font-weight: 600;
	}
	.callout :global(svg) {
		flex-shrink: 0;
		margin-top: 3px;
		color: var(--ink2);
	}
	.guide-link {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--btn-h);
		margin-top: var(--s-1);
		padding: var(--s-2) var(--s-4);
		border-radius: var(--r-md);
		box-shadow: inset 0 0 0 1px var(--ln2);
		color: var(--acc);
		font-weight: 700;
		text-decoration: none;
		line-height: 1.3;
	}
	.guide-link > span {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.gl-word {
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--ink2);
	}
	@media (hover: hover) {
		.guide-link:hover {
			background: var(--sf2);
		}
	}
	.guide-link:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	.wrong-acts {
		display: flex;
		margin-top: var(--s-3);
	}
	/* Nothing to say yet: no empty line between the meter and the first list. */
	.save.s-idle {
		display: none;
	}
	.progress-strip {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.save {
		min-height: 1.6em;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		color: var(--ink2);
		font-weight: 600;
	}
	.s-saved {
		color: var(--ok);
	}
	.s-queued {
		color: var(--warn);
	}
	.list-head {
		padding: var(--s-5) var(--s-5) var(--s-3);
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		border-bottom: 1px solid var(--ln);
	}
	.list-title {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		flex-wrap: wrap;
	}
	.h2 {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--s-3);
		font-size: var(--t-md);
		font-weight: 700;
	}
	.svc {
		color: var(--ink2);
		font-weight: 600;
	}
	.count {
		font-weight: 600;
		color: var(--ink2);
		font-variant-numeric: tabular-nums;
		transition: color var(--dur-2) var(--ease-out);
	}
	.count.all {
		color: var(--ok);
	}
	.quiet {
		color: var(--ink2);
	}
	.steps {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.steps li + li {
		border-top: 1px solid var(--ln);
	}
	.step {
		width: 100%;
		min-height: 68px;
		display: flex;
		align-items: center;
		gap: var(--s-4);
		padding: var(--s-3) var(--s-5);
		border: 0;
		background: none;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
		line-height: 1.4;
		text-align: left;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		transition: background-color var(--dur-1) var(--press);
	}
	.step:active {
		background: var(--sf2);
	}
	@media (hover: hover) {
		.step:hover {
			background: var(--sf2);
		}
	}
	.step:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.box {
		flex-shrink: 0;
		width: 36px;
		height: 36px;
		border-radius: var(--r-sm);
		display: flex;
		align-items: center;
		justify-content: center;
		box-shadow: inset 0 0 0 2.5px var(--ink3);
		background: var(--sf);
		color: var(--sf);
		transition:
			background-color var(--dur-2) var(--ease-out),
			box-shadow var(--dur-2) var(--ease-out),
			transform var(--dur-1) var(--press);
	}
	.step:active .box {
		transform: scale(0.9);
	}
	.box.on {
		background: var(--ok);
		box-shadow: none;
	}
	.pop {
		display: flex;
		animation: pop var(--dur-3) var(--ease-spring) both;
	}
	/* Numbered labels (booth piece E): the step's number on a small label in the job's colour,
	   like the name strip above a fader. It stays the same when the step is ticked, so the
	   number keeps its place. */
	.nlab {
		flex-shrink: 0;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 2.25rem;
		height: 2.25rem;
		padding: 0 var(--s-2);
		border-radius: 6px;
		background: var(--js);
		color: #fff;
		font-weight: 700;
		font-size: var(--t-base);
		font-variant-numeric: tabular-nums;
		transition: opacity var(--dur-2) var(--ease-out);
	}
	.tone-sound {
		--js: var(--soundsolid);
	}
	.tone-pp {
		--js: var(--ppsolid);
	}
	.tone-stream {
		--js: var(--streamsolid);
	}
	.tone-cam {
		--js: var(--camsolid);
	}
	@media (prefers-color-scheme: dark) {
		.nlab {
			color: var(--kink);
		}
	}
	.txt {
		transition: color var(--dur-2) var(--ease-out);
	}
	.struck {
		color: var(--ink2);
		text-decoration: line-through;
		text-decoration-thickness: 2px;
		text-decoration-color: var(--ink3);
	}
	.step-more {
		padding: 0 var(--s-5) var(--s-4) calc(var(--s-5) + 88px);
		font-size: var(--t-base);
	}
	.extra {
		margin-top: var(--s-4);
	}
	.extra.after {
		margin: 0;
		padding: var(--s-4) var(--s-5);
		border-top: 1px solid var(--ln);
	}
	.edited {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.edited a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		margin-left: var(--s-2);
		color: var(--acc);
		font-weight: 600;
	}
	@media (max-width: 639px) {
		.step-more {
			padding-left: var(--s-5);
		}
	}
	.list-foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-4);
		padding: var(--s-2) var(--s-3);
		border-top: 1px solid var(--ln);
	}
	.list-foot .edited {
		padding: 0 var(--s-2);
	}
	.ready {
		display: flex;
		align-items: center;
		gap: var(--s-4);
		padding: var(--s-5);
		border-radius: var(--r-lg);
		background: var(--okbg);
		box-shadow: inset 0 0 0 1px var(--ln);
	}
	.ready > span:last-child {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.ready-h {
		font-family: var(--serif);
		font-size: var(--t-lg);
		font-weight: 600;
	}
	.big-tick {
		position: relative;
		flex-shrink: 0;
		width: 64px;
		height: 64px;
		border-radius: var(--r-pill);
		background: var(--ok);
		color: var(--sf);
		display: flex;
		align-items: center;
		justify-content: center;
		animation: pop var(--dur-3) var(--ease-spring) both;
	}
	.ring {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		box-shadow: 0 0 0 3px var(--ok);
		animation: ring var(--dur-3) var(--ease-out) 120ms both;
	}
	.card-lede {
		padding: var(--s-4) var(--s-5) var(--s-2);
	}
	.side-stack {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.lead-ic {
		width: 44px;
		height: 44px;
		border-radius: var(--r-md);
		display: flex;
		align-items: center;
		justify-content: center;
		background: var(--skybg);
		color: var(--sky);
	}
	@keyframes pop {
		from {
			transform: scale(0.4);
			opacity: 0;
		}
		to {
			transform: scale(1);
			opacity: 1;
		}
	}
	@keyframes ring {
		from {
			transform: scale(1);
			opacity: 0.7;
		}
		to {
			transform: scale(1.6);
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.pop,
		.big-tick,
		.ring {
			animation: none;
		}
		.ring {
			display: none;
		}
		.step:active .box {
			transform: none;
		}
	}
</style>
