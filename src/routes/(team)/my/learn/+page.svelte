<script lang="ts">
	// Your learning path for one job at a time: a chip per job, how far along you are, then
	// the steps with the next one lifted. You tick guides and videos; Sunday steps are signed off.
	import { enhance } from '$app/forms';
	import { BlockBody } from '#lib/editor/index.js';
	import PathSteps from '#lib/components/training/PathSteps.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { Badge, Button, PageHeader, ProgressBar } from '#lib/components/ui/index.js';
	import { STEP_INFO } from '#lib/training-paths.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let job = $state('');
	$effect.pre(() => {
		if (!job) job = data.job;
	});
	const path = $derived(data.paths.find((p) => p.job === job) ?? data.paths[0]);
	const guideTitle = (slug: string) =>
		data.guides.find((g) => g.slug === slug)?.title ?? 'the guide';
	let busy = $state<string | null>(null);
	type Tone = 'sound' | 'pp' | 'stream' | 'cam';
	const levelTone = (l: string) => (l === 'Trained' ? 'ok' : l === 'Training' ? 'info' : 'neutral');
</script>

<Seo title="Learning" noindex />

<div class="page-wrap">
	<PageHeader
		title="Learning"
		lede="One job at a time, in small steps. Tick the guides and videos as you go; a coordinator signs off the Sundays."
	/>

	<div class="jobs" role="group" aria-label="Which job">
		{#each data.paths as p (p.job)}
			<button
				type="button"
				class="chip"
				class:on={p.job === job}
				aria-pressed={p.job === job}
				style:--job={`var(--${p.tone})`}
				onclick={() => (job = p.job)}
			>
				<span class="dot" aria-hidden="true"></span>{p.label}
				<span class="count">{p.done} of {p.total}</span>
			</button>
		{/each}
	</div>

	{#if form?.message}
		<p class={form.ok ? 'note-good' : 'note-bad'} role="status">{form.message}</p>
	{/if}

	<section class="lead" aria-labelledby="path-title">
		<h2 id="path-title" class="ptitle">{path.title}</h2>
		<p class="lvl">
			The Training tab says:
			<Badge tone={levelTone(path.level)}>{path.level || 'Not filled in yet'}</Badge>
		</p>
		<ProgressBar
			value={path.done}
			max={path.total}
			label="Steps done"
			tone={path.tone as Tone}
			status={path.done === path.total && path.total > 0 ? 'All done' : undefined}
			statusTone="ok"
		/>
		{#if data.intros[path.job]?.blocks?.length}
			<div class="intro">
				<BlockBody doc={data.intros[path.job]} pageKey={`path-${path.job}`} />
			</div>
		{/if}
	</section>

	<PathSteps steps={path.steps} nextId={path.nextId} tone={path.tone} {guideTitle}>
		{#snippet action(s)}
			{#if STEP_INFO[s.kind].who === 'self'}
				<form
					method="POST"
					action="?/tick"
					use:enhance={() => {
						busy = s.id;
						return async ({ update }) => {
							await update({ reset: false });
							busy = null;
						};
					}}
				>
					<input type="hidden" name="job" value={path.job} />
					<input type="hidden" name="step" value={s.id} />
					<input type="hidden" name="done" value={s.mark ? '0' : '1'} />
					{#if s.mark}
						<Button type="submit" variant="quiet" disabled={busy === s.id}>
							Take the tick off
						</Button>
					{:else}
						<Button type="submit" variant="secondary" icon="check" disabled={busy === s.id}>
							I've done this
						</Button>
					{/if}
				</form>
			{/if}
		{/snippet}
	</PathSteps>
</div>

<style>
	.jobs {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin: var(--s-4) 0;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 52px;
		padding: 0 var(--s-4);
		border-radius: var(--r-pill);
		border: 1px solid var(--ln);
		background: var(--card);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--ease-out),
			border-color var(--dur-1) var(--ease-out);
	}
	.chip:hover {
		border-color: var(--job);
	}
	.chip.on {
		border-color: var(--job);
		box-shadow: inset 0 0 0 1px var(--job);
		font-weight: 700;
	}
	.dot {
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: var(--job);
	}
	.count {
		color: var(--ink2);
		font-weight: 400;
	}
	.lead {
		padding: var(--s-5);
		border-radius: var(--r-xl);
		background: var(--card);
		border: 1px solid var(--ln);
		margin-bottom: var(--s-4);
		display: grid;
		gap: var(--s-3);
	}
	.ptitle {
		margin: 0;
		font-size: var(--t-xl);
		overflow-wrap: anywhere;
	}
	.lvl {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		align-items: center;
	}
	@media (prefers-reduced-motion: reduce) {
		.chip {
			transition: none;
		}
	}
</style>
