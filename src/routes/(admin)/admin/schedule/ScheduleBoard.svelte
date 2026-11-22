<script lang="ts">
	// The Schedule as a board: one column per Sunday, as many as fit at 300px or more, paged with
	// worded Earlier and Later buttons. A column holds a card per job (grouped by service), a
	// dashed "Fill" card for a gap, and standby, learning and away at the foot. A card or the
	// column head only opens the Sunday in the page's DetailPanel; nothing is saved here.
	import { rise } from '#lib/motion.js';
	import { SLOT_KEYS, NOT_NEEDED } from '#lib/rota-types.js';
	import { SLOT_INFO, cellKey, shown } from '#lib/admin-info.js';
	import type { CellEdits } from '#lib/admin-cells.svelte.js';
	import { Avatar, Badge, Button, JobCell, StatusMark } from '#lib/components/ui/index.js';
	import { fmtDay } from '../format.js';

	type Job = 'sound' | 'pp' | 'stream' | 'cam';
	type Svc = {
		id: string;
		date: string;
		special: boolean;
		note: string;
		standby: string;
		learning: string;
		away: string[];
		slots: Record<string, string>;
	};
	type State = { status: string; who?: string };

	let {
		services,
		states,
		edits,
		onopen
	}: {
		services: Svc[];
		states: Record<string, Partial<Record<string, State>>>;
		edits: CellEdits;
		onopen: (id: string) => void;
	} = $props();

	const GAP = 16;
	const MIN = 300;
	let width = $state(0);
	let start = $state(0);
	// Before the width is known (server render) four columns are drawn and the grid clips the
	// ones that do not fit; below 720px it is one Sunday at a time.
	const cols = $derived(
		width === 0 ? 4 : width < 720 ? 1 : Math.max(1, Math.floor((width + GAP) / (MIN + GAP)))
	);
	const first = $derived(Math.min(start, Math.max(0, services.length - cols)));
	const visible = $derived(services.slice(first, first + cols));
	const last = $derived(Math.min(first + cols, services.length));
	const groups = (['Traditional', 'Contemporary'] as const).map((service) => ({
		service,
		keys: SLOT_KEYS.filter((k) => SLOT_INFO[k].service === service)
	}));
	const gapsIn = (s: Svc) => SLOT_KEYS.filter((k) => s.slots[k] === '').length;
</script>

<div class="board">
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

	<div class="cols" bind:clientWidth={width} style:--cols={cols}>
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
						<h3><Badge tone={g.service === 'Traditional' ? 'svcT' : 'svcC'}>{g.service}</Badge></h3>
						{#each g.keys as k (k)}
							{@const key = cellKey.slot(s.id, k)}
							{@const v = edits.value(key, s.slots[k])}
							{@const st = states[s.id]?.[k]}
							<button type="button" class="card" class:gap={v === ''} onclick={() => onopen(s.id)}>
								<JobCell job={SLOT_INFO[k].tone as Job} name={SLOT_INFO[k].job} />
								{#if v === ''}
									<span class="fill">Fill</span>
								{:else}
									<span class="who">
										{#if v !== NOT_NEEDED}<Avatar name={v} size={32} />{/if}
										<strong class:muted={v === NOT_NEEDED}>{shown(v)}</strong>
									</span>
									{#if key in edits.drafts && edits.drafts[key] !== edits.expected(key, s.slots[k])}
										<span class="adm-meta">Not saved yet</span>
									{:else if st?.status === 'confirmed'}
										<StatusMark>Confirmed</StatusMark>
									{:else if st?.status === 'not-yet'}
										<StatusMark tone="neutral">Not yet</StatusMark>
									{:else if st}
										<StatusMark tone="bad">{st.who} can't make it</StatusMark>
									{/if}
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
						<dd>{s.away.length ? s.away.join(', ') : 'Nobody'}</dd>
					</dl>
				</section>
			{/each}
		{/key}
	</div>
</div>

<style>
	.board {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
	}
	.pager {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.cols {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
		grid-template-rows: 1fr;
		grid-auto-rows: 0;
		gap: 16px;
		overflow: hidden;
		align-items: start;
	}
	@media (max-width: 719px) {
		.cols {
			grid-template-columns: minmax(0, 1fr);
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
		font-weight: 500;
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
		font-weight: 700;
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
