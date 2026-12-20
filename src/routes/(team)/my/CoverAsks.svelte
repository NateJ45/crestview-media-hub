<script lang="ts">
	// "Can you cover?": a coordinator's in-app ask, at the top of My Sundays. Yes puts you on
	// the rota (refused if someone else took it first); No hands it back.
	// Nothing here is emailed. Each ask carries what someone needs to decide (service and time,
	// arrive by, the room, who is already on), the day it runs until (a fixed date, never time
	// left), and two equal answers side by side (stacked where they cannot share a line).
	import { serviceName } from '#lib/catalog.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { invalidate } from '$app/navigation';
	import Icon from '#lib/components/Icon.svelte';
	import { Badge, Button, Card } from '#lib/components/ui/index.js';
	import { rise } from '#lib/motion.js';
	import { overlays } from '#lib/overlays.svelte.js';
	import { toast } from '#lib/toast.svelte.js';
	import { dayDate, longDate, withAmPm } from '#lib/team.js';
	import type { MyRequest } from '#lib/server/requests.js';

	let {
		requests,
		result = null
	}: {
		requests: MyRequest[];
		/** The answer action's result when posted without scripts. */
		result?: { request?: string; filled?: boolean; message?: string } | null;
	} = $props();

	// Answers given here, kept after the ask leaves the list so the thank-you stays in view.
	// `toasted`: a no, whose words the toast already reads out (the line here stays silent).
	let answered = $state<Record<string, { ok: boolean; message: string; toasted?: boolean }>>({});
	// Which answer is being saved for each ask, so only that button spins.
	let busy = $state<Record<string, 'yes' | 'no' | ''>>({});
	// Asks answered on this screen stay shown with the answer after the list reloads.
	let kept = $state<Record<string, MyRequest>>({});
	const shown = $derived.by(() => {
		const ids = new Set(requests.map((r) => r.id));
		return [...requests, ...Object.values(kept).filter((r) => !ids.has(r.id))];
	});
	$effect(() => {
		if (result?.request && result.message) {
			answered[result.request] = { ok: !!result.filled, message: result.message };
		}
	});

	// A time stays whole ("8:45 am" never splits across lines).
	const nb = (t: string) => withAmPm(t).replace(/ /g, ' ');
	const facts = (r: MyRequest) =>
		[
			r.special && r.note
				? r.note
				: `${serviceName(r.service, r.date)}${r.time ? `, ${r.service === 'Both services' ? 'from ' : ''}${nb(r.time)}` : ''}`,
			r.arrive ? `Arrive by ${nb(r.arrive)}` : '',
			r.room
		].filter(Boolean);
</script>

{#if shown.length}
	<Card
		class="s-12"
		tone="sky"
		sem="cover-asks"
		title="Can you cover?"
		figure={shown.filter((r) => !answered[r.id]).length || undefined}
		pad="flush"
	>
		<ul class="asks">
			{#each shown as r (r.id)}
				{@const a = answered[r.id]}
				<li class="ask" in:rise>
					<div class="what">
						<p class="line">
							<strong>{r.askedBy}</strong>
							{r.suggested ? 'suggested you. Can you do' : 'asked if you can do'}
							<Badge tone={r.tone} dot>{r.job}</Badge>
							on <strong>{dayDate(r.date)}</strong><span class="visually-hidden">
								({longDate(r.date)})
							</span>{r.suggested ? '?' : '.'}
						</p>
						<ul class="facts">
							{#each facts(r) as f (f)}<li>{f}</li>{/each}
						</ul>
						{#if r.with.length}
							<p class="sub">On with you: {r.with.join(', ')}</p>
						{/if}
						{#if !a}
							<p class="sub">
								If you haven't answered by {dayDate(r.answerBy)}, {r.suggested
									? 'the leaders'
									: r.askedBy} will ask someone else.
							</p>
						{/if}
					</div>
					{#if a}
						<p class="done" class:ok={a.ok} role={a.toasted ? undefined : 'status'} in:rise>
							{#if a.ok}<Icon name="check" size={22} stroke={2.6} />{/if}
							{a.message}
						</p>
						{#if a.ok}
							<p class="cal">
								<a href="/my/calendar.ics?id={encodeURIComponent(r.serviceId)}" download>
									Add to calendar
								</a>
							</p>
						{/if}
					{:else}
						<form
							method="POST"
							action="/my?/answer"
							class="btns"
							use:busyEnhance={{
								update: false,
								before: ({ submitter }) => {
									busy[r.id] = submitter?.getAttribute('value') === 'yes' ? 'yes' : 'no';
									kept[r.id] = r;
								},
								after: async (res) => {
									const yes = busy[r.id] === 'yes';
									busy[r.id] = '';
									if (res.type === 'success' || res.type === 'failure') {
										const d = (res.data ?? {}) as { message?: string; filled?: boolean };
										answered[r.id] = {
											ok: res.type === 'success' && (yes ? !!d.filled : true),
											message: d.message ?? 'Saved.'
										};
										// A no: say it was heard where it cannot vanish with the card (the list may reload
										// without this ask), and hold any level up back (DESIGN.md "One overlay at a time").
										if (res.type === 'success' && !yes) {
											answered[r.id].toasted = true;
											overlays.declined();
											toast.show({
												message: d.message ?? 'Thanks. A leader will ask someone else.'
											});
										}
										if (res.type === 'failure') await invalidate('rota:data');
									} else {
										answered[r.id] = {
											ok: false,
											message: 'Something went wrong. Please try again.'
										};
									}
								}
							}}
						>
							<input type="hidden" name="request" value={r.id} />
							<Button
								type="submit"
								name="answer"
								value="yes"
								busy={busy[r.id] === 'yes'}
								disabled={!!busy[r.id]}
							>
								Yes, I can
							</Button>
							<Button
								type="submit"
								name="answer"
								value="no"
								variant="secondary"
								busy={busy[r.id] === 'no'}
								disabled={!!busy[r.id]}
							>
								No, not this time
							</Button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	</Card>
{/if}

<style>
	.asks {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.ask {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-4);
		padding: var(--s-5);
	}
	.ask + .ask {
		border-top: 1px solid var(--ln);
	}
	.what {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
		flex: 1 1 22rem;
	}
	.line {
		font-size: var(--t-base);
		line-height: var(--lh-read);
	}
	.sub {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* The facts on one compact row, split by a drawn dot; they wrap as whole facts. */
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
		font-weight: var(--w-semi);
	}
	.facts li + li::before {
		content: '·';
		margin-inline-end: var(--s-2);
		color: var(--ink3);
	}
	/* Two equal answers side by side; each keeps its words on one line, so where both cannot
	   fit (320px, Large text) they stack at full width instead of truncating. */
	.btns {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	.btns :global(.btn) {
		flex: 1 1 0;
		min-width: max-content;
	}
	.cal {
		flex-basis: 100%;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.cal a {
		display: inline-block;
		padding-block: var(--s-1);
	}
	.done {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.done.ok {
		color: var(--ok);
	}
	@media (max-width: 639.98px) {
		.btns {
			width: 100%;
		}
	}
	/* From 640px the buttons keep their natural width, side by side. */
	@media (min-width: 640px) {
		.btns :global(.btn) {
			flex: 0 0 auto;
		}
	}
</style>
