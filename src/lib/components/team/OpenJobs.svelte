<script lang="ts">
	// "Open jobs you're trained for" on My Sundays: open slots in the next eight weeks on days
	// you are free, for jobs you are Trained on. Compact rows (date tile, the job, the service and
	// arrive-by, one small pill). "I can do this" stores an offer in the hub
	// only (no Sheet write, nobody emailed); a coordinator puts you in. You can take it back,
	// also with Undo in the toast that thanks you.
	import { serviceName } from '#lib/catalog.js';
	import { busyEnhance, menuAction, postAction } from '#lib/forms/enhance.js';
	import { Overlay } from '#lib/forms/overlay.svelte.js';
	import { toast } from '#lib/toast.svelte.js';
	import { Button, Card, ListRow, StatusChip } from '#lib/components/ui/index.js';
	import { rise } from '#lib/motion.js';
	import { longDate, withAmPm } from '#lib/team.js';
	import DateTile from './DateTile.svelte';
	import type { OpenJob } from '#lib/server/slot-offers.js';

	let {
		jobs,
		result = null,
		all: every = false
	}: {
		jobs: OpenJob[];
		/** The offer action's result, when it came back for one of these rows. */
		result?: { offerKey?: string; message?: string } | null;
		/** Every row from the start (the Open jobs page), not the first two and a "Show all". */
		all?: boolean;
	} = $props();

	const FIRST = 2;
	let more = $state(false);
	const shown = $derived(every || more ? jobs : jobs.slice(0, FIRST));
	const keyOf = (j: OpenJob) => `${j.serviceId}:${j.slot}`;
	// An offer (and taking it back) shows at once (DESIGN.md "Saves that show at once"): D1
	// only, nobody is emailed. A refusal puts the row back with an error toast.
	const offers = new Overlay<boolean>();
	const mine = (j: OpenJob) => offers.shown(keyOf(j), !!j.offer);
	const offered = $derived(jobs.filter(mine).length);
	// The facts on the row: the service and its time, then when to arrive (a phone shows both).
	const factsOf = (j: OpenJob) => [
		j.special
			? j.note || 'Special service'
			: `${serviceName(j.service)}${j.time ? `, ${withAmPm(j.time)}` : ''}`,
		j.arrive ? `Arrive by ${withAmPm(j.arrive)}` : ''
	];

	// With scripts the words come back as a toast; the line in the row is for no-JS posts.
	let js = $state(false);
	$effect(() => {
		js = true;
	});

	function go(key: string, offering: boolean) {
		// A refusal is said by busyEnhance's put back; only a success is toasted here.
		return offers.enhance(key, offering, {
			reset: false,
			after: (r) => {
				if (r.type !== 'success') return;
				const message = String(r.data?.message ?? '');
				toast.show({
					message:
						message || (offering ? 'Offer sent. A leader will put you in.' : 'Offer taken back.'),
					tone: 'ok',
					// Undo an offer = take it back; the offer's id is only known after the reload.
					undo: offering
						? () => {
								const id = jobs.find((j) => keyOf(j) === key)?.offer?.id;
								if (!id) throw new Error('That offer has already gone.');
								return postAction('/my?/withdrawOffer', { offer: id, key });
							}
						: undefined
				});
			}
		});
	}
</script>

{#if jobs.length}
	<Card
		sem="open-jobs"
		title="Open jobs you could do"
		figure={offered ? `${jobs.length} open, ${offered} offered` : `${jobs.length} open`}
		pad="flush"
	>
		<p class="lede">Offering is not a yes: a leader puts you in.</p>
		<ul class="ui-list">
			{#each shown as j (keyOf(j))}
				{@const key = keyOf(j)}
				<ListRow
					title={j.job}
					facts={factsOf(j)}
					size="dense"
					metaLines={2}
					menu={() => ({
						label: j.job,
						groups: [
							[
								j.offer
									? {
											label: 'Take back',
											icon: 'close',
											onselect: () =>
												void offers.run(key, false, () =>
													menuAction(
														'?/withdrawOffer',
														{ offer: j.offer!.id, key },
														'Offer taken back.'
													)
												)
										}
									: {
											label: 'I can do this',
											icon: 'plus',
											onselect: () =>
												void offers.run(key, true, () =>
													menuAction(
														'?/offer',
														{ id: j.serviceId, slot: j.slot, key },
														'Offer sent. A leader will put you in.'
													)
												)
										}
							]
						]
					})}
				>
					{#snippet leading()}
						<DateTile date={j.date} tone={j.tone} />
					{/snippet}
					{#snippet status()}
						<span class="visually-hidden">{longDate(j.date)}</span>
						{#if mine(j)}<StatusChip state="state-waiting" tone="info" label="You offered" />{/if}
						{#if !js && result?.offerKey === key && result.message}
							<span class="said" role="status" in:rise>{result.message}</span>
						{/if}
					{/snippet}
					{#snippet trailing()}
						{#if mine(j)}
							<form method="POST" action="?/withdrawOffer" use:busyEnhance={go(key, false)}>
								<input type="hidden" name="offer" value={j.offer?.id ?? ''} />
								<input type="hidden" name="key" value={key} />
								<!-- Until the reload brings the new offer's id, there is nothing to take back yet. -->
								<Button type="submit" size="sm" variant="quiet" disabled={!j.offer}>
									Take back<span class="visually-hidden">
										my offer, {j.job} on {longDate(j.date)}
									</span>
								</Button>
							</form>
						{:else}
							<form method="POST" action="?/offer" use:busyEnhance={go(key, true)}>
								<input type="hidden" name="id" value={j.serviceId} />
								<input type="hidden" name="slot" value={j.slot} />
								<Button type="submit" size="sm" variant="secondary">
									I can do this<span class="visually-hidden">
										: {j.job} on {longDate(j.date)}
									</span>
								</Button>
							</form>
						{/if}
					{/snippet}
				</ListRow>
			{/each}
		</ul>
		{#if !every && jobs.length > FIRST}
			<p class="more">
				<Button variant="quiet" aria-expanded={more} onclick={() => (more = !more)}>
					{more ? 'Show fewer' : `Show all ${jobs.length}`}
				</Button>
			</p>
		{/if}
	</Card>
{/if}

<style>
	.lede,
	.more {
		margin: 0;
		padding: var(--s-3) var(--card-pad);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.said {
		display: block;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
