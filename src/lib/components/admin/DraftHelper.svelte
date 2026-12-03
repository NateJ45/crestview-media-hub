<script lang="ts">
	// The draft rota helper: a card for each Sunday with open jobs, each job showing who is
	// suggested, why, and who is next. Nothing is written until a suggestion is accepted.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { appear, leave, listFlip } from '#lib/motion.js';
	import { serviceWords } from '#lib/admin-info.js';
	import { plural } from '#lib/format.js';
	import { Button, Card, Chip, ChipRow, EmptyState, JobCell } from '#lib/components/ui/index.js';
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
	<div class="bar">
		<ChipRow label="How far ahead">
			{#each DRAFT_WEEK_CHOICES as n (n)}
				<Chip
					label="{n} weeks"
					selected={helper.weeks === n}
					href="/admin/draft?weeks={n}"
					replace
				/>
			{/each}
		</ChipRow>
		<p class="sum">
			{helper.open
				? `${plural(helper.open, 'open job')}, ${helper.suggested} with a suggestion. Nothing is saved until you accept it.`
				: 'Nothing is open in these weeks.'}
		</p>
		<p class="writes">
			Planning a whole quarter? Make a draft below, look it over, then copy it in.
		</p>
		{#if canEdit && helper.suggested}
			<p class="writes">
				Accept puts the name straight into the rota Sheet. You can change it afterwards in the
				Sheet.
			</p>
		{/if}
	</div>

	{#if helper.days.length === 0}
		<Card label="Nothing to fill">
			<EmptyState title="Every job has a name" icon="check">
				There is nothing to suggest for the next {helper.weeks} weeks.
			</EmptyState>
		</Card>
	{:else}
		<div class="days" data-tour="draft-days">
			{#each helper.days as d (d.date)}
				{@const todo = waiting(d)}
				<Card
					title={d.label}
					sem="dates"
					figure="{d.slots.length} open"
					figureTone="warn"
					pad="flush"
				>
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
										<p class="next">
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
									<div class="act"></div>
								{/if}
							</li>
						{/each}
					</ul>
					{#if canEdit && todo.length > 1}
						<form class="all" method="POST" action="?/accept" use:busyEnhance={watch(d.date)}>
							{#each todo as s (key(s))}
								<input type="hidden" name="pick" value={value(s)} />
							{/each}
							<Button type="submit" icon="check" busy={busy === d.date}>
								Accept all {todo.length}<span class="visually-hidden"> for {d.label}</span>
							</Button>
						</form>
					{/if}
				</Card>
			{/each}
		</div>
	{/if}
</section>

<style>
	.helper {
		display: flex;
		flex-direction: column;
		gap: var(--gutter, var(--s-4));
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
	.days {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 30rem), 1fr));
		gap: var(--gutter, var(--s-4));
	}
	.slots {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.slots li {
		display: grid;
		grid-template-columns: 9rem minmax(0, 1fr) 6rem;
		align-items: start;
		gap: var(--s-2) var(--s-3);
		padding: var(--s-3) var(--s-4);
		border-top: 1px solid var(--ln);
	}
	.slots li:first-child {
		border-top: 0;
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
	.why,
	.next {
		margin: var(--s-1) 0 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.next {
		color: var(--ink3);
	}
	.act {
		justify-self: end;
	}
	.done {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--btn-h);
		color: var(--ok);
		font-weight: var(--w-bold);
	}
	.all {
		display: flex;
		justify-content: flex-end;
		padding: var(--s-3) var(--s-4);
		border-top: 1px solid var(--ln);
		background: var(--sf);
	}
	/* On a phone "Accept all" stays just above the tab bar while its day is on screen. */
	@media (max-width: 1023.98px) {
		.all {
			position: sticky;
			bottom: calc(var(--tabbar-h, 64px) + env(safe-area-inset-bottom) + var(--s-2));
			z-index: 2;
			box-shadow: 0 -6px 12px -8px color-mix(in srgb, var(--black) 18%, transparent); /* raw-ok: upward shadow of a sticky bottom bar, the elevation tokens fall downward */
		}
	}
	.writes {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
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
