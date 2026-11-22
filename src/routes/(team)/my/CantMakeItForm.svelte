<script lang="ts">
	// The "Can't make it?" form, used in the Sheet on My Sundays and on its own page.
	// It posts to /my/cant-make-it (works without scripts); with scripts it stays in place.
	// In the Sheet the Sheet owns the heading and Close; on the page the page owns the h1.
	import { enhance } from '$app/forms';
	import { invalidate } from '$app/navigation';
	import Icon from '#lib/components/Icon.svelte';
	import { Badge, Button, Field } from '#lib/components/ui/index.js';
	import type { SlotKey } from '#lib/rota-types.js';
	import type { CoverName } from '#lib/server/requests.js';
	import ChoiceChip from './ChoiceChip.svelte';
	import { rise } from '#lib/motion.js';
	import { longDate, withAmPm } from '#lib/team.js';
	import type { SundayCard } from '#lib/server/team-sundays.js';

	let {
		card,
		coordinators,
		cover = {},
		result = null,
		onclose,
		onsent
	}: {
		card: SundayCard;
		coordinators: string;
		/** Who could cover each of these jobs (names only), from the overview's rules. */
		cover?: Partial<Record<SlotKey, CoverName[]>>;
		/** The action's answer when the page was posted without scripts. */
		result?: {
			sent?: boolean;
			suggested?: boolean;
			message?: string;
			current?: string | null;
			note?: string;
		} | null;
		/** Close the sheet; on the page this is a link back instead. */
		onclose?: () => void;
		/** Told once the coordinators have it, so the Sheet can change its title. */
		onsent?: () => void;
	} = $props();

	let note = $state('');
	/** Per job: a name the volunteer says has already agreed, or '' for "not yet". */
	let agreed = $state<Record<string, string>>({});
	const coverJobs = $derived(card.jobs.filter((j) => (cover[j.slot] ?? []).length > 0));
	const noCover = $derived(card.jobs.filter((j) => !(cover[j.slot] ?? []).length));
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

	const serviceLine = $derived(
		card.special && card.note
			? card.note
			: card.jobs
					.map((j) => `${j.service}${j.time ? `, ${withAmPm(j.time)}` : ''}`)
					.filter((v, i, a) => a.indexOf(v) === i)
					.join('; ')
	);
	const who = $derived(coordinators || 'The coordinators');
	const has = $derived(coordinators.includes(' and ') ? 'have' : 'has');
</script>

