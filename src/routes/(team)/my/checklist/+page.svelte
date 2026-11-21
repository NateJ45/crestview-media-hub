<script lang="ts">
	// My checklist (canvas artboard "My checklist"): each of my jobs' steps from the Sheet's
	// Checklists tab, ticks saved in D1. Works offline: the service worker keeps this page,
	// ticks wait in a queue on the phone and are sent when it is back online.
	import { onMount } from 'svelte';
	import { invalidate } from '$app/navigation';
	import { PROBLEM_FORM_URL, longDate, shortDate, withAmPm } from '#lib/team.js';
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
	const roles = $derived(lists.map((l) => l.role).join(' and '));
	const arrive = $derived(c.card?.jobs.find((j) => j.arrive)?.arrive ?? null);

	function clearAll() {
		if (!c.card) return;
		for (const l of lists) for (const s of l.steps) if (s.done) change(c.card.id, s.key, false);
	}

	const statusWords = {
		idle: '',
		saving: 'Saving...',
		saved: 'Saved',
		queued: "Saved on this phone. It will sync when you're back online."
	};
</script>

<svelte:head><title>My checklist · Crestview Media Team</title></svelte:head>

<section class="t-band">
	<div class="t-band-in">
		<h1>{c.card ? `${roles || 'Your'} checklist` : 'My checklist'}</h1>
		{#if c.card}
			<p>
				{longDate(c.card.date)}{c.card.jobs[0]
					? `, ${c.card.special && c.card.note ? c.card.note : c.card.jobs[0].service}${c.card.jobs[0].time ? ` ${withAmPm(c.card.jobs[0].time)}` : ''}, ${c.card.jobs[0].room}`
					: ''}
			</p>
		{:else}
			<p>Your job's steps for Sunday show here when you're on the rota.</p>
		{/if}
	</div>
</section>

<div class="page-wrap">
	{#if !c.card}
		<section class="t-card">
			<p class="t-empty">
				You're not on a job in the coming weeks, so there is no checklist to tick yet.
				<a href="/my">Back to My Sundays</a>
			</p>
		</section>
	{:else}
		<div class="t-grid">
			<div class="t-col">
				{#each lists as l (l.role + l.service)}
					<section class="t-card" aria-labelledby="h-{l.service}-{l.role}">
						<div class="list-top">
							<div class="list-row">
								<h2 id="h-{l.service}-{l.role}">
									<span class="chip tone-{l.tone}">{l.role}</span>
									<span class="svc">{l.service}</span>
								</h2>
								<span class="t-quiet strong">
									{l.steps.filter((s) => s.done).length} of {l.steps.length} done
								</span>
							</div>
							{#if l.minutes}<p class="t-quiet">
									Arrive {l.minutes} minutes before the service.
								</p>{/if}
						</div>
						<ul class="steps">
							{#each l.steps as s (s.key)}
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
													<svg
														width="22"
														height="22"
														viewBox="0 0 24 24"
														fill="none"
														stroke="currentColor"
														stroke-width="2.8"
														stroke-linecap="round"
														stroke-linejoin="round"
													>
														<path d="M6 12.5l4 4L18 8.5" />
													</svg>
												{/if}
											</span>
											<span class="txt" class:struck={s.done}>{s.text}</span>
										</button>
									</form>
								</li>
							{/each}
						</ul>
						{#if l.link}
							<p class="more">
								<a href={l.link} target="_blank" rel="noopener">The full guide for {l.role}</a>
							</p>
						{/if}
					</section>
				{/each}
				{#if allDone}
					<section class="t-card ready" role="status">
						<span class="burst" aria-hidden="true">
							{#each Array(12) as _, i (i)}
								<span class="bit" style="--a: {i * 30}deg; animation-delay: {i * 14}ms"></span>
							{/each}
						</span>
						<span class="big-tick" aria-hidden="true">
							<svg
								width="30"
								height="30"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2.6"
								stroke-linecap="round"
								stroke-linejoin="round"
							>
								<path d="M5.5 12.5l4 4L18.5 7.5" />
							</svg>
						</span>
						<span class="t-grow">
							<span class="t-title">You're ready for Sunday</span>
							<span class="t-quiet">
								Thanks, {data.rota}.{arrive ? ` See you at ${arrive}.` : ''}
							</span>
						</span>
					</section>
				{/if}

				{#if !lists.length}
					<section class="t-card">
						<p class="t-empty">There is no checklist for this job in the Sheet yet.</p>
					</section>
				{/if}

				<p class="t-foot save" aria-live="polite">{statusWords[status]}</p>
			</div>

			<div class="t-col">
				<section class="t-card" aria-labelledby="sum-h">
					<div class="t-head">
						<h2 id="sum-h">Progress</h2>
						<span class="t-pill">{done} of {total}</span>
					</div>
					<div class="t-body">
						<div
							class="bar"
							role="progressbar"
							aria-label="Steps done"
							aria-valuemin="0"
							aria-valuemax={total}
							aria-valuenow={done}
						>
							<div class="fill" style="transform: scaleX({total ? done / total : 0})"></div>
						</div>
						<button type="button" class="tap btn-sec" onclick={clearAll} disabled={!done}>
							Clear all ticks
						</button>
						<p class="t-quiet">
							The steps come from the Checklists tab of the rota Sheet, so a change there shows here
							and in the Friday email.
						</p>
					</div>
				</section>
				{#if c.others.length}
					<section class="t-card" aria-labelledby="oth-h">
						<div class="t-head"><h2 id="oth-h">Other Sundays</h2></div>
						<ul class="t-list">
							{#each c.others as o (o.id)}
								<li>
									<a class="other" href="/my/checklist?id={encodeURIComponent(o.id)}">
										{shortDate(o.date)}<span class="visually-hidden">, {longDate(o.date)}</span>
									</a>
								</li>
							{/each}
						</ul>
					</section>
				{/if}
				<p class="t-foot">
					<a href={PROBLEM_FORM_URL} target="_blank" rel="noopener">Report a problem from Sunday</a>
				</p>
			</div>
		</div>
	{/if}
</div>

<style>
	.list-top {
		padding: 16px 18px 8px;
		display: flex;
		flex-direction: column;
		gap: 6px;
		border-bottom: 1px solid var(--ln);
	}
	.list-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
	}
	.list-row h2 {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: 19px;
	}
	.svc {
		font-weight: 600;
		color: var(--ink2);
	}
	.strong {
		font-weight: 600;
	}
	.steps {
		list-style: none;
		margin: 0;
		padding: 0 10px;
	}
	.steps li + li {
		border-top: 1px solid var(--ln);
	}
	.step {
		display: flex;
		align-items: flex-start;
		gap: 14px;
		width: 100%;
		min-height: 60px;
		padding: 14px 8px;
		border: 0;
		background: none;
		color: var(--ink);
		font: inherit;
		font-size: 18px;
		line-height: 1.4;
		text-align: left;
		cursor: pointer;
		border-radius: 12px;
	}
	.step:hover {
		background: var(--sf2);
	}
	.box {
		width: 32px;
		height: 32px;
		flex-shrink: 0;
		border-radius: 10px;
		box-shadow: inset 0 0 0 2px var(--ln2);
		display: flex;
		align-items: center;
		justify-content: center;
		color: #ffffff;
		transition:
			background-color 200ms,
			box-shadow 200ms,
			transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
	}
	.box.on {
		background: var(--ok);
		box-shadow: none;
		color: var(--sf);
	}
	.step:active .box {
		transform: scale(0.88);
	}
	.txt {
		padding-top: 3px;
	}
	.struck {
		color: var(--ink3);
		text-decoration: line-through;
		text-decoration-thickness: 1.5px;
	}
	.more {
		padding: 12px 18px 16px;
		border-top: 1px solid var(--ln);
	}
	.bar {
		height: 8px;
		border-radius: 999px;
		background: var(--sf2);
		overflow: hidden;
	}
	.fill {
		height: 8px;
		background: var(--ok);
		transform-origin: left;
		transition: transform 600ms var(--ease-out);
	}
	.btn-sec:disabled {
		opacity: 0.55;
		cursor: default;
	}
	.ready {
		position: relative;
		display: flex;
		align-items: center;
		gap: 16px;
		padding: 18px;
		overflow: visible;
		background: var(--okbg);
		box-shadow: none;
	}
	.big-tick {
		width: 52px;
		height: 52px;
		flex-shrink: 0;
		border-radius: 999px;
		background: var(--ok);
		color: var(--sf);
		display: flex;
		align-items: center;
		justify-content: center;
		animation: pop 560ms cubic-bezier(0.22, 1, 0.36, 1) both;
	}
	.burst {
		position: absolute;
		left: 44px;
		top: 44px;
		pointer-events: none;
	}
	.bit {
		position: absolute;
		width: 7px;
		height: 7px;
		border-radius: 2px;
		background: var(--ok);
		opacity: 0;
		animation: burst 900ms var(--ease-out) both;
	}
	.bit:nth-child(3n) {
		background: var(--acc);
	}
	.bit:nth-child(3n + 1) {
		background: var(--warn);
	}
	@keyframes burst {
		0% {
			opacity: 1;
			transform: rotate(var(--a)) translateX(0);
		}
		100% {
			opacity: 0;
			transform: rotate(var(--a)) translateX(64px);
		}
	}
	@keyframes pop {
		0% {
			transform: scale(0.5);
			opacity: 0;
		}
		60% {
			transform: scale(1.05);
			opacity: 1;
		}
		100% {
			transform: scale(1);
		}
	}
	.save {
		min-height: 24px;
	}
	.other {
		display: flex;
		align-items: center;
		min-height: 44px;
		font-size: 18px;
		font-weight: 600;
	}
</style>
