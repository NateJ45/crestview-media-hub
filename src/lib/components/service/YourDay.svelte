<script lang="ts">
	// The top of the service page (DESIGN.md "Service page", "Your day"): am I on, what job, when do I
	// arrive, and what do I need to do, before anything about anybody else. "I'll be there" posts the
	// page's own action here; "I can't make it" opens Your part with that form ready, so the cover
	// picker lives in one place. The jobs are drawn from the header at once; the arrive time and the
	// buttons come with Your part (streamed), in a space kept for them so nothing moves.
	import { busyEnhance, postAction } from '#lib/forms/enhance.js';
	import { Overlay } from '#lib/forms/overlay.svelte.js';
	import { Button, Hidden, LoadProblem, StatusChip } from '#lib/components/ui/index.js';
	import { expand } from '#lib/motion.js';
	import { serviceName } from '#lib/catalog.js';
	import { withAmPm } from '#lib/team.js';
	import { reloadPage } from '#lib/reload.js';
	import { toast } from '#lib/toast.svelte.js';
	import { dayShort, servicePath, type ServiceHeader } from '#lib/service-page.js';
	import type { OpenJob } from '#lib/server/slot-offers.js';
	import { asksNow, dayFromChips, dayFromPart, dayHeadline, type DayAsk } from '#lib/your-day.js';
	import type { YourPart } from '#lib/your-part.js';

	let {
		header,
		today,
		part,
		lost = false,
		onpart
	}: {
		header: ServiceHeader;
		today: string;
		/** Null until it is in. */
		part: YourPart | null;
		/** It did not come: say so where the buttons would be. */
		lost?: boolean;
		/** Opens Your part; with a key, on that answer's "I can't make it" form. */
		onpart: (cant?: string) => void;
	} = $props();

	const said = new Overlay<boolean>();
	const past = $derived(header.date < today);
	const asks = $derived.by(() => {
		const read = part ? dayFromPart(part, header.you) : dayFromChips(header.you);
		return read.map((a): DayAsk =>
			said.shown(a.key, false)
				? {
						...a,
						state: 'yes',
						words: a.kind === 'choir' ? "You've said you'll sing" : "You've said you'll be there"
					}
				: a
		);
	});
	// The header knows from the first paint; Your part (streamed) says it too.
	const acting = $derived(!!header.acting || !!part?.acting);
	const headline = $derived(dayHeadline(asks, { past, today: header.date === today, acting }));
	const open = $derived(part?.open ?? []);
	const shown = $derived(asks.length > 0 || header.member);

	/** The action and fields that say yes: the ones Your part posts. */
	const yesTo = (a: DayAsk): { action: string; fields: Record<string, string> } =>
		a.kind === 'rota'
			? { action: '?/confirmRota', fields: { id: a.key, on: 'yes' } }
			: a.kind === 'seat'
				? { action: '?/confirmSeat', fields: { serviceKey: a.key, on: 'yes' } }
				: { action: '?/choir', fields: { date: header.date, answer: 'yes' } };

	const about = (a: DayAsk) => a.jobs.map((j) => j.job).join(' and ');
	const openWhen = (j: OpenJob) =>
		j.special
			? j.note || 'Special service'
			: `${serviceName(j.service, j.date)}${j.time ? `, ${withAmPm(j.time)}` : ''}`;

	const waiting = $derived(lost && !part && !past && asks.some((a) => a.state === 'wait'));
	let trying = $state(false);
	async function again() {
		trying = true;
		await reloadPage().catch(() => false);
		trying = false;
	}

	let taking = $state<string | null>(null);
	async function take(j: OpenJob) {
		if (taking) return;
		taking = j.slot;
		const fields = { id: j.serviceId, slot: j.slot };
		try {
			await postAction('/my?/take', fields);
			toast.show({
				message: `Thank you! You're on ${j.job} on ${dayShort(j.date)}.`,
				tone: 'ok',
				undo: () => postAction('/my?/giveBack', fields)
			});
		} catch (e) {
			toast.show({ message: (e as Error).message, tone: 'error' });
		}
		taking = null;
	}
</script>

