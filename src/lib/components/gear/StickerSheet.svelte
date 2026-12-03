<script lang="ts">
	// Gear stickers: name, room and a QR code that holds only the hub's address for the item.
	// On screen they are cards; on paper they sit on US Letter label sheets, either 10 to a
	// sheet (4 x 2 in, the Avery 5163 size) or 30 (2 5/8 x 1 in, the Avery 5160 size).
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
	import { Button, Card, EmptyState, Field } from '#lib/components/ui/index.js';

	export interface Sticker {
		id: string;
		name: string;
		room: string;
		url: string;
		size: number;
		path: string;
	}

	let { stickers }: { stickers: Sticker[] } = $props();

	let layout = $state<'large' | 'small'>('large');
	let room = $state('');

	const rooms = $derived([...new Set(stickers.map((s) => s.room).filter(Boolean))].sort());
	const shown = $derived(stickers.filter((s) => !room || s.room === room));
	const perPage = $derived(layout === 'large' ? 10 : 30);
	const pages = $derived(
		Array.from({ length: Math.ceil(shown.length / perPage) }, (_, i) =>
			shown.slice(i * perPage, (i + 1) * perPage)
		)
	);
	const code = (url: string) => url.replace(/^https?:\/\/[^/]+/, '');
</script>

<div class="controls">
	<fieldset>
		<legend>Label sheet</legend>
		<ChoiceChip
			type="radio"
			name="label-size"
			value="large"
			label="10 to a page (4 x 2 in)"
			checked={layout === 'large'}
			onchange={() => (layout = 'large')}
		/>
		<ChoiceChip
			type="radio"
			name="label-size"
			value="small"
			label="30 to a page (2⅝ x 1 in)"
			checked={layout === 'small'}
			onchange={() => (layout = 'small')}
		/>
	</fieldset>
	{#if rooms.length > 1}
		<div class="room">
			<Field
				label="Room"
				id="sticker-room"
				type="select"
				options={[{ value: '', label: 'All rooms' }, ...rooms.map((r) => ({ value: r, label: r }))]}
				bind:value={room}
			/>
		</div>
	{/if}
	<Button type="button" icon="print" disabled={!shown.length} onclick={() => window.print()}>
		Print {shown.length}
		{shown.length === 1 ? 'sticker' : 'stickers'}
	</Button>
</div>
<p class="how">
	Print at actual size (100%), with headers and footers off. Try one on plain paper first and hold
	it up to a label sheet. Scanning needs a sign-in. If the hub's address ever changes, keep the old
	one working or print these again.
</p>

{#if !shown.length}
	<Card><EmptyState title="No gear to label yet" icon="print" /></Card>
{:else}
	<div class="sheets {layout}">
		{#each pages as page, p (p)}
			<ul class="sheet" aria-label="Sheet {p + 1} of {pages.length}">
				{#each page as s (s.id)}
					<li class="label">
						<svg
							viewBox="0 0 {s.size} {s.size}"
							shape-rendering="crispEdges"
							role="img"
							aria-label="QR code for {s.name}"
							data-url={s.url}
						>
							<rect width={s.size} height={s.size} fill="#ffffff" />
							<path d={s.path} fill="#000000" />
						</svg>
						<span class="words">
							<strong>{s.name}</strong>
							<span>{s.room}</span>
							<span class="code">{code(s.url)}</span>
						</span>
					</li>
				{/each}
			</ul>
		{/each}
	</div>
{/if}

<style>
	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--s-4);
	}
	fieldset {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		margin-bottom: var(--s-2);
		font-weight: var(--w-semi);
	}
	.room {
		min-width: 12rem;
	}
	.how {
		margin: 0;
		max-width: 80ch;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.sheets {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
		min-width: 0;
	}
	.sheet {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* A sticker is paper: black on white in both themes. */
	.label {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--white);
		color: var(--black);
		box-shadow: var(--ring-firm);
	}
	svg {
		flex: none;
		width: 6rem;
		height: 6rem;
	}
	.words {
		display: flex;
		flex-direction: column;
		min-width: 0;
		overflow-wrap: anywhere;
		line-height: var(--lh-head);
		font-size: var(--t-sm);
	}
	.code {
		font-family: ui-monospace, monospace;
		font-size: var(--t-xs);
	}

	@page {
		size: letter;
		margin: 0;
	}
	@media print {
		.controls,
		.how {
			display: none;
		}
		.sheets {
			gap: 0;
		}
		.sheet {
			box-sizing: border-box;
			width: 8.5in;
			height: 11in;
			align-content: start;
			break-after: page;
			overflow: hidden;
		}
		.sheet:last-child {
			break-after: auto;
		}
		.label {
			box-sizing: border-box;
			overflow: hidden;
			border-radius: 0;
			box-shadow: none;
		}
		.large .sheet {
			grid-template-columns: repeat(2, 4in);
			grid-auto-rows: 2in;
			gap: 0 0.1875in;
			padding: 0.5in 0.15625in 0;
		}
		.large .label {
			gap: 0.15in;
			padding: 0.15in 0.2in;
			font-size: 13pt;
		}
		.large svg {
			width: 1.6in;
			height: 1.6in;
		}
		.large .code {
			font-size: 10pt;
		}
		.small .sheet {
			grid-template-columns: repeat(3, 2.625in);
			grid-auto-rows: 1in;
			gap: 0 0.125in;
			padding: 0.5in 0.1875in 0;
		}
		.small .label {
			gap: 0.08in;
			padding: 0.04in 0.08in;
			font-size: 8pt;
		}
		.small svg {
			width: 0.9in;
			height: 0.9in;
		}
		.small .code {
			font-size: 7pt;
		}
	}
</style>
