<script lang="ts">
	// One open slot on the overview, as one row: the job and service, then the person and the
	// reason as row text ("Taylor: standby, with someone beside") and ONE small action on the
	// right: "Ask Taylor" for the best candidate (or "Put Jordan in" for a name the volunteer
	// said has already agreed, or "Take back the ask" while one is open). The other people sit
	// in a Menu, "Other people". An ask lands on that person's My Sundays (nobody is emailed);
	// one open ask per slot. Answers come back as a toast. With the hub setting on, the Menu also
	// has "Ask in turn" (the hub asks them one at a time); while it runs the row says who is
	// being asked and the action is "Stop asking".
	import { tick } from 'svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Badge, Button, Hidden, Menu } from '#lib/components/ui/index.js';
	import { SLOT_INFO, serviceWords } from '#lib/admin-info.js';
	import type { GapSlot } from '#lib/server/admin-data.js';
	import { fmtAgo } from './format.js';
	import { currentStep, leftWords } from '#lib/cover-cascade.js';

	type Tone = 'sound' | 'pp' | 'stream' | 'cam';

	let {
		s,
		canEdit,
		now,
		lead = false,
		inTurn = false
	}: { s: GapSlot; canEdit: boolean; now: number; lead?: boolean; inTurn?: boolean } = $props();

	const key = $derived(`${s.id}:${s.slot}`);
	const info = $derived(SLOT_INFO[s.slot]);
	let busy = $state(false);
	let askForm = $state<HTMLFormElement>();
	let askPerson = $state('');
	let turnForm = $state<HTMLFormElement>();
	const running = $derived(s.cascade?.status === 'running' ? s.cascade : null);
	const turnNow = $derived(running ? currentStep(running) : null);

	const open = $derived(
		s.request && (s.request.status === 'open' || s.request.status === 'answering')
			? s.request
			: null
	);
	const closed = $derived(s.request && !open ? s.request : null);
	const suggested = $derived(s.decline?.suggested ?? '');
	// Without a suggested name the best candidate gets the button; the rest go in the Menu.
	const best = $derived(suggested ? null : (s.candidates[0] ?? null));
	const others = $derived(suggested ? s.candidates : s.candidates.slice(1));

	function why(c: GapSlot['candidates'][number]): string {
		const bits: string[] = [];
		if (c.standby) bits.push('standby');
		else if (c.backup) bits.push('backup');
		if (c.beside) bits.push('with someone beside');
		if (s.declined.includes(c.name)) bits.push('said no');
		return bits.join(', ');
	}
	async function ask(name: string) {
		askPerson = name;
		await tick();
		askForm?.requestSubmit();
	}
	const enhanceOpts = $derived({ busy: (b: boolean) => (busy = b), toast: true });
	const hoursLeft = (iso: string) => Math.max(0, Math.round((Date.parse(iso) - now) / 3_600_000));
</script>

