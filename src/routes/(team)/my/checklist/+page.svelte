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
	import EditThis from '#lib/components/content/EditThis.svelte';
	import {
		ActionBar,
		Button,
		Card,
		Chip,
		ChipRow,
		ConfirmSheet,
		EmptyState,
		ListRow,
		PageHeader,
		SegMeter,
		StatusChip
	} from '#lib/components/ui/index.js';
	import { editLinkFor } from '#lib/content-registry.js';
	import { brushUpFor } from '#lib/content/brush-up.js';
	import { linksOf } from '#lib/training-links-page.js';
	import { haptic, listFlip, prefersReducedMotion, rise, ripple } from '#lib/motion.js';
	import { playSound } from '#lib/sound.js';
	import StationReady from '#lib/components/console/StationReady.svelte';
	import { longDate, withAmPm } from '#lib/team.js';
	import { toast } from '#lib/toast.svelte.js';
	import {
		enqueue,
		loadQueue,
		refusedStatus,
		removeSent,
		saveQueue,
		tickedNow,
		type QueuedTick
	} from '#lib/tick-queue.js';
	import HelpLinks from '#lib/components/team/HelpLinks.svelte';
	import ChecklistPeek from '#lib/components/search/ChecklistPeek.svelte';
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
			if (refusedStatus(res.status)) {
				// Turned down for good (signed out, say): the boxes go back to what the hub has.
				queue = removeSent(queue, batch);
				saveQueue(store(), queue);
				status = queue.length ? 'queued' : 'idle';
				toast.show({
					message: "Those ticks didn't save, so they're back as they were. Try signing in again.",
					tone: 'error'
				});
				await invalidate('rota:data');
				return;
			}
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
		if (ticked) {
			playSound('tick');
			haptic('tap');
		}
		queue = enqueue(queue, { serviceId, step, ticked, at: new Date().toISOString() });
		saveQueue(store(), queue);
		void flush();
	}

	// Under 480px the docked bar's help button says just "Help", so the count and the state
	// keep their room beside it.
	let tiny = $state(false);

	onMount(() => {
		queue = loadQueue(store());
		void flush();
		const online = () => void flush();
		window.addEventListener('online', online);
		const mq = window.matchMedia('(max-width: 479.98px)');
		const sync = () => (tiny = mq.matches);
		sync();
		mq.addEventListener('change', sync);
		return () => {
			window.removeEventListener('online', online);
			mq.removeEventListener('change', sync);
		};
	});

	// A step whose tick is still waiting in the phone's queue (same service and step key).
	const unsynced = $derived(new Set(queue.map((q) => q.serviceId + '|' + q.step)));
	// Only once it is really waiting (offline, or a send that failed): a tick on its way to the
	// hub shows nothing, so a row never flickers on a good connection.
	const isUnsynced = (serviceId: string, key: string) =>
		status === 'queued' && unsynced.has(serviceId + '|' + key);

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
	// Finishing (DESIGN.md "Finishing a checklist"): when the last step is ticked, the ticks
	// ripple once down the list and the "All done" badge settles in beside the meter. A page that
	// opens already finished shows the badge still; clearing a tick takes it away.
	let justDone = $state(false);
	let stackEl = $state<HTMLElement>();
	let wasDone: boolean | null = null;
	$effect(() => {
		const now = allDone;
		if (wasDone === false && now) {
			justDone = true;
			playSound('ready');
			haptic('done');
			if (stackEl) ripple(stackEl.querySelectorAll('.steps .box.on'));
		}
		if (!now) justDone = false;
		wasDone = now;
	});
	const roles = $derived([...new Set(lists.map((l) => l.role))].join(' and '));
	const arrive = $derived(c.card?.jobs.find((j) => j.arrive)?.arrive ?? null);
	const brush = $derived(
		brushUpFor(c.card?.jobs.map((j) => j.role) ?? [], linksOf(page.data).brushUp)
	);
	const job = $derived(c.card?.jobs[0]);

	let confirmClear = $state(false);
	let clearFrom = $state<HTMLElement | null>(null);
	const ticked = $derived(lists.reduce((n, l) => n + l.steps.filter((s) => s.done).length, 0));

	function clearAll() {
		if (!c.card) return;
		const id = c.card.id;
		const keys = lists.flatMap((l) => l.steps.filter((s) => s.done).map((s) => s.key));
		for (const k of keys) change(id, k, false);
		confirmClear = false;
		toast.show({
			message: 'Ticks cleared',
			undo: () => {
				for (const k of keys) change(id, k, true);
			}
		});
	}

	function jump(id: string) {
		document
			.getElementById(id)
			?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
	}
	const anchor = (i: number) => 'list-' + i;

	const canEdit = $derived(can(page.data.myRoles, 'checklists.edit'));
	const linksEdit = $derived(editLinkFor('links', page.data.myRoles));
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
		saving: 'Saving',
		saved: 'Saved',
		queued: "Saved on this phone. Syncs when you're back online."
	};
</script>

