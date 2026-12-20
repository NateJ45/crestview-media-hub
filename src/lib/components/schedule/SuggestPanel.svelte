<script lang="ts">
	// "Suggestions" in Many weeks' side panel (docs/REFERENCE.md "Draft rota helper"; it was the Draft
	// rota page): for each open job in the next 4, 8 or 12 weeks, who the helper would put on it, why,
	// and who is next. Nothing is written until a name is accepted: one job, a day, or everything
	// ticked (the page's `suggestAccept`, 12 at a time, in as many posts as it takes). It reads its own
	// plan when it opens (`/my/schedule/suggest`), so Many weeks' load never pays for it.
	import { onMount } from 'svelte';
	import { serviceWords } from '#lib/admin-info.js';
	import { plural } from '#lib/format.js';
	import { DRAFT_WEEK_CHOICES } from '#lib/rota-draft.js';
	import { toast } from '#lib/toast.svelte.js';
	import {
		Button,
		EmptyState,
		JobCell,
		Skeleton,
		Switch,
		ViewMenu
	} from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import {
		MOST_PICKS,
		acceptSuggestions,
		pickValue,
		readSuggestions,
		slotKey,
		type SuggestData,
		type SuggestSlot
	} from './suggest-post.js';

	type Job = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';

	let { weeks: first = DRAFT_WEEK_CHOICES[0] }: { weeks?: number } = $props();

	let weeks = $state<number>(DRAFT_WEEK_CHOICES.find((n) => n === first) ?? DRAFT_WEEK_CHOICES[0]);
	let data = $state.raw<SuggestData | null>(null);
	let phase = $state<'loading' | 'ready' | 'failed'>('loading');
	let turn = 0;
	// Jobs the hub took, shown as saved until the next read; ticks by `serviceId:slot`.
	let saved = $state<string[]>([]);
	let ticked = $state<Record<string, boolean>>({});
	let busy = $state('');
	let problem = $state('');

	async function load(n: number) {
		const mine = ++turn;
		phase = 'loading';
		const d = await readSuggestions(n);
		if (mine !== turn) return;
		data = d;
		saved = [];
		ticked = {};
		phase = d ? 'ready' : 'failed';
	}
	onMount(() => void load(weeks));
	function pickWeeks(v: string) {
		weeks = Number(v);
		void load(weeks);
	}

	const can = $derived(!!data?.canAccept);
	const waiting = (slots: readonly SuggestSlot[]) =>
		slots.filter((s) => s.pick && !saved.includes(slotKey(s)));
	const allWaiting = $derived(waiting((data?.helper.days ?? []).flatMap((d) => d.slots)));
	const chosen = $derived(allWaiting.filter((s) => ticked[slotKey(s)]));
	const where = (s: SuggestSlot, label: string) =>
		`${s.job}, ${s.place ? `${s.place}, ` : ''}${label}`;

	async function accept(id: string, slots: readonly SuggestSlot[]) {
		if (busy || !slots.length) return;
		busy = id;
		problem = '';
		const r = await acceptSuggestions(slots.map(pickValue));
		busy = '';
		saved = [...saved, ...r.filled];
		for (const k of r.filled) delete ticked[k];
		if (r.ok) toast.show({ message: r.message, tone: 'ok' });
		else problem = r.message;
	}
</script>

