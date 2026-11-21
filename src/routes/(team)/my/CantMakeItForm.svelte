<script lang="ts">
	// The "Can't make it?" form, used in the sheet / dialog on My Sundays and on its own page.
	// It posts to /my/cant-make-it (works without scripts); with scripts it stays in place.
	import { enhance } from '$app/forms';
	import { invalidate } from '$app/navigation';
	import { longDate } from '#lib/team.js';
	import type { SundayCard } from '#lib/server/team-sundays.js';

	let {
		card,
		coordinators,
		result = null,
		headingId,
		headingLevel = 2,
		onclose
	}: {
		card: SundayCard;
		coordinators: string;
		/** The action's answer when the page was posted without scripts. */
		result?: { sent?: boolean; message?: string; current?: string | null; note?: string } | null;
		headingId: string;
		/** 1 on its own page (the page's main heading), 2 inside the sheet on My Sundays. */
		headingLevel?: 1 | 2;
		/** Close the sheet; on the page this is a link back instead. */
		onclose?: () => void;
	} = $props();

	let note = $state('');
	let busy = $state(false);
	let sent = $state(false);
	let problem = $state('');
	let current = $state<string | null>(null);

	$effect(() => {
		if (result?.sent) sent = true;
		if (result?.message) problem = result.message;
		if (result?.current) current = result.current;
		if (result?.note) note = result.note;
	});

	const job = $derived(card.jobs[0]);
	const serviceLine = $derived(
		card.special && card.note
			? card.note
			: job
				? `${job.service}${job.time ? `, ${job.time}` : ''}`
				: ''
	);
</script>

{#if sent}
	<div class="done" role="status">
		<span class="tick" aria-hidden="true">
			<svg
				width="48"
				height="48"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2.4"
				stroke-linecap="round"
				stroke-linejoin="round"
			>
				<path d="M5.5 12.5l4 4L18.5 7.5" />
			</svg>
		</span>
		<svelte:element this={`h${headingLevel}`} id={headingId} class="h">
			Thanks for telling us
		</svelte:element>
		<p class="p">
			{coordinators || 'The coordinators'}
			{coordinators.includes(' and ') ? 'have' : 'has'} it, with a list of who could cover. Your job that
			day now shows as needed, and the rota will show who takes it.
		</p>
		{#if onclose}
			<button type="button" class="tap btn-sec wide" onclick={onclose}>Back to My Sundays</button>
		{:else}
			<a class="tap btn-sec wide" href="/my">Back to My Sundays</a>
		{/if}
	</div>
{:else}
	<form
		method="POST"
		action="/my/cant-make-it"
		class="form"
		use:enhance={() => {
			busy = true;
			problem = '';
			current = null;
			return async ({ result: r }) => {
				busy = false;
				if (r.type === 'success') {
					sent = true;
					await invalidate('rota:data');
				} else if (r.type === 'failure') {
					problem = String(r.data?.message ?? 'Something went wrong. Nothing was changed.');
					current = (r.data?.current as string | null) ?? null;
				} else {
					problem = 'Something went wrong. Nothing was changed.';
				}
			};
		}}
	>
		<div class="top">
			<div class="intro">
				<svelte:element this={`h${headingLevel}`} id={headingId} class="h">
					Can't make it?
				</svelte:element>
				<p class="p">That's fine. We'll find someone to cover.</p>
			</div>
			{#if onclose}
				<button type="button" class="tap x" aria-label="Close" onclick={onclose}>
					<svg
						width="20"
						height="20"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2.2"
						stroke-linecap="round"
						aria-hidden="true"
					>
						<path d="M6 6l12 12M18 6L6 18" />
					</svg>
				</button>
			{/if}
		</div>

		<div class="box">
			<dl class="t-rows">
				<div>
					<dt>Date</dt>
					<dd>{longDate(card.date)}</dd>
				</div>
				<div>
					<dt>Service</dt>
					<dd>{serviceLine}</dd>
				</div>
				<div>
					<dt>Your job</dt>
					<dd class="job">{card.jobs.map((j) => j.role).join(' and ') || 'None'}</dd>
				</div>
			</dl>
		</div>

		{#if problem}
			<div class="note-bad" role="alert">
				<p>{problem}</p>
				{#if current}<p class="now">{current}</p>{/if}
			</div>
		{/if}

		<input type="hidden" name="id" value={card.id} />
		<div class="field">
			<label for="cmi-note-{card.id}" class="lab">
				Anything we should know? <span class="opt">Optional</span>
			</label>
			<textarea
				id="cmi-note-{card.id}"
				name="note"
				rows="3"
				maxlength="500"
				bind:value={note}
				placeholder="For example: I could do the 9:00 instead"></textarea>
		</div>

		<button class="tap btn-main send" type="submit" disabled={busy || !card.jobs.length}>
			{busy ? 'Sending...' : 'Tell the coordinators'}
		</button>
		{#if onclose}
			<button type="button" class="after" onclick={onclose}>I can make it after all</button>
		{:else}
			<a class="after" href="/my">I can make it after all</a>
		{/if}
	</form>
{/if}

<style>
	.form,
	.done {
		display: flex;
		flex-direction: column;
		gap: 18px;
	}
	.top {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
	}
	.intro {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.h {
		font-family: var(--serif);
		font-size: 26px;
		line-height: 1.25;
	}
	.p {
		font-size: 18px;
		line-height: 1.45;
		color: var(--ink2);
	}
	.x {
		flex-shrink: 0;
		width: 48px;
		height: 48px;
		border: 0;
		border-radius: 999px;
		background: var(--sf2);
		color: var(--ink2);
		display: flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
	}
	.box {
		border-radius: 16px;
		background: var(--sf2);
		padding: 4px 16px;
	}
	.job {
		color: var(--acc);
		font-weight: 700;
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.lab {
		font-size: 17px;
		font-weight: 600;
	}
	.opt {
		font-weight: 400;
		color: var(--ink3);
	}
	textarea {
		width: 100%;
		border-radius: 12px;
		border: 0;
		padding: 14px;
		font: inherit;
		font-size: 18px;
		line-height: 1.4;
		color: var(--ink);
		background: var(--bg);
		resize: vertical;
		box-shadow: inset 0 0 0 2px var(--ln2);
	}
	textarea::placeholder {
		color: var(--ink3);
	}
	textarea:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.send {
		min-height: 58px;
		border-radius: 14px;
		font-size: 19px;
	}
	.after {
		align-self: center;
		display: flex;
		align-items: center;
		min-height: 48px;
		padding: 0 12px;
		border: 0;
		background: none;
		color: var(--acc);
		font: inherit;
		font-size: 17px;
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}
	.now {
		margin-top: 6px;
		font-weight: 400;
	}
	.done {
		align-items: center;
		text-align: center;
		padding: 12px 8px 8px;
	}
	.tick {
		width: 96px;
		height: 96px;
		border-radius: 999px;
		background: var(--okbg);
		color: var(--ok);
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.wide {
		width: 100%;
	}
</style>
