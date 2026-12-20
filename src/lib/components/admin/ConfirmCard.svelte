<script lang="ts">
	// "Who has confirmed" on the coordinators' overview: the next service day as three short
	// rows (Not yet, Confirmed, Can't make it), each a count and the names with their job. Read
	// only: people say "I'll be there" on My Sundays and nothing is sent from here.
	import { SLOT_INFO } from '#lib/admin-info.js';
	import { listFlip } from '#lib/motion.js';
	import { Card, Ring, StatusMark } from '#lib/components/ui/index.js';
	import type { ConfirmCard } from '#lib/server/admin-data.js';

	let {
		card,
		day,
		class: extra = ''
	}: { card: ConfirmCard; day: string; class?: string } = $props();

	const jobs = (slots: ConfirmCard['notYet'][number]['slots']) =>
		[...new Set(slots.map((k) => SLOT_INFO[k].job))].join(', ');
	const rows = $derived([
		{
			key: 'not',
			label: 'Not yet',
			tone: 'neutral' as const,
			people: card.notYet.map((p) => ({ id: p.person, name: p.person, job: jobs(p.slots) })),
			none: card.total ? 'Everyone has answered.' : 'Nobody has a job that day yet.'
		},
		{
			key: 'yes',
			label: 'Confirmed',
			tone: 'ok' as const,
			people: card.confirmed.map((p) => ({ id: p.person, name: p.person, job: jobs(p.slots) })),
			none: 'Nobody yet.'
		},
		{
			key: 'cant',
			label: "Can't make it",
			tone: 'bad' as const,
			people: card.cant.map((p) => ({
				id: p.person + p.slot,
				name: p.person,
				job: SLOT_INFO[p.slot].job
			})),
			none: 'Nobody has said so.'
		}
	]);
</script>

<Card
	tour="who-confirmed"
	class={extra}
	sem="confirm"
	title="Who has confirmed"
	titleId="conf"
	figure={card.date ? `${card.confirmed.length} of ${card.total}` : undefined}
	figureTone={card.total > 0 && card.notYet.length === 0 ? 'ok' : 'default'}
	pad="flush"
>
	{#if !card.date}
		<p class="day">No Sundays in the rota copy yet.</p>
	{:else}
		<div class="top">
			<Ring
				value={card.confirmed.length}
				max={card.total}
				label="People who have said they will be there"
				unit="confirmed"
				size={64}
			/>
			<p class="day">{day}. People say "I'll be there" on My Schedule.</p>
		</div>
		<dl>
			{#each rows as r (r.key)}
				<div class="row">
					<dt>
						<StatusMark tone={r.tone}>{r.label} <strong>{r.people.length}</strong></StatusMark>
					</dt>
					<dd>
						{#if r.people.length}
							<ul>
								{#each r.people as p (p.id)}
									<li animate:listFlip>{p.name} <span class="job">{p.job}</span></li>
								{/each}
							</ul>
						{:else}
							<span class="none">{r.none}</span>
						{/if}
					</dd>
				</div>
			{/each}
		</dl>
	{/if}
</Card>

<style>
	.top {
		display: flex;
		align-items: center;
		gap: var(--s-4);
		padding: var(--s-3) var(--s-5) 0;
	}
	.day {
		margin: 0;
		padding: var(--s-3) var(--s-5) 0;
		color: var(--ink2);
	}
	.top .day {
		padding: 0;
	}
	dl {
		margin: 0;
		padding: var(--s-2) var(--s-5) var(--s-4);
	}
	.row {
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
		padding-block: var(--s-2);
	}
	.row + .row {
		border-top: 1px solid var(--ln);
	}
	dd {
		margin: 0;
		padding-left: calc(var(--s-4) + var(--s-2));
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-h) var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.job,
	.none {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
</style>