<svelte:head><title>My checklist · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title={c.card ? `${roles || 'Your'} checklist` : 'My checklist'}
		lede={c.card
			? c.servedToday
				? "Today's services are over, so this is your next Sunday."
				: undefined
			: "Your job's steps for Sunday show here when you're on the rota."}
		back={{ href: '/my/this-sunday', label: 'This Sunday' }}
		status={c.card
			? [
					longDate(c.card.date),
					job
						? `${c.card.special && c.card.note ? c.card.note : job.service}${job.time ? ` ${withAmPm(job.time)}` : ''}, ${job.room}`
						: ''
				]
					.filter(Boolean)
					.join(', ')
			: undefined}
	/>

	{#if data.peek}<ChecklistPeek list={data.peek} />{/if}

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
		<div class="col-rail">
			<div class="stack" bind:this={stackEl}>
				{#if lists.length > 1}
					<ChipRow label="Jump to a list">
						{#each lists as l, i (l.role + l.service)}
							<Chip
								label="{l.role}, {l.service}, {l.steps.filter((s) => s.done).length} of {l.steps
									.length}"
								onclick={() => jump(anchor(i))}
							/>
						{/each}
					</ChipRow>
				{/if}
				<div class="pin">
					<SegMeter
						value={done}
						max={total}
						label="Steps done"
						tone={lists.length === 1 ? lists[0].tone : undefined}
					/>
					<!-- One line of fixed height: the badge coming or going never moves the page. -->
					<p class="save" aria-live="polite">
						{#if status === 'saved'}<Icon name="check" size={20} stroke={2.6} />{/if}
						{statusWords[status]}
						{#if allDone}<StationReady settle={justDone} />{/if}
					</p>
				</div>

				{#each lists as l, li (l.role + l.service)}
					<div id={anchor(li)} class="jump">
						<Card
							pad="flush"
							job={l.tone}
							title="{l.role}, {l.service}"
							figure="{l.steps.filter((s) => s.done).length} of {l.steps.length}"
							label="{l.role} checklist, {l.service}"
						>
							{#if l.minutes || data.guides?.[l.role + l.service] || l.intro?.length}
								<div class="intro">
									{#if l.minutes}<p class="meta">
											Arrive {l.minutes} minutes before the service.
										</p>{/if}
									{#if data.guides?.[l.role + l.service]}
										{@const g = data.guides[l.role + l.service]!}
										<p class="meta">
											Step by step guide: <a href="/wiki/{g.slug}">{g.title}</a>
										</p>
									{/if}
									{#if l.intro?.length}
										<BlockBody doc={docOf(l.intro)} interactive={false} />
									{/if}
								</div>
							{/if}
							<ul class="steps">
								{#each l.steps as s, i (s.key)}
									<li animate:listFlip>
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
												<span class="txt" class:struck={s.done}>
													<span class="visually-hidden">Step {i + 1}: </span>{s.text}
												</span>
												{#if isUnsynced(c.card.id, s.key)}
													<span class="unsynced"><StatusChip state="state-not-synced" /></span>
												{/if}
											</button>
										</form>
										{#if l.more?.[s.key]}
											<div class="more">
												<BlockBody doc={docOf(l.more[s.key])} interactive={false} />
											</div>
										{/if}
									</li>
								{/each}
							</ul>
							{#if l.after?.length}
								<div class="intro after">
									<BlockBody doc={docOf(l.after)} interactive={false} />
								</div>
							{/if}
							{#if l.link || l.doc}
								<div class="intro after">
									{#if l.link && !l.doc}
										<Button variant="quiet" href={l.link} iconEnd="arrow-right">
											The full guide for {l.role}
										</Button>
									{/if}
									{#if l.doc}
										<p class="meta">
											Last changed by {l.doc.by}, {editedWhen(l.doc.at)}.
										</p>
										{#if canEdit}<EditThis href="/admin/checklists/{l.doc.slug}" />{/if}
									{/if}
								</div>
							{/if}
						</Card>
					</div>
				{:else}
					<Card pad="lg" label="No checklist">
						<EmptyState title="No checklist for this job yet" icon="list">
							The leaders haven't added steps for it yet. Ask them if you're not sure what to do.
						</EmptyState>
					</Card>
				{/each}

				{#if allDone}
					<div transition:rise={{ duration: 140 }}>
						<Card tone="sky" label="Ready">
							<p class="ready" role="status">
								<Icon name="check" size={28} stroke={2.8} />
								<span>
									<strong>You're ready for Sunday.</strong>
									Thanks, {data.rota}.{arrive ? ` See you at ${arrive}.` : ''}
								</span>
							</p>
						</Card>
					</div>
				{/if}
			</div>
			<div class="rail">
				<HelpLinks links={data.help} />
				{#if brush.length}
					<Card title="Brush up before Sunday" figure="free" pad="flush">
						<ul class="ui-list">
							{#each brush as b (b.role)}
								{#each b.links as link (link.href)}
									<ListRow
										title={link.title}
										meta="{link.minutes} min, {link.kind === 'video'
											? 'free video'
											: 'free Churchfront account'}"
										href={link.href}
									/>
								{/each}
							{/each}
						</ul>
						{#if linksEdit}<p>
								<EditThis href={linksEdit} label="Edit these links" />
							</p>{/if}
					</Card>
				{/if}

				<Card title="Need something?" pad="flush">
					<ul class="ui-list">
						<ListRow
							title="Something's wrong?"
							meta="Quick cards, the guides and the problem form"
							href="/my/help"
						/>
						{#each c.others as o (o.id)}
							<ListRow
								title="Checklist for {longDate(o.date)}"
								href="/my/checklist?id={encodeURIComponent(o.id)}"
							/>
						{/each}
					</ul>
				</Card>

				<div>
					<Button
						variant="quiet"
						onclick={(e) => {
							clearFrom = e.currentTarget as HTMLElement;
							confirmClear = true;
						}}
						disabled={!done}
					>
						Start again: clear all ticks
					</Button>
				</div>
			</div>
		</div>
	{/if}
</div>

{#if c.card}
	<ActionBar
		desktop="hide"
		tone="secondary"
		beside
		label="Checklist status"
		primary={{
			label: tiny ? 'Help' : "Something's wrong?",
			href: '/my/help',
			icon: 'alert'
		}}
	>
		{#snippet lead()}
			<span class="barlead">
				<span class="barline">
					<span class="frac">{done} of {total}</span>
					{#if allDone}
						<StationReady settle={justDone} />
					{:else if status === 'saving'}
						<StatusChip state="state-saving" />
					{:else if status === 'queued'}
						<StatusChip state="state-on-phone" detail="Syncs when you're back online" />
					{:else if status === 'saved'}
						<StatusChip state="state-saved" />
					{/if}
				</span>
				<SegMeter
					value={done}
					max={total}
					label="Steps done"
					hideLabel
					thin
					tone={lists.length === 1 ? lists[0].tone : undefined}
				/>
			</span>
		{/snippet}
	</ActionBar>

	<ConfirmSheet
		bind:open={confirmClear}
		from={clearFrom}
		title="Clear all {ticked} {ticked === 1 ? 'tick' : 'ticks'}?"
		body="You can tick them again any time."
		confirmLabel="Clear the ticks"
		cancelLabel="Keep them"
		onconfirm={clearAll}
	/>
{/if}

<style>
	.jump {
		scroll-margin-top: var(--s-4);
	}
	.unsynced {
		flex-shrink: 0;
		margin-left: auto;
	}
	.barlead {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.barline {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		min-width: 0;
	}
	.frac {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink);
		line-height: var(--lh-snug);
	}
	.pin {
		position: sticky;
		top: var(--rail-top, 0px);
		z-index: 2;
		display: grid;
		gap: var(--s-1);
		padding: var(--s-3) 0;
		background: var(--bg);
	}
	/* Under 1024px the docked bar carries the meter and the state, so the sticky strip goes. */
	@media (max-width: 1023.98px) {
		.pin {
			display: none;
		}
	}
	.save {
		margin: 0;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 2rem;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.meta {
		margin: 0;
		color: var(--ink2);
	}
	.intro {
		display: grid;
		gap: var(--s-2);
		padding: var(--s-4) var(--s-5);
		border-bottom: 1px solid var(--ln);
	}
	.intro.after {
		border-top: 1px solid var(--ln);
		border-bottom: 0;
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
		min-height: 72px;
		display: flex;
		align-items: center;
		gap: var(--s-4);
		padding: var(--s-3) var(--s-5);
		border: 0;
		background: none;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-md);
		line-height: var(--lh-body);
		text-align: left;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		transition: background-color var(--dur-1) var(--press);
	}
	.step:active,
	.step:hover {
		background: var(--sf2);
	}
	.step:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.box {
		flex-shrink: 0;
		width: 40px;
		height: 40px;
		border-radius: var(--r-sm);
		display: flex;
		align-items: center;
		justify-content: center;
		box-shadow: inset 0 0 0 2.5px var(--ink3); /* raw-ok: 2.5px ring drawn to match the tick mark */
		background: var(--sf);
		color: var(--sf);
		transition:
			background-color var(--dur-1) var(--ease-out),
			box-shadow var(--dur-1) var(--ease-out),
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
		animation: pop var(--dur-1) var(--ease-spring) both;
	}
	.txt {
		transition: color var(--dur-1) var(--ease-out);
	}
	.struck {
		color: var(--ink2);
		text-decoration: line-through;
		text-decoration-thickness: 2px;
		text-decoration-color: var(--ink3);
	}
	.more {
		padding: 0 var(--s-5) var(--s-4) calc(var(--s-5) + 56px); /* raw-ok: lines up under the 56px tick column */
	}
	.ready {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		margin: 0;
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
	@media (prefers-reduced-motion: reduce) {
		.pop {
			animation: none;
		}
		.step:active .box {
			transform: none;
		}
	}
</style>
