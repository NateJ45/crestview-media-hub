<script lang="ts">
	// The "Open reports" card body on Chat oversight (team chat step 4): the rooms with an open
	// report and how many, then two quiet notes: reports are decided on Today, and what "May read"
	// means. Counts per room only; who reported stays in the Needs you decision.
	import type { OversightRoom } from '#lib/server/chat.js';
	import Badge from '../ui/Badge.svelte';

	let { rooms, minorsIn }: { rooms: OversightRoom[]; minorsIn: boolean } = $props();

	const reported = $derived(rooms.filter((r) => r.reports > 0));
	const n = (v: number) => `${v} ${v === 1 ? 'report' : 'reports'}`;
</script>

{#if reported.length}
	<ul class="rep">
		{#each reported as r (r.id)}
			<li>
				<a href={r.href}>{r.title}</a>
				<Badge tone="warn">{n(r.reports)}</Badge>
			</li>
		{/each}
	</ul>
{:else}
	<p class="quiet">Nothing has been reported. When someone reports a message it shows here.</p>
{/if}
<p class="note">
	Each report is a Needs you row on Today: hide the message, keep it, or open the room. Only leaders
	see who sent a report.
</p>
<p class="note">
	{#if minorsIn}
		"May read" marks a room someone under 18 could read. It never says who.
	{:else}
		Under-18s are not in chat while their setting is off.
	{/if}
</p>

<style>
	.rep {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.rep li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		min-block-size: var(--tap);
		border-block-end: 1px solid var(--ln);
	}
	.rep a {
		color: var(--ink);
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	p {
		margin: 0;
	}
	.quiet {
		color: var(--ink2);
	}
	.note {
		margin-block-start: var(--s-3);
		font-size: var(--t-sm);
		color: var(--ink3);
	}
</style>
