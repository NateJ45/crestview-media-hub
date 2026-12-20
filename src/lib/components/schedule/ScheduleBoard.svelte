<script lang="ts">
	// The Schedule as a board: one column per Sunday, as many as fit at 300px or more, paged with
	// worded Earlier and Later buttons. A column holds a card per job (grouped by service), a
	// dashed "Fill" card for a gap, and standby, learning and away at the foot. A card or the
	// column head only opens the Sunday in the page's DetailPanel; nothing is saved here.
	import { isFirstService, serviceName } from '#lib/catalog.js';
	import { untrack } from 'svelte';
	import { rise } from '#lib/motion.js';
	import { NOT_NEEDED, isCreativeSlot, type SlotKey } from '#lib/rota-types.js';
	import { orderedServiceIds } from '#lib/service-sort.js';
	import { boardSlots, isExtraSlot } from '#lib/slots.js';
	import { slotTeam } from '#lib/rota-teams.js';
	import { SLOT_INFO, cellKey, shown } from '#lib/admin-info.js';
	import type { CellEdits } from '#lib/admin-cells.svelte.js';
	import {
		Avatar,
		Badge,
		Button,
		JobCell,
		StatusChip,
		StatusMark
	} from '#lib/components/ui/index.js';
	import { fmtDay } from '#lib/admin-format.js';
	import { withReasons } from '#lib/whos-away.js';
	import { boardColumns } from './board-cols.js';

	type Job = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	type Svc = {
		id: string;
		date: string;
		special: boolean;
		note: string;
		standby: string;
		learning: string;
		away: string[];
		slots: Partial<Record<string, string>>;
	};
	type State = { status: string; who?: string };

	let {
		services,
		states,
		creative = [],
		avJobs = true,
		edits,
		onopen,
		warn = () => [],
		why = {},
		today = ''
	}: {
		/** The words worth a second look for a name on a job (slot-warnings.ts); none by default. */
		warn?: (id: string, k: SlotKey, person: string) => string[];
		/** The next Sunday's row id: the board opens there, with earlier ones behind "Earlier". */
		today?: string;
		services: Svc[];
		/** The reasons leaders may read, by row id and name. */
		why?: Record<string, Record<string, string>>;
		states: Record<string, Partial<Record<string, State>>>;
		/** Photo and Video, when the Sheet has those columns (shown as a third group). */
		creative?: SlotKey[];
		/** The six service jobs as two groups (the AV desk). The Creative desk shows Photo and Video only. */
		avJobs?: boolean;
		edits: CellEdits;
		onopen: (id: string, slot?: SlotKey) => void;
	} = $props();

	let width = $state(0);
	let start = $state(0);
	// Showing or hiding earlier Sundays keeps the next one in front.
	// Only when the first row changes: a data refresh must not move someone who has paged.
	const firstId = $derived(services[0]?.id);
	$effect.pre(() => {
		const id = today;
		void firstId;
		untrack(() => {
			const at = services.findIndex((s) => s.id === id);
			start = at > 0 ? at : 0;
		});
	});
	// Before the width is known (server render) four columns are drawn and the grid clips the
	// ones that do not fit; below 720px it is one Sunday at a time.
	const cols = $derived(boardColumns(width));
	const first = $derived(Math.min(start, Math.max(0, services.length - cols)));
	const visible = $derived(services.slice(first, first + cols));
	const last = $derived(Math.min(first + cols, services.length));
	// The date whose service times put the seats in order: one order for the whole board.
	const at = $derived((services.find((s) => s.id === today) ?? services[0])?.date);
	// This desk's seats: its own team's, extra ones included (src/lib/slots.ts).
	const keys = $derived<SlotKey[]>([
		...(avJobs ? [] : creative),
		...boardSlots(services, at).filter((k) => slotTeam(k) === (avJobs ? 'av' : 'creative')),
		...(avJobs ? creative : [])
	]);
	const groups = $derived(
		[...orderedServiceIds(true, at), 'Both services'].flatMap((service) => {
			const mine = keys.filter((k) => SLOT_INFO[k].service === service);
			return mine.length ? [{ service, keys: mine }] : [];
		})
	);
	// A date only has the extra seats it was given.
	const hasSeat = (s: Svc, k: SlotKey) => !isExtraSlot(k) || s.slots[k] !== undefined;
	// Gaps are this desk's jobs: an empty Photo or Video counts on the Creative desk only.
	const gapsIn = (s: Svc) => keys.filter((k) => s.slots[k] === '').length;
</script>

