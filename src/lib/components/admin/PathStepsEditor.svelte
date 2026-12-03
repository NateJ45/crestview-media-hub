<script lang="ts">
	// The step list editor for one learning path: one row per step, one open at a time, with
	// kind, wording and target fields, move up and down, remove, and an add row (20 steps at
	// most). It edits the `steps` array in place; the page owns saving.
	import { tick } from 'svelte';
	import { expand } from '#lib/motion.js';
	import { Button, Card, Field } from '#lib/components/ui/index.js';
	import { STEP_INFO, STEP_KINDS, type PathStep, type StepKind } from '#lib/training-paths.js';

	let {
		steps = $bindable(),
		guides,
		courses,
		videos
	}: {
		steps: PathStep[];
		guides: { slug: string; title: string }[];
		courses: { slug: string; title: string }[];
		videos: { href: string; title: string }[];
	} = $props();

	let addKind = $state<StepKind>('guide');
	// One step open at a time.
	let openId = $state('');

	const newId = (kind: StepKind) => `${kind}-${Math.random().toString(36).slice(2, 7)}`;
	async function add() {
		const id = newId(addKind);
		steps.push({ id, kind: addKind, title: '', ref: '' });
		openId = id;
		await tick();
		document.getElementById(`title-${id}`)?.focus();
	}
	function removeStep(i: number) {
		if (steps[i]?.id === openId) openId = '';
		steps.splice(i, 1);
	}
	// What a closed row says about where the step points.
	function refSummary(s: PathStep): string {
		if (!s.ref) return '';
		if (s.kind === 'guide') return guides.find((g) => g.slug === s.ref)?.title ?? s.ref;
		if (s.kind === 'course') return courses.find((c) => c.slug === s.ref)?.title ?? s.ref;
		if (s.kind === 'video') return 'Video link';
		return '';
	}
	function move(i: number, by: -1 | 1) {
		const j = i + by;
		if (j < 0 || j >= steps.length) return;
		[steps[i], steps[j]] = [steps[j], steps[i]];
	}
</script>

<Card tour="path-edit-steps" title="Steps" figure={`${steps.length}`}>
	<p class="adm-muted">Volunteers tick guides and videos; a leader signs off the Sunday steps.</p>
	<ol class="edit-steps">
		{#each steps as s, i (s.id)}
			{@const open = openId === s.id}
			{@const info = STEP_INFO[s.kind]}
			{@const refText = refSummary(s)}
			<li class="edit-step" class:open>
				<button
					type="button"
					class="row"
					aria-expanded={open}
					aria-controls={`panel-${s.id}`}
					onclick={() => (openId = open ? '' : s.id)}
				>
					<span class="n" aria-hidden="true">{i + 1}</span>
					<span class="main">
						<span class="line1">
							<span class="kind">{info.label}</span>
							{#if info.who === 'coordinator'}
								<span class="who">Signed off by a leader</span>
							{/if}
							{#if refText}<span class="ref">{refText}</span>{/if}
						</span>
						<span class="ttl" class:muted={!s.title.trim()}>
							<span class="visually-hidden">Step {i + 1}: </span>{s.title.trim() || 'Untitled step'}
						</span>
					</span>
					<span class="act">{open ? 'Close' : 'Edit'}</span>
				</button>
				{#if open}
					<div class="panel" id={`panel-${s.id}`} transition:expand>
						<div class="fields">
							<Field
								type="select"
								id={`kind-${s.id}`}
								label="Kind of step"
								bind:value={s.kind}
								options={STEP_KINDS.map((k) => ({ value: k, label: STEP_INFO[k].label }))}
							/>
							<Field id={`title-${s.id}`} label="What to do" bind:value={s.title} maxlength={120} />
							{#if s.kind === 'guide'}
								<Field
									type="select"
									id={`ref-${s.id}`}
									label="Which guide"
									bind:value={s.ref}
									options={[
										{ value: '', label: 'Choose a guide' },
										...guides.map((g) => ({ value: g.slug, label: g.title }))
									]}
								/>
							{:else if s.kind === 'course'}
								<Field
									type="select"
									id={`ref-${s.id}`}
									label="Which course"
									bind:value={s.ref}
									options={[
										{ value: '', label: 'Choose a course' },
										...courses.map((c) => ({ value: c.slug, label: c.title }))
									]}
								/>
							{:else if s.kind === 'video'}
								<Field
									id={`ref-${s.id}`}
									label="Video address"
									bind:value={s.ref}
									list="videos"
									placeholder="https://"
									inputmode="url"
								/>
							{/if}
						</div>
						<div class="tools">
							<Button
								type="button"
								variant="secondary"
								icon="arrow-up"
								onclick={() => move(i, -1)}
								disabled={i === 0}
							>
								Move up<span class="visually-hidden"> (step {i + 1})</span>
							</Button>
							<Button
								type="button"
								variant="secondary"
								icon="arrow-down"
								onclick={() => move(i, 1)}
								disabled={i === steps.length - 1}
							>
								Move down<span class="visually-hidden"> (step {i + 1})</span>
							</Button>
							<Button type="button" variant="quiet" onclick={() => removeStep(i)}>
								Remove<span class="visually-hidden"> step {i + 1}</span>
							</Button>
							<span class="grow"></span>
							<Button type="button" variant="primary" onclick={() => (openId = '')}>Done</Button>
						</div>
					</div>
				{/if}
			</li>
		{/each}
	</ol>
	<datalist id="videos">
		{#each videos as v (v.href)}<option value={v.href}>{v.title}</option>{/each}
	</datalist>
	<div class="add">
		<Field
			type="select"
			id="add-kind"
			label="Add a step"
			bind:value={addKind}
			options={STEP_KINDS.map((k) => ({ value: k, label: STEP_INFO[k].label }))}
		/>
		<Button
			type="button"
			variant="secondary"
			icon="plus"
			onclick={add}
			disabled={steps.length >= 20}
		>
			Add step
		</Button>
	</div>
</Card>

<style>
	.edit-steps {
		list-style: none;
		margin: var(--s-3) 0 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.edit-step {
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		min-width: 0;
	}
	.edit-step.open {
		background: var(--sf2);
		border-left-width: 3px;
	}
	.row {
		display: grid;
		grid-template-columns: 2rem minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-3);
		background: none;
		border: 0;
		border-radius: var(--r-lg);
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.n {
		font-weight: var(--w-bold);
		color: var(--ink2);
		text-align: center;
	}
	/* Every row is two lines: what kind and where it points, then what to do. */
	.main {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	.line1 {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-2);
		font-size: var(--t-xs);
		color: var(--ink2);
	}
	.who {
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		padding: 0 var(--s-2);
	}
	.ttl {
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.ttl.muted {
		color: var(--ink3);
		font-weight: var(--w-regular);
	}
	.ref {
		font-size: var(--t-xs);
		color: var(--ink2);
		overflow-wrap: anywhere;
	}
	.act {
		font-size: var(--t-sm);
		color: var(--ink2);
		text-decoration: underline;
	}
	.panel {
		padding: var(--s-3) var(--s-4) var(--s-4);
		display: grid;
		gap: var(--s-4);
		border-top: 1px solid var(--ln);
	}
	.fields {
		display: grid;
		gap: var(--s-3);
	}
	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	.grow {
		flex: 1 1 0;
	}
	.add {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--s-3);
		margin-top: var(--s-4);
	}
	@media (min-width: 1024px) {
		.fields {
			grid-template-columns: 1fr 1fr;
		}
	}
	@media (pointer: coarse) {
		.row {
			min-height: calc(var(--row-list) + 0.25rem);
		}
	}
</style>