{#if shown}
	<section class="day" class:off={!asks.length} aria-labelledby="your-day-h" data-tour="your-day">
		<div class="lead">
			<h2 id="your-day-h">{headline}</h2>
			{#if !header.you.length && header.nextOn}
				<p class="next">
					{acting ? 'They are' : 'You are'} next on
					<a href={servicePath(header.nextOn)}>{dayShort(header.nextOn)}</a>
				</p>
			{/if}
		</div>
		{#if asks.length}
			<ul class="asks">
				{#each asks as a (a.key)}
					<li class="ask">
						<ul class="jobs">
							{#each a.jobs as j, n (n)}
								<li style:--tone={j.tone ? `var(--${j.tone})` : undefined}>
									<span class="job">{j.job}</span>
									{#if j.when}<span class="when">{j.when}</span>{/if}
									{#if j.arrive}<span class="arrive">Arrive by {j.arrive}</span>{/if}
									{#if j.room}<span class="when">{j.room}</span>{/if}
								</li>
							{/each}
						</ul>
						<div class="reply">
							{#if !part && a.state === 'wait' && !past}
								{#if !lost}<span class="kept" aria-hidden="true"></span>{/if}
							{:else if part && asksNow(a, part)}
								{@const yes = yesTo(a)}
								{#if a.kind === 'choir' || a.words.includes('again')}
									<span class="words">{a.words}</span>
								{/if}
								<form
									method="POST"
									action={yes.action}
									use:busyEnhance={said.enhance(a.key, true, { toast: true })}
								>
									<Hidden fields={yes.fields} />
									<Button type="submit">
										{a.kind === 'choir' ? 'Yes, I can' : "I'll be there"}<span
											class="visually-hidden"
										>
											: {about(a)}
										</span>
									</Button>
								</form>
								<Button variant="secondary" aria-haspopup="dialog" onclick={() => onpart(a.key)}>
									{a.kind === 'choir' ? "I can't" : "I can't make it"}<span class="visually-hidden">
										: {about(a)}
									</span>
								</Button>
							{:else}
								<StatusChip
									state={a.state === 'yes'
										? 'state-confirmed'
										: a.state === 'no'
											? 'state-cant'
											: 'state-not-yet'}
									label={a.words}
									variant="text"
								/>
								{#if part}
									<Button variant="quiet" size="sm" aria-haspopup="dialog" onclick={() => onpart()}>
										{past || acting ? 'Your part' : 'Change'}<span class="visually-hidden">
											: {about(a)}
										</span>
									</Button>
								{/if}
							{/if}
						</div>
					</li>
				{/each}
			</ul>
		{/if}
		{#if waiting}
			<LoadProblem words="The buttons to answer did not load." retry={again} busy={trying} />
		{/if}
		{#if open.length}
			<div class="open" transition:expand>
				<h3>You could help with</h3>
				<ul>
					{#each open.slice(0, 3) as j (j.serviceId + j.slot)}
						<li style:--tone={j.tone ? `var(--${j.tone})` : undefined}>
							<span class="job">{j.job}</span>
							<span class="when">{openWhen(j)}</span>
							<Button
								variant="secondary"
								size="sm"
								busy={taking === j.slot}
								disabled={!!taking}
								onclick={() => take(j)}
							>
								I'll do it<span class="visually-hidden">: {j.job}</span>
							</Button>
						</li>
					{/each}
				</ul>
				{#if open.length > 3}<a class="all" href="/my/open-jobs">See all open jobs</a>{/if}
			</div>
		{/if}
	</section>
{/if}

<style>
	.day {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
		width: 100%;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--ring);
	}
	/* Not on: one quiet line, with no card round it. */
	.day.off {
		padding: 0;
		background: none;
		box-shadow: none;
	}
	.lead {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--s-3);
	}
	h2,
	h3 {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
	}
	.off h2 {
		font-weight: var(--w-regular);
	}
	h3 {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.asks,
	.jobs,
	.open,
	.open ul {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
	}
	.ask {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	.ask + .ask {
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
	}
	.jobs li,
	.open li {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--s-3);
		padding-inline-start: var(--s-3);
		box-shadow: inset 3px 0 0 var(--tone, var(--ln2));
	}
	.open li {
		align-items: center;
	}
	.job,
	.arrive {
		font-weight: var(--w-semi);
	}
	.when {
		color: var(--ink2);
		overflow-wrap: anywhere;
	}
	.reply {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		min-height: var(--btn-h);
	}
	.kept {
		min-height: var(--btn-h);
	}
	.words {
		color: var(--ink2);
	}
	.next,
	.all {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.all {
		color: var(--acc);
	}
	@media (pointer: coarse) {
		.kept {
			min-height: var(--btn-h-lg);
		}
	}
	/* Room for one line each: the job, then the answer beside it, held together at the left. */
	@media (min-width: 720px) {
		.day:not(.off) {
			width: fit-content;
			max-width: 100%;
			padding-inline-end: var(--s-5);
		}
		.asks {
			grid-template-columns: auto auto;
			column-gap: var(--s-6);
		}
		.ask {
			grid-column: 1 / -1;
			grid-template-columns: subgrid;
			align-items: center;
		}
	}
</style>
