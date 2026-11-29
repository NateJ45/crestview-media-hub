<script lang="ts">
	// Your learning path for one job at a time: pick the job, how far along you are, then
	// the steps with the next one lifted. You tick guides and videos; Sunday steps are signed off.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { BlockBody } from '#lib/editor/index.js';
	import PathSteps from '#lib/components/training/PathSteps.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { Badge, Button, Card, ProgressBar, Segmented } from '#lib/components/ui/index.js';
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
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
	type Tone = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	const levelTone = (l: string) => (l === 'Trained' ? 'ok' : l === 'Training' ? 'info' : 'neutral');
</script>

<Seo title="Job paths" noindex />

<div class="page-wrap page-col">
	<AcademyHeader
		current="/my/learn/paths"
		lede="One job at a time, in small steps. Tick the guides and videos as you go; a coordinator signs off the Sundays."
	>
		{#snippet actions()}
			{#if data.formsInApp}
				<Button href="/my/training" variant="secondary">Tell us what you can do</Button>
			{/if}
		{/snippet}
	</AcademyHeader>

	<div class="jobs">
		<Segmented
			name="learn-job"
			legend="Which job"
			bind:value={job}
			options={data.paths.map((p) => ({
				value: p.job,
				label: `${p.label}, ${p.done} of ${p.total}`
			}))}
		/>
	</div>

	<div class="col-rail rail-first">
		<div class="rail">
			{#if form?.message}
				<p class={form.ok ? 'note-good' : 'note-bad'} role="status">{form.message}</p>
			{/if}

			<Card title={path.title} job={path.tone as Tone}>
				<div class="stack">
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
						<BlockBody doc={data.intros[path.job]} pageKey={`path-${path.job}`} />
					{/if}
				</div>
			</Card>
		</div>
		<div class="stack">
			<PathSteps
				steps={path.steps}
				nextId={path.nextId}
				tone={path.tone}
				{guideTitle}
				courseTitle={(slug) => data.courses.find((c) => c.slug === slug)?.title ?? 'the course'}
			>
				{#snippet action(s)}
					{#if STEP_INFO[s.kind].who === 'self'}
						<form
							method="POST"
							action="?/tick"
							use:busyEnhance={{ busy: (b) => (busy = b ? s.id : null), reset: false }}
						>
							<input type="hidden" name="job" value={path.job} />
							<input type="hidden" name="step" value={s.id} />
							<input type="hidden" name="done" value={s.mark ? '0' : '1'} />
							{#if s.mark}
								<Button type="submit" variant="quiet" busy={busy === s.id}>
									Take the tick off
								</Button>
							{:else}
								<Button type="submit" variant="secondary" icon="check" busy={busy === s.id}>
									I've done this
								</Button>
							{/if}
						</form>
					{/if}
				{/snippet}
			</PathSteps>
		</div>
	</div>
</div>

<style>
	.lvl {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
</style>