{#if phase === 'loading'}
	<Skeleton variant="rows" lines={5} label="Getting the suggestions" />
{:else if phase === 'failed' || !data}
	<p class="problem" role="alert">
		The suggestions did not come. Check your connection and try again.
	</p>
	<Button variant="secondary" onclick={() => load(weeks)}>Try again</Button>
{:else}
	<div class="bar">
		<ViewMenu
			label="Next"
			options={DRAFT_WEEK_CHOICES.map((n) => ({ value: String(n), label: `${n} weeks` }))}
			value={String(weeks)}
			onpick={pickWeeks}
		/>
	</div>
	<p class="sum">
		{data.helper.suggested} of {plural(data.helper.open, 'open job')}
		{data.helper.suggested === 1 ? 'has' : 'have'} a suggestion.
		{can && data.helper.suggested
			? 'Accept puts the name straight into the rota. Nothing is saved before that.'
			: 'Nothing is saved from here.'}
	</p>

	{#if data.helper.days.length === 0}
		<EmptyState title="Every job has a name" icon="check">
			There is nothing to suggest for the next {weeks} weeks.
		</EmptyState>
	{:else}
		{#each data.helper.days as d (d.date)}
			{@const todo = waiting(d.slots)}
			<section class="day" aria-label={d.label}>
				<div class="head">
					<h3>{d.label}</h3>
					<span class="n">{d.slots.length} open</span>
					{#if can && todo.length > 1}
						<Button
							size="sm"
							variant="secondary"
							icon="check"
							busy={busy === d.date}
							disabled={!!busy}
							onclick={() => accept(d.date, todo)}
						>
							Accept day ({todo.length})<span class="visually-hidden"> for {d.label}</span>
						</Button>
					{/if}
				</div>
				<ul class="slots">
					{#each d.slots as s (slotKey(s))}
						<li>
							{#if s.pick && can && !saved.includes(slotKey(s))}
								<Switch
									box
									word={false}
									label={`Tick ${s.pick.name} for ${where(s, d.label)}`}
									checked={ticked[slotKey(s)] ?? false}
									onchange={(v) => (ticked[slotKey(s)] = v)}
								/>
							{/if}
							<div class="what">
								<div class="job">
									<JobCell job={s.tone as Job} name={s.job} />
									<span class="svc">
										{s.place ?? `${serviceWords(s.service)}${s.note ? `, ${s.note}` : ''}`}
									</span>
								</div>
								{#if s.pick}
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
									{#if saved.includes(slotKey(s))}
										<span class="done"><Icon name="check" size={18} /> Saved</span>
									{:else if can}
										<Button
											size="sm"
											variant="secondary"
											busy={busy === slotKey(s)}
											disabled={!!busy}
											onclick={() => accept(slotKey(s), [s])}
										>
											Accept<span class="visually-hidden">
												: {s.pick.name}, {where(s, d.label)}
											</span>
										</Button>
									{/if}
								{:else}
									<span class="name gap">
										<Icon name="alert" size={18} />
										<strong>Nobody fits</strong>
									</span>
									<p class="why">{s.gap}</p>
								{/if}
							</div>
						</li>
					{/each}
				</ul>
			</section>
		{/each}
		{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
		{#if can}
			<div class="foot">
				<Button
					variant="primary"
					full
					busy={busy === 'ticked'}
					disabled={!!busy || !chosen.length}
					onclick={() => accept('ticked', chosen)}
				>
					{chosen.length ? `Accept ${chosen.length} ticked` : 'Tick names to accept them together'}
				</Button>
				{#if chosen.length > MOST_PICKS}
					<p class="fine">
						The hub takes {MOST_PICKS} at a time, so this goes in more than one post.
					</p>
				{/if}
			</div>
		{/if}
	{/if}
{/if}

<style>
	.bar {
		margin-bottom: var(--s-2);
	}
	.sum {
		margin: 0 0 var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.day {
		margin-bottom: var(--s-3);
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		min-height: var(--tap);
		padding: var(--s-1) var(--s-3);
		background: var(--sf2);
		border-radius: var(--r-xs);
	}
	.head h3 {
		margin: 0;
		font-size: var(--t-base);
	}
	.n {
		flex: 1;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.slots {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.slots li {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		padding: var(--s-3) var(--s-1);
		border-top: 1px solid var(--ln);
	}
	.slots li:first-child {
		border-top: 0;
	}
	.what {
		display: grid;
		justify-items: start;
		gap: var(--s-1);
		flex: 1;
		min-width: 0;
	}
	.svc {
		display: block;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.name {
		display: flex;
		align-items: center;
		gap: var(--s-1);
		overflow-wrap: anywhere;
	}
	.name.gap {
		color: var(--warn);
	}
	.why {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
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
	.problem {
		margin: var(--s-3) 0;
		color: var(--bad);
		font-size: var(--t-sm);
	}
	.fine {
		margin: var(--s-2) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.foot {
		position: sticky;
		/* Down over the panel's own padding, or the list shows under the button. */
		bottom: calc(-1 * var(--s-5));
		padding-block: var(--s-3) var(--s-5);
		background: var(--sf);
	}
</style>
