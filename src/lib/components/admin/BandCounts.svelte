<script lang="ts">
	// The band's part of a sheet in Rota setup (DESIGN.md "Rota setup"): how many of each Worship
	// job a service usually needs, whether a seat is only nice to have, and the usual call time and
	// rehearsal words. Each value posts with what the sheet showed, so only a change is saved.
	import { CountStepper, Field, Hidden } from '#lib/components/ui/index.js';
	import { expand } from '#lib/motion.js';
	import type { BandJob } from '#lib/catalog.js';

	type Words = { callTime: string; rehearsal: string };

	let {
		jobs,
		counts = $bindable(),
		optional = $bindable(),
		words = $bindable(),
		was,
		mine
	}: {
		jobs: BandJob[];
		counts: Record<string, number>;
		optional: Record<string, boolean>;
		words: Words;
		/** What the sheet showed when it opened. */
		was: { counts: Record<string, number>; optional: Record<string, boolean>; words: Words };
		/** Whether this person changes them (`jobs.worship`). */
		mine: boolean;
	} = $props();
</script>

{#each jobs as j (j.key)}
	<div>
		<div class="row">
			<span>{j.name}</span>
			{#if mine}
				<CountStepper
					label="{j.name} needed"
					name="need_worship_{j.key}"
					max={8}
					zero="Not on this one"
					bind:value={counts[j.key]}
				/>
				<Hidden fields={{ [`was_worship_${j.key}`]: String(was.counts[j.key]) }} />
			{:else}
				<span>{counts[j.key] || 'Not on this one'}</span>
			{/if}
		</div>
		{#if mine}
			<Hidden fields={{ [`was_optional_${j.key}`]: was.optional[j.key] ? '1' : '0' }} />
			{#if counts[j.key] > 0}
				<div transition:expand>
					<Field
						type="checkbox"
						id="opt-{j.key}"
						name="optional_{j.key}"
						label="{j.name} is nice to have"
						bind:checked={optional[j.key]}
					/>
				</div>
			{:else if optional[j.key]}
				<Hidden fields={{ [`optional_${j.key}`]: 'on' }} />
			{/if}
		{/if}
	</div>
{:else}
	<p class="quiet">No jobs yet.</p>
{/each}
{#if mine}
	<Hidden
		fields={{ expected_callTime: was.words.callTime, expected_rehearsal: was.words.rehearsal }}
	/>
	<Field
		id="band-call"
		name="callTime"
		label="Usual call time"
		bind:value={words.callTime}
		max={60}
		optional
	/>
	<Field
		type="textarea"
		id="band-rehearsal"
		name="rehearsal"
		label="Usual rehearsal"
		bind:value={words.rehearsal}
		rows={2}
		max={200}
		optional
	/>
{/if}

<style>
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-4);
		min-height: var(--icon-btn);
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
