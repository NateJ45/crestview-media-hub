<script lang="ts">
	// "Open jobs you're trained for" on My Sundays: open slots in the next eight weeks on days
	// you are free, for jobs you are Trained on. Compact rows (date tile, the job, the service and
	// arrive-by). "I'll do it" puts you on it at once (the hub's rota, nobody emailed), with Undo
	// in the toast.
	import { serviceName } from '#lib/catalog.js';
	import { busyEnhance, postAction } from '#lib/forms/enhance.js';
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
		/** The take action's result, when it came back for one of these rows. */
		result?: { offerKey?: string; message?: string } | null;
		/** Every row from the start (the Open jobs page), not the first two and a "Show all". */
		all?: boolean;
	} = $props();

	const FIRST = 2;
	let more = $state(false);
	const shown = $derived(every || more ? jobs : jobs.slice(0, FIRST));
	const keyOf = (j: OpenJob) => `${j.serviceId}:${j.slot}`;
	// Taking one shows at once (DESIGN.md "Saves that show at once"): the hub's rota only, nobody
	// is emailed. A refusal puts the row back with an error toast.
	const taken = new Overlay<boolean>();
	// The facts on the row: the service and its time, then when to arrive (a phone shows both).
	const factsOf = (j: OpenJob) => [
		j.special
			? j.note || 'Special service'
			: `${serviceName(j.service, j.date)}${j.time ? `, ${withAmPm(j.time)}` : ''}`,
		j.arrive ? `Arrive by ${withAmPm(j.arrive)}` : ''
	];

	// With scripts the words come back as a toast; the line in the row is for no-JS posts.
	let js = $state(false);
	$effect(() => {
		js = true;
	});

	const fieldsOf = (j: OpenJob) => ({ id: j.serviceId, slot: j.slot });

	/** The toast after taking one. The row leaves with the reload, so Undo posts from here. */
	function thank(j: OpenJob) {
		const fields = fieldsOf(j);
		toast.show({
			message: `Thank you! You're on ${j.job} on ${longDate(j.date)}.`,
			tone: 'ok',
			undo: () => postAction('/my?/giveBack', fields)
		});
	}

	function go(j: OpenJob) {
		// A refusal is said by busyEnhance's put back; only a success is toasted here.
		return taken.enhance(keyOf(j), true, {
			reset: false,
			after: (r) => {
				if (r.type === 'success') thank(j);
			}
		});
	}

	/** The row menu's "I'll do it": the same post as the button, the same toast. */
	async function take(j: OpenJob) {
		if (await taken.run(keyOf(j), true, () => postAction('?/take', fieldsOf(j)))) thank(j);
	}
</script>

{#if jobs.length}
	<Card sem="open-jobs" title="Open jobs you could do" figure={`${jobs.length} open`} pad="flush">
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
						groups: [[{ label: "I'll do it", icon: 'plus', onselect: () => void take(j) }]]
					})}
				>
					{#snippet leading()}
						<DateTile date={j.date} tone={j.tone} />
					{/snippet}
					{#snippet status()}
						<span class="visually-hidden">{longDate(j.date)}</span>
						{#if taken.shown(key, false)}
							<StatusChip state="state-waiting" tone="ok" label="Yours" />
						{/if}
						{#if !js && result?.offerKey === key && result.message}
							<span class="said" role="status" in:rise>{result.message}</span>
						{/if}
					{/snippet}
					{#snippet trailing()}
						{#if !taken.shown(key, false)}
							<form method="POST" action="?/take" use:busyEnhance={go(j)}>
								<input type="hidden" name="id" value={j.serviceId} />
								<input type="hidden" name="slot" value={j.slot} />
								<Button type="submit" size="sm" variant="secondary">
									I'll do it<span class="visually-hidden">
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
