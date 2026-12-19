<script lang="ts">
	// The "Can't make it?" form, used in the Sheet on My Sundays and on its own page.
	// It posts to /my/cant-make-it (works without scripts); with scripts it stays in place.
	// In the Sheet the Sheet owns the heading and Close; on the page the page owns the h1.
	// It emails the coordinators, so it never offers an Undo.
	import { serviceName } from '#lib/catalog.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import Icon from '#lib/components/Icon.svelte';
	import { Button, Field, FormLayout } from '#lib/components/ui/index.js';
	import SundayEcho from '#lib/components/team/SundayEcho.svelte';
	import type { SlotKey } from '#lib/rota-types.js';
	import type { CoverName } from '#lib/server/requests.js';
	import WorshipCant from '#lib/components/worship/WorshipCant.svelte';
	import type { CantState, WorshipAsk } from '#lib/cant-words.js';
	import CoverPicker from '#lib/components/CoverPicker.svelte';
	import { rise } from '#lib/motion.js';
	import { slotTeam } from '#lib/slots.js';
	import { isDesk } from '#lib/team-pick.js';
	import { namesAreMany, withAmPm } from '#lib/team.js';
	import type { SundayCard } from '#lib/server/team-sundays.js';

	let {
		card,
		coordinators,
		cover = {},
		result = null,
		worship = [],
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
		onsent?: (given: CantState) => void;
		/** Band seats and choir Sundays the same answer is for, with the worship leaders' own part. */
		worship?: { ask: WorshipAsk; what: string }[];
	} = $props();

	let given = $state<CantState>({ picks: {}, reason: '' });
	let note = $state('');
	/** Per job: a name the volunteer says has already agreed, or '' for "not yet". */
	let agreed = $state<Record<string, string>>({});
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
					.map((j) => `${serviceName(j.service)}${j.time ? `, ${withAmPm(j.time)}` : ''}`)
					.filter((v, i, a) => a.indexOf(v) === i)
					.join('; ')
	);
	// A place on a team added in the hub goes to that team's leaders, in For you: never AV's by name,
	// and nobody is emailed.
	const own = $derived(card.jobs.some((j) => !isDesk(slotTeam(j.slot))));
	const who = $derived(own ? "The team's leaders" : coordinators || 'The leaders');
	const has = $derived(own || !coordinators || namesAreMany(coordinators) ? 'have' : 'has');
</script>

{#if sent}
	<div class="done" role="status" in:rise={{ duration: 140 }}>
		<span class="tick" aria-hidden="true"><Icon name="check" size={44} stroke={2.6} /></span>
		{#if !onclose}<h2 class="lead">Thanks for telling us</h2>{/if}
		<p class="p">
			{who}
			{has} it{own
				? ''
				: ', with who could cover'}{#if Object.values(agreed).some(Boolean) || result?.suggested}{' '}
				and who said yes{/if}. Your job that day now shows as needed, and the rota will show who
			takes it.
		</p>
		{#if onclose}
			<Button variant="secondary" full onclick={onclose}>Back to My Schedule</Button>
		{:else}
			<Button variant="secondary" full href="/my">Back to My Schedule</Button>
		{/if}
	</div>
{:else}
	<form
		method="POST"
		action="/my/cant-make-it"
		use:busyEnhance={{
			busy: (b) => (busy = b),
			update: false,
			before: () => {
				problem = '';
				current = null;
			},
			after: (r) => {
				if (r.type === 'success') {
					sent = true;
					onsent?.(given);
				} else if (r.type === 'failure') {
					problem = String(r.data?.message ?? 'Something went wrong. Nothing was changed.');
					current = (r.data?.current as string | null) ?? null;
				} else {
					problem = 'Something went wrong. Nothing was changed.';
				}
			}
		}}
	>
		<FormLayout sticky={!!onclose}>
			<p class="p">That's fine. We'll find someone to cover.</p>

			<!-- Exactly what is being changed, in one compact row. -->
			<SundayEcho date={card.date} service={serviceLine} jobs={card.jobs} />

			{#if problem}
				<div class="note-bad" role="alert" transition:rise={{ duration: 140 }}>
					<p>{problem}</p>
					{#if current}<p>{current}</p>{/if}
				</div>
			{/if}

			<CoverPicker id={card.id} jobs={card.jobs} {cover} bind:agreed />

			<input type="hidden" name="id" value={card.id} />
			<Field
				label="Reason (optional)"
				id="cmi-note-{card.id}"
				name="note"
				type="textarea"
				rows={3}
				maxlength={500}
				hint="The leaders see this. For example: I could do the 9:00 instead"
				bind:value={note}
			/>

			{#if worship.length}
				<section class="worship" aria-labelledby="cmi-worship-{card.id}">
					<h3 id="cmi-worship-{card.id}">
						Your {worship.every((w) => w.ask.kind === 'choir') ? 'choir' : 'band'} place too
					</h3>
					<WorshipCant id="cmi-{card.id}" items={worship} bind:given />
				</section>
			{/if}

			<!-- The foot of the sheet (sticky there) or of the page's form: what sending does, then
			     the send and the gentler way out, which only closes. -->
			{#snippet actions()}
				<p class="sum">
					{own ? "The team's leaders see this in the hub." : 'The leaders get an email with this.'}
				</p>
				<Button type="submit" size="lg" {busy} disabled={!card.jobs.length}>
					Tell the leaders
				</Button>
				{#if onclose}
					<Button variant="quiet" size="lg" onclick={onclose}>Keep my Sunday</Button>
				{:else}
					<Button variant="quiet" size="lg" href="/my">Keep my Sunday</Button>
				{/if}
			{/snippet}
		</FormLayout>
	</form>
{/if}

<style>
	.p {
		margin: 0;
		color: var(--ink2);
	}
	.worship {
		padding-top: var(--s-4);
		border-top: var(--ring-w-1) solid var(--ln);
	}
	.worship h3 {
		margin: 0 0 var(--s-3);
		font-size: var(--t-md);
		font-weight: var(--w-bold);
	}
	/* One line over the buttons: what pressing send does. */
	.sum {
		flex-basis: 100%;
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.done {
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
		align-items: center;
		text-align: center;
		padding: var(--s-2) 0;
	}
	.lead {
		margin: 0;
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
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
