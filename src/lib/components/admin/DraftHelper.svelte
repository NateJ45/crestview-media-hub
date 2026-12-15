<script lang="ts">
	// The draft rota helper: a card for each Sunday with open jobs, each job showing who is
	// suggested, why, and who is next. Nothing is written until a suggestion is accepted.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { appear, leave, listFlip } from '#lib/motion.js';
	import { serviceWords } from '#lib/admin-info.js';
	import { plural } from '#lib/format.js';
	import { Button, Card, EmptyState, JobCell, ViewMenu } from '#lib/components/ui/index.js';
	import { goto } from '$app/navigation';
	import Icon from '../Icon.svelte';
	import { DRAFT_WEEK_CHOICES } from '#lib/rota-draft.js';
	import type { DraftDay } from '#lib/server/rota-draft.js';

	type Job = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';

	let {
		helper,
		canEdit
	}: {
		helper: { weeks: number; days: DraftDay[]; open: number; suggested: number };
		canEdit: boolean;
	} = $props();

	let busy = $state('');
	// Saved to the Sheet, shown as saved until the rota copy catches up.
	let saved = $state<string[]>([]);
	const key = (s: DraftDay['slots'][number]) => `${s.serviceId}:${s.slot}`;
	const value = (s: DraftDay['slots'][number]) => `${s.serviceId}|${s.slot}|${s.pick?.name}`;
	const watch = (id: string) => ({
		toast: true,
		busy: (b: boolean) => (busy = b ? id : ''),
		after: (r: { type: string; data?: Record<string, unknown> }) => {
			if (r.type === 'success' || r.type === 'failure')
				saved = [...saved, ...((r.data?.filled as string[] | undefined) ?? [])];
		}
	});
	const waiting = (d: DraftDay) => d.slots.filter((s) => s.pick && !saved.includes(key(s)));
</script>

<section class="helper" aria-label="Suggestions for open jobs" data-tour="draft-helper">
	{#snippet ahead()}
		<ViewMenu
			label="Next"
			options={DRAFT_WEEK_CHOICES.map((n) => ({ value: String(n), label: `${n} weeks` }))}
			value={String(helper.weeks)}
			onpick={(v) => goto(`/admin/draft?weeks=${v}`, { replace: true, reset: false })}
		/>
	{/snippet}
	<div class="bar">
		{@render ahead()}
		<p class="sum">
			{helper.suggested} of {plural(helper.open, 'open job')}
			{helper.suggested === 1 ? 'has' : 'have'} a suggestion.
			{canEdit && helper.suggested
				? 'Accept puts the name straight into the rota; nothing is saved before that.'
				: 'Nothing is saved from this page.'}
		</p>
	</div>

	{#if helper.days.length === 0}
		<Card title="Suggestions" sem="open-jobs">
			<EmptyState title="Every job has a name" icon="check">
				There is nothing to suggest for the next {helper.weeks} weeks.
			</EmptyState>
		</Card>
	{:else}
		<!-- One list, a heading a Sunday: the reason reads across the card's width instead of
		     down a narrow column, and every Accept sits on one right-hand edge. -->
		<Card
			title="Suggestions"
			sem="open-jobs"
			figure="{helper.suggested} of {helper.open}"
			pad="flush"
		>
			<div data-tour="draft-days">
				{#each helper.days as d (d.date)}
					{@const todo = waiting(d)}
					<div class="day">
						<h3>{d.label}</h3>
						<span class="n">{d.slots.length} open</span>
						{#if canEdit && todo.length > 1}
							<form method="POST" action="?/accept" use:busyEnhance={watch(d.date)}>
								{#each todo as s (key(s))}
									<input type="hidden" name="pick" value={value(s)} />
								{/each}
								<Button type="submit" size="sm" icon="check" busy={busy === d.date}>
									Accept all {todo.length}<span class="visually-hidden"> for {d.label}</span>
								</Button>
							</form>
						{/if}
					</div>
					<ul class="slots">
						{#each d.slots as s (key(s))}
							<li animate:listFlip in:appear out:leave>
								<div class="job">
									<JobCell job={s.tone as Job} name={s.job} />
									<span class="svc">{serviceWords(s.service)}{s.note ? `, ${s.note}` : ''}</span>
								</div>
								{#if s.pick}
									<div class="pick">
										<span class="name">
											<Icon name={s.pick.learning ? 'clock' : 'check'} size={18} />
											<strong>{s.pick.name}</strong>
										</span>
										<p class="why">{s.pick.reasons.join('. ')}.</p>
										<p class="why next">
											{s.next
												? `Next best: ${s.next.name} (${s.next.reasons.slice(0, 2).join(', ').toLowerCase()}).`
												: 'Nobody else fits.'}
										</p>
									</div>
									<div class="act">
										{#if saved.includes(key(s))}
											<span class="done"><Icon name="check" size={18} /> Saved</span>
										{:else if canEdit}
											<form method="POST" action="?/accept" use:busyEnhance={watch(key(s))}>
												<input type="hidden" name="pick" value={value(s)} />
												<Button type="submit" size="sm" variant="secondary" busy={busy === key(s)}>
													Accept<span class="visually-hidden">
														: {s.pick.name}, {s.job}, {d.label}
													</span>
												</Button>
											</form>
										{/if}
									</div>
								{:else}
									<div class="pick gap">
										<span class="name">
											<Icon name="alert" size={18} />
											<strong>Nobody fits</strong>
										</span>
										<p class="why">{s.gap}</p>
									</div>
								{/if}
							</li>
						{/each}
					</ul>
				{/each}
			</div>
		</Card>
	{/if}
</section>

<style>
	.helper {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
	}
	.sum {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.day {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		padding: var(--s-1) var(--s-4);
		border-top: 1px solid var(--ln);
		background: var(--sf2);
	}
	.day:first-child {
		border-top: 0;
	}
	.day h3 {
		margin: 0;
		font-size: var(--t-base);
	}
	.n {
		flex: 1;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.slots {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.slots li {
		display: grid;
		grid-template-columns: 12rem minmax(0, 1fr) auto;
		align-items: start;
		gap: var(--s-2) var(--s-4);
		padding: var(--s-3) var(--s-4);
		border-top: 1px solid var(--ln);
	}
	.svc {
		display: block;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.name {
		display: flex;
		align-items: center;
		gap: var(--s-1);
	}
	.pick.gap .name {
		color: var(--warn);
	}
	.why {
		max-width: 80ch;
		margin: var(--s-1) 0 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.next {
		color: var(--ink3);
	}
	.done {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--btn-h);
		color: var(--ok);
		font-weight: var(--w-bold);
	}
	@media (max-width: 639.98px) {
		.slots li {
			grid-template-columns: minmax(0, 1fr) auto;
		}
		.job {
			grid-column: 1 / -1;
		}
	}
</style>
