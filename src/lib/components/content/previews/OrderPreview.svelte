<script lang="ts">
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	// The usual order as the team's cue grid draws it: the same CueTile, kind icon and word,
	// section colour and number, with the cue tag for the first job. Built from the rows being
	// edited; a row with no title yet or an archived row is left out, as readers never see it.
	import { CueTile } from '#lib/components/ui/index.js';
	import { KINDS, kindLabel, numbered, type ItemKind } from '#lib/content/order.js';
	import {
		JOB_ICON,
		JOB_NAMES,
		KIND_ICON,
		itemIcon,
		sectionChips,
		sectionOf
	} from '#lib/cue-grid.js';
	import { cueKey, type OrderRow } from '#lib/order-doc.js';
	import type { JobTone, ServiceName } from '#lib/team.js';

	let {
		rows,
		jobs,
		service,
		limit = 8
	}: { rows: OrderRow[]; jobs: JobTone[]; service: ServiceName; limit?: number } = $props();

	type Section = {
		title: string;
		items: { id: string; title: string; kind: ItemKind; cues: Record<string, string> }[];
	};

	const job = $derived(jobs[0]);
	const items = $derived.by(() => {
		const sections: Section[] = [];
		for (const r of rows) {
			const title = String(r.title ?? '').trim();
			if (r.archived || !title) continue;
			const kind = KINDS.some((k) => k.key === r.kind) ? (r.kind as ItemKind) : 'talk';
			const section = String(r.section ?? '').trim() || 'Service';
			const cues = Object.fromEntries(jobs.map((j) => [j, String(r[cueKey(j)] ?? '').trim()]));
			const last = sections[sections.length - 1];
			const item = { id: r.id, title, kind, cues };
			if (last && last.title === section) last.items.push(item);
			else sections.push({ title: section, items: [item] });
		}
		return numbered({ service, jobs, sections } as unknown as Parameters<typeof numbered>[0]);
	});
	const chips = $derived(sectionChips(items));
</script>

{#if !items.length}
	<EmptyState variant="line" title="Nothing to show yet. Give an item a title." />
{:else}
	<ul class="cells" role="list">
		{#each items.slice(0, limit) as i, idx (i.id)}
			{@const cue = i.cues[job]}
			<li>
				<CueTile
					as="div"
					color="var(--k-{i.kind})"
					icon={KIND_ICON[i.kind]}
					picture={itemIcon(i.title, i.kind)}
					label={kindLabel(i.kind)}
					num={i.n}
					group="var(--sec-{chips[sectionOf(chips, idx)].tone})"
					tag={cue ? `Cue for ${JOB_NAMES[job]}` : undefined}
					tagIcon={cue ? JOB_ICON[job] : undefined}
					tagColor="var(--{job})"
					tagCompact
				>
					<span class="t-title" class:long={i.title.length > 22}>{i.title}</span>
				</CueTile>
			</li>
		{/each}
	</ul>
	{#if items.length > limit}<p class="more">and {items.length - limit} more items</p>{/if}
{/if}

<style>
	.cells {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
		grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
		grid-auto-rows: minmax(7rem, auto);
	}
	.cells li {
		display: grid;
		min-width: 0;
	}
	.t-title {
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		overflow: hidden;
		overflow-wrap: break-word;
	}
	.t-title.long {
		font-size: var(--t-base);
	}
	.more {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