{#if sent}
	<div class="done" role="status" in:rise>
		<span class="tick" aria-hidden="true"><Icon name="check" size={44} stroke={2.6} /></span>
		{#if !onclose}<h2 class="lead">Thanks for telling us</h2>{/if}
		<p class="p">
			{who}
			{has} it, with who could cover{#if Object.values(agreed).some(Boolean) || result?.suggested}
				and who said yes{/if}. Your job that day now shows as needed, and the rota will show who
			takes it.
		</p>
		{#if onclose}
			<Button variant="secondary" full onclick={onclose}>Back to My Sundays</Button>
		{:else}
			<Button variant="secondary" full href="/my">Back to My Sundays</Button>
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
					onsent?.();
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
		<p class="p">That's fine. We'll find someone to cover.</p>

		<dl class="box">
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
				<dd class="jobs">
					{#each card.jobs as j (j.slot)}
						<Badge tone={j.tone}>{j.role}</Badge>
					{:else}
						None
					{/each}
				</dd>
			</div>
		</dl>

		{#if problem}
			<div class="note-bad" role="alert" transition:rise>
				<p>{problem}</p>
				{#if current}<p class="now">{current}</p>{/if}
			</div>
		{/if}

		{#if card.jobs.length}
			<section class="cover" aria-labelledby="cover-h-{card.id}">
				<h3 class="cover-h" id="cover-h-{card.id}">Who could cover</h3>
				{#each coverJobs as j (j.slot)}
					{@const names = cover[j.slot] ?? []}
					<fieldset class="pick">
						<legend>
							{#if card.jobs.length > 1}<Badge tone={j.tone}>{j.role}</Badge>{/if}
							Has one of them already said yes?
						</legend>
						<p class="hint-p">
							Free that day and trained for {j.role}. You don't have to ask anyone: the coordinators
							will.
						</p>
						<div class="chips">
							<ChoiceChip
								type="radio"
								name="suggest_{j.slot}"
								value=""
								label="No one yet"
								checked={!agreed[j.slot]}
								onchange={() => (agreed[j.slot] = '')}
							/>
							{#each names as c (c.name)}
								<ChoiceChip
									type="radio"
									name="suggest_{j.slot}"
									value={c.name}
									label="{c.name} said yes"
									hint={c.beside ? 'Still learning: with someone beside' : undefined}
									checked={agreed[j.slot] === c.name}
									onchange={() => (agreed[j.slot] = c.name)}
								/>
							{/each}
						</div>
					</fieldset>
				{/each}
				{#each noCover as j (j.slot)}
					<p class="hint-p">
						{#if card.jobs.length > 1}<Badge tone={j.tone}>{j.role}</Badge>{/if}
						Nobody else is free and trained for {j.role} that day. The coordinators will find someone.
					</p>
				{/each}
			</section>
		{/if}

		<input type="hidden" name="id" value={card.id} />
		<Field
			label="Anything we should know? (optional)"
			id="cmi-note-{card.id}"
			hint="For example: I could do the 9:00 instead"
		>
			{#snippet children(a)}
				<textarea class="input" name="note" rows="3" maxlength="500" bind:value={note} {...a}
				></textarea>
			{/snippet}
		</Field>

		<Button type="submit" size="lg" full disabled={busy || !card.jobs.length}>
			{busy ? 'Sending...' : 'Tell the coordinators'}
		</Button>
		{#if onclose}
			<Button variant="quiet" full onclick={onclose}>I can make it after all</Button>
		{:else}
			<Button variant="quiet" full href="/my">I can make it after all</Button>
		{/if}
	</form>
{/if}

<style>
	.form,
	.done {
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
	}
	.p {
		font-size: var(--t-base);
		line-height: 1.5;
		color: var(--ink2);
	}
	.box {
		margin: 0;
		border-radius: var(--r-md);
		background: var(--sf2);
		padding: var(--s-2) var(--s-4);
	}
	.box > div {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--s-1) var(--s-4);
		padding: var(--s-3) 0;
	}
	.box > div + div {
		border-top: 1px solid var(--ln);
	}
	dt {
		color: var(--ink2);
	}
	dd {
		margin: 0;
		font-weight: 600;
		text-align: right;
	}
	.jobs {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		justify-content: flex-end;
	}
	textarea {
		resize: vertical;
		min-height: 110px;
	}
	.cover {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.cover-h {
		font-size: var(--t-md);
		font-weight: 700;
	}
	.pick {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.pick legend {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		padding: 0;
		font-weight: 600;
	}
	.hint-p {
		color: var(--ink2);
		line-height: 1.5;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.now {
		margin-top: 6px;
		font-weight: 400;
	}
	.done {
		align-items: center;
		text-align: center;
		padding: var(--s-2) 0;
	}
	.lead {
		font-family: var(--serif);
		font-size: var(--t-xl);
		font-weight: 600;
	}
	.tick {
		width: 88px;
		height: 88px;
		border-radius: var(--r-pill);
		background: var(--okbg);
		color: var(--ok);
		display: flex;
		align-items: center;
		justify-content: center;
		animation: pop var(--dur-3) var(--ease-spring) both;
	}
	@keyframes pop {
		from {
			transform: scale(0.5);
			opacity: 0;
		}
		to {
			transform: scale(1);
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.tick {
			animation: none;
		}
	}
</style>
