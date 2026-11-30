<script lang="ts">
	// "Open jobs you're trained for" on My Sundays: open slots in the next eight weeks on days
	// you are free, for jobs you are Trained on. "I can do this" stores an offer in the hub
	// only (no Sheet write, nobody emailed); a coordinator puts you in. You can take it back,
	// also with Undo in the toast that thanks you.
	import { busyEnhance, postAction } from '#lib/forms/enhance.js';
	import { toast } from '#lib/toast.svelte.js';
	import { Badge, Button, Card, ListRow } from '#lib/components/ui/index.js';
	import { rise } from '#lib/motion.js';
	import { longDate } from '#lib/team.js';
	import DateTile from './DateTile.svelte';
	import type { OpenJob } from '#lib/server/slot-offers.js';

	let {
		jobs,
		result = null
	}: {
		jobs: OpenJob[];
		/** The offer action's result, when it came back for one of these rows. */
		result?: { offerKey?: string; message?: string } | null;
	} = $props();

	const FIRST = 2;
	let all = $state(false);
	const shown = $derived(all ? jobs : jobs.slice(0, FIRST));
	const offered = $derived(jobs.filter((j) => j.offer).length);
	let busy = $state<Record<string, boolean>>({});
	const keyOf = (j: OpenJob) => `${j.serviceId}:${j.slot}`;

	// With scripts the words come back as a toast; the line in the row is for no-JS posts.
	let js = $state(false);
	$effect(() => {
		js = true;
	});

	function go(key: string, offering: boolean) {
		return {
			busy: (b: boolean) => (busy[key] = b),
			reset: false,
			after: (r: { type: string; data?: Record<string, unknown> }) => {
				const message = String(r.data?.message ?? '');
				if (r.type === 'failure') {
					toast.show({ message: message || 'That did not go through.', tone: 'error' });
					return;
				}
				if (r.type !== 'success') return;
				toast.show({
					message:
						message ||
						(offering ? 'Offer sent. A coordinator will put you in.' : 'Offer taken back.'),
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
		};
	}
</script>

{#if jobs.length}
	<Card
		sem="open-jobs"
		title="Open jobs you could do"
		figure={offered ? `${jobs.length} open, ${offered} offered` : `${jobs.length} open`}
		pad="flush"
	>
		<p class="lede">Offering is not a yes: a coordinator puts you in.</p>
		<ul class="ui-list">
			{#each shown as j (keyOf(j))}
				{@const key = keyOf(j)}
				<ListRow
					title={j.job}
					meta={j.special ? j.note || 'Special service' : `${j.service} service`}
				>
					{#snippet leading()}
						<DateTile date={j.date} tone={j.tone} />
					{/snippet}
					{#snippet status()}
						<span class="visually-hidden">{longDate(j.date)}</span>
						{#if j.offer}<Badge tone="info">You offered</Badge>{/if}
						{#if !js && result?.offerKey === key && result.message}
							<span class="said" role="status" in:rise>{result.message}</span>
						{/if}
					{/snippet}
					{#snippet trailing()}
						{#if j.offer}
							<form method="POST" action="?/withdrawOffer" use:busyEnhance={go(key, false)}>
								<input type="hidden" name="offer" value={j.offer.id} />
								<input type="hidden" name="key" value={key} />
								<Button type="submit" variant="quiet" busy={busy[key]}>
									Take back my offer<span class="visually-hidden">
										, {j.job} on {longDate(j.date)}
									</span>
								</Button>
							</form>
						{:else}
							<form method="POST" action="?/offer" use:busyEnhance={go(key, true)}>
								<input type="hidden" name="id" value={j.serviceId} />
								<input type="hidden" name="slot" value={j.slot} />
								<Button type="submit" variant="secondary" busy={busy[key]}>
									Offer to do this<span class="visually-hidden">
										: {j.job} on {longDate(j.date)}
									</span>
								</Button>
							</form>
						{/if}
					{/snippet}
				</ListRow>
			{/each}
		</ul>
		{#if jobs.length > FIRST}
			<p class="more">
				<Button variant="quiet" aria-expanded={all} onclick={() => (all = !all)}>
					{all ? 'Show fewer' : `Show all ${jobs.length}`}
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