<div class="gap">
	<div class="who">
		<span class="what">
			<Badge tone={info.tone as Tone} dot>{info.job}</Badge>
			<Badge
				tone={info.service === 'Traditional'
					? 'svcT'
					: info.service === 'Contemporary'
						? 'svcC'
						: 'info'}
			>
				{info.service}
			</Badge>
		</span>
		{#if running}
			<p class="line">
				{#if turnNow}
					Asking in turn: <strong>{turnNow.name}</strong> now, {leftWords(turnNow.expiresAt, now)}
				{:else}
					Asking in turn: the next person is asked in the morning
				{/if}
			</p>
		{:else if open}
			<p class="line">
				Asked <strong>{open.asked}</strong>
				{fmtAgo(open.askedAt, now)}{open.askedBy ? ` (${open.askedBy})` : ''}, {hoursLeft(
					open.expiresAt
				)} hours left
			</p>
		{:else if suggested}
			<p class="line"><strong>{suggested}</strong>: {s.decline?.person} says they said yes</p>
		{:else if best}
			<p class="line">
				<strong>{best.name}</strong>{#if why(best)}: {why(best)}{/if}
			</p>
		{:else}
			<p class="line none">Nobody free and trained. Ask around, or train someone.</p>
		{/if}
		{#if s.decline && !suggested}
			<p class="line sub">{s.decline.person} can't make it. {fmtAgo(s.decline.at, now)}</p>
		{:else if closed && !open}
			<p class="line sub">{closed.outcome || `${closed.asked}: ${closed.status}`}</p>
		{/if}
	</div>

	{#if canEdit}
		<div class="act">
			{#if running}
				<form method="POST" action="?/stopInTurn" use:busyEnhance={enhanceOpts}>
					<Hidden fields={{ cascade: running.id, key }} />
					<Button type="submit" size="sm" variant="secondary" {busy}>
						Stop asking<span class="visually-hidden"> in turn, {info.job}</span>
					</Button>
				</form>
			{:else if open}
				<form method="POST" action="?/withdraw" use:busyEnhance={enhanceOpts}>
					<input type="hidden" name="request" value={open.id} />
					<input type="hidden" name="key" value={key} />
					<Button type="submit" size="sm" variant="secondary" {busy}>
						Take back the ask<span class="visually-hidden"> to {open.asked}</span>
					</Button>
				</form>
			{:else}
				{#if suggested}
					<form method="POST" action="?/fillNow" use:busyEnhance={enhanceOpts}>
						<input type="hidden" name="id" value={s.id} />
						<input type="hidden" name="slot" value={s.slot} />
						<input type="hidden" name="person" value={suggested} />
						<Button
							type="submit"
							size="sm"
							variant={lead ? 'primary' : 'secondary'}
							icon="check"
							{busy}
						>
							Put {suggested} in
						</Button>
					</form>
				{/if}
				<form method="POST" action="?/ask" bind:this={askForm} use:busyEnhance={enhanceOpts}>
					<input type="hidden" name="id" value={s.id} />
					<input type="hidden" name="slot" value={s.slot} />
					<input type="hidden" name="person" value={askPerson || best?.name || ''} />
					{#if best}
						<Button
							type="submit"
							size="sm"
							variant={lead ? 'primary' : 'secondary'}
							busy={busy && (askPerson || best.name) === best.name}
							disabled={busy}
							onclick={() => (askPerson = best.name)}
						>
							Ask {best.name}<span class="visually-hidden">
								, {info.job}, {serviceWords(info.service)}
							</span>
						</Button>
					{/if}
				</form>
				{#if inTurn && s.candidates.length}
					<form
						method="POST"
						action="?/askInTurn"
						bind:this={turnForm}
						use:busyEnhance={enhanceOpts}
					>
						<Hidden fields={{ id: s.id, slot: s.slot }} />
					</form>
				{/if}
				{#if others.length || (inTurn && s.candidates.length)}
					<Menu
						label={inTurn && s.candidates.length ? 'More ways to ask' : 'Other people'}
						items={[
							...(inTurn && s.candidates.length
								? [{ label: 'Ask in turn, best first', onselect: () => turnForm?.requestSubmit() }]
								: []),
							...others.map((c) => ({
								label: `Ask ${c.name}${why(c) ? ` (${why(c)})` : ''}`,
								onselect: () => ask(c.name)
							}))
						]}
					/>
				{/if}
			{/if}
		</div>
	{:else if !open && s.candidates.length}
		<p class="line sub">Could do it: {s.candidates.map((c) => c.name).join(', ')}</p>
	{/if}
</div>

<style>
	.gap {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-3);
		padding-block: var(--s-2);
		border-top: 1px dashed var(--ln);
	}
	.gap:first-of-type {
		border-top: 0;
	}
	.who {
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
		flex: 1 1 260px;
		min-width: 0;
	}
	.what {
		display: inline-flex;
		flex-wrap: wrap;
		gap: var(--s-1);
		margin-bottom: var(--s-h);
	}
	.line {
		margin: 0;
		color: var(--ink2);
	}
	.line strong {
		color: var(--ink);
	}
	.sub {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	.none {
		color: var(--warn);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.act {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		margin-left: auto;
		gap: var(--s-2);
	}
	.act form {
		display: contents;
	}
	/* The Menu trigger matches the small buttons beside it. */
	.act :global(.mb) {
		min-height: var(--btn-h-sm);
		padding: var(--s-1) var(--s-3);
		font-size: var(--t-sm);
	}
</style>
