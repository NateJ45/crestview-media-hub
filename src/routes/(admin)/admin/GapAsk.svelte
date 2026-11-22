<script lang="ts">
	// One open slot on the overview: who gave it up, how asking for cover is going, and the
	// people who could fill it as "Ask" buttons. An ask lands on that person's My Sundays
	// (nobody is emailed); one open ask per slot. "Put Jordan in" is for a name the volunteer
	// said has already agreed.
	import { enhance } from '$app/forms';
	import { invalidate } from '$app/navigation';
	import type { GapSlot } from '#lib/server/admin-data.js';
	import { fmtAgo } from './format.js';

	let { s, canEdit, now }: { s: GapSlot; canEdit: boolean; now: number } = $props();

	const key = $derived(`${s.id}:${s.slot}`);
	let busy = $state(false);
	let said = $state<{ ok: boolean; text: string } | null>(null);

	const open = $derived(
		s.request && (s.request.status === 'open' || s.request.status === 'answering')
			? s.request
			: null
	);
	const closed = $derived(s.request && !open ? s.request : null);
	const suggested = $derived(s.decline?.suggested ?? '');

	function go() {
		busy = true;
		said = null;
		return async ({ result }: { result: { type: string; data?: Record<string, unknown> } }) => {
			busy = false;
			if (result.type === 'success' || result.type === 'failure') {
				said = {
					ok: result.type === 'success',
					text: String(result.data?.message ?? 'Saved.')
				};
				await invalidate('rota:data');
			} else {
				said = { ok: false, text: 'Something went wrong. Please try again.' };
			}
		};
	}
	const hoursLeft = (iso: string) => Math.max(0, Math.round((Date.parse(iso) - now) / 3_600_000));
</script>

<div class="ask-box">
	{#if s.decline}
		<p class="line">
			<strong>{s.decline.person}</strong> can't make it{#if suggested}; says
				<strong>{suggested}</strong> said yes{/if}.
			<span class="ago">{fmtAgo(s.decline.at, now)}</span>
		</p>
	{/if}
	{#if open}
		<p class="line wait">
			Asked <strong>{open.asked}</strong>
			{fmtAgo(open.askedAt, now)}{open.askedBy ? ` (${open.askedBy})` : ''}. Waiting for an answer,
			{hoursLeft(open.expiresAt)} hours left.
		</p>
	{:else if closed}
		<p class="line">
			{closed.outcome || `${closed.asked}: ${closed.status}`}. Ask someone else.
		</p>
	{/if}

	{#if canEdit}
		<div class="btns">
			{#if open}
				<form method="POST" action="?/withdraw" use:enhance={go}>
					<input type="hidden" name="request" value={open.id} />
					<input type="hidden" name="key" value={key} />
					<button class="adm-btn" disabled={busy}>
						Take back the ask<span class="visually-hidden"> to {open.asked}</span>
					</button>
				</form>
			{:else}
				{#if suggested}
					<form method="POST" action="?/fillNow" use:enhance={go}>
						<input type="hidden" name="id" value={s.id} />
						<input type="hidden" name="slot" value={s.slot} />
						<input type="hidden" name="person" value={suggested} />
						<button class="adm-btn main" disabled={busy}>Put {suggested} in</button>
					</form>
				{/if}
				{#each s.candidates as c (c.name)}
					<form method="POST" action="?/ask" use:enhance={go}>
						<input type="hidden" name="id" value={s.id} />
						<input type="hidden" name="slot" value={s.slot} />
						<input type="hidden" name="person" value={c.name} />
						<button class="cand" class:first={c.standby} disabled={busy}>
							Ask {c.name}{#if c.standby}<span class="tag">standby</span>{:else if c.backup}<span
									class="tag"
								>
									backup
								</span>{/if}{#if c.beside}<span class="tag">
									with someone beside
								</span>{/if}{#if s.declined.includes(c.name)}<span class="tag">said no</span>{/if}
						</button>
					</form>
				{/each}
			{/if}
		</div>
	{:else if !open}
		<span class="who">
			{#each s.candidates as c (c.name)}
				<span class="cand static">{c.name}</span>
			{/each}
		</span>
	{/if}
	{#if said}
		<p class="said" class:bad={!said.ok} role={said.ok ? 'status' : 'alert'}>{said.text}</p>
	{/if}
</div>

<style>
	.ask-box {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		flex: 1 1 100%;
		min-width: 0;
	}
	.line {
		font-size: var(--t-sm);
		line-height: 1.5;
		color: var(--ink2);
	}
	.line strong {
		color: var(--ink);
	}
	.wait {
		color: var(--ink);
	}
	.ago {
		color: var(--ink3);
	}
	.btns,
	.who {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.cand {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf2);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--ink);
		cursor: pointer;
		transition:
			background var(--dur-1) var(--ease),
			transform var(--dur-1) var(--ease);
	}
	.cand.static {
		cursor: default;
		border-color: transparent;
	}
	.cand:not(.static):hover {
		background: var(--skybg);
	}
	.cand:not(.static):active {
		transform: scale(0.98);
	}
	.cand.first {
		background: var(--skybg);
	}
	.cand:disabled {
		opacity: 0.6;
		cursor: wait;
	}
	.tag {
		color: var(--ink3);
		font-weight: 500;
	}
	.said {
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--ok);
	}
	.said.bad {
		color: var(--warn);
	}
	@media (prefers-reduced-motion: reduce) {
		.cand {
			transition: none;
		}
	}
</style>
