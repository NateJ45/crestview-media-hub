<script lang="ts">
	// What a one-tap page is about, as ruled rows: the label quiet, the answer in ink. The jobs, when
	// given, come first with their own mark and colour. The receipt of the sign-up form
	// (site/Receipt.svelte) reads the same way.
	import { JobCell } from '#lib/components/ui/index.js';
	import type { JobTone } from '#lib/team.js';

	let {
		jobs = [],
		rows = []
	}: {
		jobs?: { slot: string; role: string; tone: JobTone }[];
		rows?: readonly (readonly [label: string, value: string])[];
	} = $props();
</script>

<dl class="facts">
	{#if jobs.length}
		<div>
			<dt>{jobs.length > 1 ? 'Your jobs' : 'Your job'}</dt>
			<dd class="jobs">
				{#each jobs as j (j.slot)}<JobCell job={j.tone} name={j.role} />{/each}
			</dd>
		</div>
	{/if}
	{#each rows as [label, value] (label)}
		<div>
			<dt>{label}</dt>
			<dd>{value}</dd>
		</div>
	{/each}
</dl>

<style>
	.facts {
		margin: 0;
		border-top: 1px solid var(--pub-rule);
	}
	.facts > div {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-1) var(--s-4);
		padding-block: var(--s-3);
		border-bottom: 1px solid var(--pub-rule);
	}
	dt {
		color: var(--ink2);
	}
	dd {
		margin: 0;
		min-width: 0;
		font-weight: var(--w-semi);
		text-align: right;
		text-wrap: balance;
		overflow-wrap: anywhere;
	}
	.jobs {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-3);
		justify-content: flex-end;
	}
	.jobs :global(.jc) {
		inline-size: auto;
	}
</style>
