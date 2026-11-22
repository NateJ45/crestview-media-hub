<script lang="ts">
	// One open slot on the overview: who gave it up, how asking for cover is going, and the
	// people who could fill it as "Ask" buttons. An ask lands on that person's My Sundays
	// (nobody is emailed); one open ask per slot. "Put Jordan in" is for a name the volunteer
	// said has already agreed.
	import { enhance } from '$app/forms';
	import { invalidate } from '$app/navigation';
	import { Button } from '#lib/components/ui/index.js';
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
				<strong>{suggested}</strong> said yes{/if}. {fmtAgo(s.decline.at, now)}
		</p>
	{/if}
	{#if open}
		<p class="line">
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
					<Button type="submit" variant="secondary" disabled={busy}>
						Take back the ask<span class="visually-hidden"> to {open.asked}</span>
					</Button>
				</form>
			{:else}
				{#if suggested}
					<form method="POST" action="?/fillNow" use:enhance={go}>
						<input type="hidden" name="id" value={s.id} />
						<input type="hidden" name="slot" value={s.slot} />
						<input type="hidden" name="person" value={suggested} />
						<Button type="submit" icon="check" disabled={busy}>Put {suggested} in</Button>
					</form>
				{/if}
				{#each s.candidates as c (c.name)}
					<form method="POST" action="?/ask" use:enhance={go}>
						<input type="hidden" name="id" value={s.id} />
						<input type="hidden" name="slot" value={s.slot} />
						<input type="hidden" name="person" value={c.name} />
						<Button type="submit" variant="secondary" disabled={busy}>
							Ask {c.name}{#if c.standby}, standby{:else if c.backup}, backup{/if}{#if c.beside},
								with someone beside{/if}{#if s.declined.includes(c.name)}, said no{/if}
						</Button>
					</form>
				{/each}
			{/if}
		</div>
	{:else if !open}
		<p class="line">{s.candidates.map((c) => c.name).join(', ')}</p>
	{/if}
	{#if said}
		<p class="line" class:bad={!said.ok} role={said.ok ? 'status' : 'alert'}>{said.text}</p>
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
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.line strong {
		color: var(--ink);
	}
	.line.bad {
		color: var(--warn);
	}
	.btns,
	.btns form {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
</style>