<div class="board" data-tour="schedule-board" bind:clientWidth={width}>
	<div class="pager">
		<Button
			variant="secondary"
			icon="arrow-up"
			disabled={first === 0}
			onclick={() => (start = Math.max(0, first - cols))}
		>
			Earlier
		</Button>
		<span class="adm-meta" role="status">
			{services.length === 0
				? 'No Sundays'
				: `Sundays ${first + 1} to ${last} of ${services.length}`}
		</span>
		<Button
			variant="secondary"
			disabled={last >= services.length}
			onclick={() => (start = first + cols)}
		>
			Later
		</Button>
	</div>

	<div class="cols" style:--cols={cols}>
		{#key first}
			{#each visible as s (s.id)}
				{@const gaps = gapsIn(s)}
				<section class="col" aria-label={fmtDay(s.date)} in:rise={{ y: 6, duration: 180 }}>
					<button type="button" class="head" onclick={() => onopen(s.id)}>
						<strong>{fmtDay(s.date)}</strong>
						{#if gaps > 0}<Badge tone="warn">
								{gaps}
								{gaps === 1 ? 'gap' : 'gaps'}
							</Badge>{:else}<Badge tone="ok">All filled</Badge>{/if}
						{#if s.special}<span class="adm-meta">
								Special service{s.note ? `: ${s.note}` : ''}
							</span>{/if}
					</button>
					{#each groups as g (g.service)}
						<!-- An added service's heading only on a date that has a seat of it. -->
						<!-- A special service is named in the column's head; its seats' service is not its name. -->
						{#if !s.special && (isFirstService(g.service) || g.service === 'Both services' || g.keys.some( (k) => hasSeat(s, k) ))}
							<h3>
								<Badge
									tone={g.service === 'Traditional'
										? 'svcT'
										: g.service === 'Contemporary'
											? 'svcC'
											: 'info'}
								>
									{serviceName(g.service, s.date)}
								</Badge>
							</h3>
						{/if}
						{#each g.keys.filter((k) => hasSeat(s, k)) as k (k)}
							{@const key = cellKey.slot(s.id, k)}
							{@const v = edits.value(key, s.slots[k] ?? '')}
							{@const st = states[s.id]?.[k]}
							<button
								type="button"
								class="card"
								class:gap={v === '' && !isCreativeSlot(k)}
								onclick={() => onopen(s.id, k)}
							>
								<JobCell job={SLOT_INFO[k].tone as Job} name={SLOT_INFO[k].job} />
								{#if v === ''}
									<span class="fill">{isCreativeSlot(k) ? 'Add' : 'Fill'}</span>
								{:else}
									<span class="who">
										{#if v !== NOT_NEEDED}<Avatar name={v} size={32} />{/if}
										<strong class:muted={v === NOT_NEEDED}>{shown(v)}</strong>
									</span>
									{#if key in edits.drafts && edits.drafts[key] !== edits.expected(key, s.slots[k] ?? '')}
										<span class="adm-meta">Not saved yet</span>
									{:else if st?.status === 'confirmed'}
										<StatusMark>Confirmed</StatusMark>
									{:else if st?.status === 'cant'}
										<StatusMark tone="bad">{st.who} can't make it</StatusMark>
									{/if}
									{#each warn(s.id, k, v) as word (word)}
										<StatusChip label={word} state="state-check" />
									{/each}
								{/if}
							</button>
						{/each}
					{/each}
					<dl class="foot">
						<dt>Standby</dt>
						<dd>{s.standby || 'Nobody'}</dd>
						<dt>Learning</dt>
						<dd>{s.learning || 'Nobody'}</dd>
						<dt>Away</dt>
						<dd>{s.away.length ? withReasons(s.away, why[s.id]) : 'Nobody'}</dd>
					</dl>
				</section>
			{/each}
		{/key}
	</div>
</div>

<style>
	.board {
		display: block;
		inline-size: 100%;
		min-width: 0;
	}
	.pager {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		margin-bottom: var(--s-3);
	}
	.cols {
		display: grid;
		grid-template-columns: repeat(var(--cols, 4), minmax(0, 1fr));
		gap: var(--s-4);
		align-items: start;
	}
	@media (max-width: 719.98px) {
		.cols {
			grid-template-columns: minmax(0, 1fr);
		}
		.col:nth-child(n + 2) {
			display: none;
		}
	}
	.col {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		padding: var(--s-3);
		border-radius: var(--r-lg);
		background: var(--sf2);
		min-width: 0;
	}
	.col h3 {
		margin: var(--s-2) 0 0;
	}
	button {
		font: inherit;
		color: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	button:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	button:active {
		transform: scale(0.99);
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		min-height: var(--tap);
		padding: var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
	}
	.card {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		padding: var(--s-3) var(--s-4);
		border: 0;
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	.card.gap {
		border: 2px dashed var(--warn);
		background: var(--warnbg);
		box-shadow: none;
	}
	.who {
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
	.muted {
		color: var(--ink3);
		font-weight: var(--w-medium);
	}
	.fill {
		align-self: flex-start;
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding: 0 var(--s-5);
		border-radius: var(--r-btn);
		background: var(--acc);
		color: var(--sf);
		font-weight: var(--w-bold);
	}
	@media (hover: hover) {
		.card:hover,
		.head:hover {
			background: var(--accbg);
		}
	}
	.foot {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--s-1) var(--s-3);
		margin: var(--s-2) 0 0;
		padding: var(--s-3) var(--s-2) 0;
		border-top: 1px solid var(--ln2);
	}
	.foot dt {
		color: var(--ink2);
	}
	.foot dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	@media (prefers-reduced-motion: reduce) {
		button {
			transition: none;
		}
		button:active {
			transform: none;
		}
	}
</style>
