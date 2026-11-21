<script lang="ts">
	import { SLOT_INFO } from '#lib/admin-info.js';
	import { reveal, vtName } from '#lib/motion.js';
	import {
		Badge,
		Button,
		Card,
		EmptyState,
		ListRow,
		SectionHeader,
		StatTile
	} from '#lib/components/ui/index.js';
	import AdminHeader from './AdminHeader.svelte';
	import { dateParts, fmtAgo, fmtDay } from './format.js';
	import type { PageProps } from './$types';

	type Tone = 'sound' | 'pp' | 'stream' | 'cam';

	let { data }: PageProps = $props();

	const unfillable = $derived(
		data.weeks.reduce((n, w) => n + w.slots.filter((s) => s.candidates.length === 0).length, 0)
	);
	const now = Date.now();
</script>

<AdminHeader>
	{#snippet actions()}
		<Button href="/admin/schedule" icon="calendar">Open the Schedule</Button>
	{/snippet}
</AdminHeader>

<div class="adm-gap">
	<div class="grid-stats">
		<StatTile
			label="Open slots"
			value={data.openCount}
			tone={data.openCount > 0 ? 'warn' : 'ok'}
			hint={data.openCount > 0 ? 'In the next 8 weeks' : 'All filled for 8 weeks'}
			href="/admin/schedule"
		/>
		<StatTile
			label="Sundays with a gap"
			value={data.weeks.length}
			tone={data.weeks.length > 0 ? 'warn' : 'ok'}
			hint={unfillable > 0 ? `${unfillable} with nobody free` : 'Someone could fill each'}
		/>
		<StatTile
			label="On the rota"
			value={data.onRotaCount}
			tone="sky"
			hint="From the Roster tab"
			href="/admin/roster"
		/>
		<StatTile label="Using the hub" value={data.signIns.length} hint="Signed in at least once" />
	</div>

	<div class="grid-main">
		<Card pad="flush" label="Open slots">
			<div class="head">
				<SectionHeader
					title="Where the gaps are"
					count={data.openCount}
					lede="The next eight weeks. Names are people trained on that job, free that Sunday and happy with that service, the standby first."
					id="gaps"
				/>
			</div>
			{#if data.weeks.length === 0}
				<div class="empty">
					<EmptyState title="Every job is filled for the next eight weeks" icon="calendar">
						New gaps show up here the moment someone says they can't make it.
					</EmptyState>
				</div>
			{:else}
				<ol class="weeks" aria-labelledby="gaps">
					{#each data.weeks as w, i (w.date)}
						{@const d = dateParts(w.date)}
						<li class="week" use:reveal={{ index: i }}>
							<span
								class="adm-date warn"
								style:view-transition-name={vtName('week', w.date)}
								aria-hidden="true"
							>
								<small>{d.month}</small><strong>{d.day}</strong>
							</span>
							<div class="week-body">
								<div class="week-head">
									<h3>{fmtDay(w.date)}</h3>
									{#if w.slots.some((s) => s.special)}<Badge tone="info">
											Special service
										</Badge>{/if}
									<span class="adm-meta">
										{w.slots.length}
										{w.slots.length === 1 ? 'gap' : 'gaps'}
									</span>
								</div>
								<ul class="gaps">
									{#each w.slots as s (`${s.id}:${s.slot}`)}
										{@const info = SLOT_INFO[s.slot]}
										<li class="gap">
											<span class="what">
												<Badge tone={info.tone as Tone} dot>{info.job}</Badge>
												<Badge tone={info.service === 'Traditional' ? 'svcT' : 'svcC'}>
													{info.service}
												</Badge>
											</span>
											{#if s.candidates.length === 0}
												<span class="none">
													Nobody free and trained. Ask around, or train someone.
												</span>
											{:else}
												<span class="who">
													<span class="could">Could fill</span>
													{#each s.candidates as c (c.name)}
														<span class="cand" class:first={c.standby}>
															{c.name}{#if c.standby}<span class="tag">
																	standby
																</span>{:else if c.backup}<span class="tag">backup</span>{/if}
														</span>
													{/each}
												</span>
											{/if}
										</li>
									{/each}
								</ul>
							</div>
							<a class="fill" href="/admin/schedule#week-{w.date}">
								Fill<span class="visually-hidden"> {fmtDay(w.date)} in the Schedule</span>
							</a>
						</li>
					{/each}
				</ol>
			{/if}
		</Card>

		<div class="stack side">
			<Card pad="flush" label="Who has signed in">
				<div class="head">
					<SectionHeader title="Who has signed in" level={3} count={data.signIns.length} id="who" />
				</div>
				{#if data.signIns.length === 0}
					<div class="empty">
						<EmptyState title="Nobody has signed in yet" icon="user">
							People sign in with the email on their Roster row.
						</EmptyState>
					</div>
				{:else}
					<ul class="ui-list" aria-labelledby="who">
						{#each data.signIns as s (s.rota)}
							<ListRow title={s.rota} meta={fmtAgo(s.lastSeen, now)}>
								{#snippet leading()}
									<span class="adm-avatar" aria-hidden="true">{s.rota.slice(0, 1)}</span>
								{/snippet}
							</ListRow>
						{/each}
					</ul>
				{/if}
			</Card>
			<Card tone="tint">
				<h3 class="tip-title">Filling a gap</h3>
				<p class="tip">
					Ask the person first, then pick their name in the Schedule and press Save. It goes
					straight into the rota Sheet and they see it on their My Sundays page.
				</p>
			</Card>
		</div>
	</div>
</div>

<style>
	.head {
		padding: var(--s-5) var(--s-5) var(--s-3);
	}
	.empty {
		padding: 0 var(--s-5) var(--s-5);
	}
	.weeks {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.week {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--s-3) var(--s-4);
		align-items: start;
		padding: var(--s-4) var(--s-5);
		border-top: 1px solid var(--ln);
	}
	.week-body {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
	}
	.week-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		min-height: 56px;
	}
	.week-head h3 {
		font-size: var(--t-md);
		line-height: 1.3;
	}
	.gaps {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.gap {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
	}
	.what {
		display: inline-flex;
		flex-wrap: wrap;
		gap: var(--s-1);
	}
	.who {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	.could {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.cand {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: 32px;
		padding: 0 var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--ink);
	}
	.cand.first {
		background: var(--skybg);
	}
	.tag {
		color: var(--ink3);
		font-weight: 500;
	}
	.none {
		color: var(--warn);
		font-size: var(--t-sm);
		font-weight: 600;
	}
	.fill {
		grid-column: 2;
		justify-self: start;
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		padding: 0 var(--s-4);
		border-radius: var(--r-pill);
		border: 2px solid var(--ln2);
		color: var(--acc);
		font-weight: 700;
		font-size: var(--t-sm);
		text-decoration: none;
		transition:
			border-color var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.fill:hover {
			border-color: var(--acc);
		}
	}
	.fill:active {
		transform: scale(0.97);
	}
	.fill:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	@media (min-width: 640px) {
		.week {
			grid-template-columns: auto minmax(0, 1fr) auto;
		}
		.fill {
			grid-column: 3;
			grid-row: 1;
			align-self: center;
		}
	}
	.side {
		gap: var(--s-4);
	}
	.tip-title {
		font-size: var(--t-md);
		margin-bottom: var(--s-2);
	}
	.tip {
		color: var(--ink2);
	}
	@media (prefers-reduced-motion: reduce) {
		.fill {
			transition: none;
		}
		.fill:active {
			transform: none;
		}
	}
</style>
