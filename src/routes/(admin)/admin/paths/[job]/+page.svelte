<script lang="ts">
	// Edit one job's learning path: a short intro in the shared editor, then the steps in order.
	// Save keeps a draft (with "What did you change?"); Publish shows it to volunteers.
	import { enhance } from '$app/forms';
	import { Badge, Button, Card } from '#lib/components/ui/index.js';
	import { BlockBody, BlockEditor, SaveSheet, useUnsavedGuard } from '#lib/editor/index.js';
	import PathSteps from '#lib/components/training/PathSteps.svelte';
	import { STEP_INFO, STEP_KINDS, type PathStep, type StepKind } from '#lib/training-paths.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// The editor's own copy; reset whenever a save or restore brings new data.
	let title = $state('');
	let body = $state('');
	let steps = $state<PathStep[]>([]);
	let opened = $state('');
	$effect.pre(() => {
		if (opened === data.doc.updatedAt) return;
		opened = data.doc.updatedAt;
		title = data.doc.title;
		body = data.doc.body;
		steps = data.doc.steps.map((s) => ({ ...s }));
	});

	const dirty = $derived(
		title !== data.doc.title ||
			body !== data.doc.body ||
			JSON.stringify(steps) !== JSON.stringify(data.doc.steps)
	);
	const guard = useUnsavedGuard(() => dirty);

	let saveOpen = $state(false);
	let note = $state('');
	let busy = $state(false);
	let showPreview = $state(false);
	let addKind = $state<StepKind>('guide');

	const newId = (kind: StepKind) => `${kind}-${Math.random().toString(36).slice(2, 7)}`;
	function add() {
		steps.push({ id: newId(addKind), kind: addKind, title: '', ref: '' });
	}
	function move(i: number, by: -1 | 1) {
		const j = i + by;
		if (j < 0 || j >= steps.length) return;
		[steps[i], steps[j]] = [steps[j], steps[i]];
	}
	const guideTitle = (slug: string) => data.guides.find((g) => g.slug === slug)?.title ?? slug;

	const submit = () => {
		busy = true;
		return async ({
			result,
			update
		}: {
			result: { type: string };
			update: () => Promise<void>;
		}) => {
			if (result.type === 'success') {
				saveOpen = false;
				note = '';
				guard.allowLeaving();
			}
			await update();
			busy = false;
		};
	};
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<AdminHeader title={`Learning ${data.label}`}>
	{#snippet meta()}
		<Badge
			tone={data.doc.status === 'published' ? (data.doc.hasChanges ? 'warn' : 'ok') : 'neutral'}
		>
			{data.doc.status === 'published'
				? data.doc.hasChanges
					? 'Published, with changes not live yet'
					: 'Published'
				: 'Not published yet'}
		</Badge>
		<span class="adm-muted">Last edited by {data.doc.updatedBy}, {fmtAgo(data.doc.updatedAt)}</span>
	{/snippet}
</AdminHeader>

{#if form?.message}
	<p class={form.ok ? 'adm-saved' : 'adm-problem'} role={form.ok ? 'status' : 'alert'}>
		{form.message}
	</p>
{/if}

<div class="dash">
	<form class="s-8 m-12 col" method="POST" action="?/save" use:enhance={submit}>
		<input type="hidden" name="body" value={body} />
		<input type="hidden" name="steps" value={JSON.stringify(steps)} />
		<input type="hidden" name="updatedAt" value={data.doc.updatedAt} />

		<Card title="Title and introduction">
			<label class="lab" for="path-title">Title</label>
			<input id="path-title" class="input big" name="title" bind:value={title} maxlength="120" />
			<p class="lab">A few words before the steps (optional)</p>
			<BlockEditor
				bind:value={body}
				blocks={['bold', 'italic', 'link', 'bullets', 'tip', 'note', 'undo', 'redo']}
			/>
		</Card>

		<Card title="Steps" figure={`${steps.length}`}>
			<p class="adm-muted">
				Volunteers tick the guide and video steps themselves. A coordinator signs off the Sunday
				steps on the person's page, and that also updates the Training tab.
			</p>
			<ol class="edit-steps">
				{#each steps as s, i (s.id)}
					<li class="edit-step">
						<span class="n" aria-hidden="true">{i + 1}</span>
						<div class="fields">
							<label class="lab" for={`kind-${s.id}`}>Kind of step</label>
							<select id={`kind-${s.id}`} class="adm-select" bind:value={s.kind}>
								{#each STEP_KINDS as k (k)}<option value={k}>{STEP_INFO[k].label}</option>{/each}
							</select>
							<label class="lab" for={`title-${s.id}`}>What to do</label>
							<input id={`title-${s.id}`} class="input" bind:value={s.title} maxlength="120" />
							{#if s.kind === 'guide'}
								<label class="lab" for={`ref-${s.id}`}>Which guide</label>
								<select id={`ref-${s.id}`} class="adm-select" bind:value={s.ref}>
									<option value="">Choose a guide</option>
									{#each data.guides as g (g.slug)}<option value={g.slug}>{g.title}</option>{/each}
								</select>
							{:else if s.kind === 'video'}
								<label class="lab" for={`ref-${s.id}`}>Video address</label>
								<input
									id={`ref-${s.id}`}
									class="input"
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
								<span class="sr">Move step {i + 1} up</span>
							</Button>
							<Button
								type="button"
								variant="secondary"
								icon="arrow-down"
								onclick={() => move(i, 1)}
								disabled={i === steps.length - 1}
							>
								<span class="sr">Move step {i + 1} down</span>
							</Button>
							<Button type="button" variant="quiet" onclick={() => steps.splice(i, 1)}>
								Remove
							</Button>
						</div>
					</li>
				{/each}
			</ol>
			<datalist id="videos">
				{#each data.videos as v (v.href)}<option value={v.href}>{v.title}</option>{/each}
			</datalist>
			<div class="add">
				<label class="lab" for="add-kind">Add a step</label>
				<select id="add-kind" class="adm-select" bind:value={addKind}>
					{#each STEP_KINDS as k (k)}<option value={k}>{STEP_INFO[k].label}</option>{/each}
				</select>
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

		<div class="bar">
			<Button
				type="button"
				size="lg"
				icon="check"
				disabled={busy || !dirty}
				onclick={() => (saveOpen = true)}
			>
				Save
			</Button>
			<Button type="button" variant="secondary" onclick={() => (showPreview = !showPreview)}>
				{showPreview ? 'Hide preview' : 'Preview the saved copy'}
			</Button>
		</div>
		<SaveSheet bind:open={saveOpen} bind:note submitting={busy} />
	</form>

	<div class="s-4 m-12 col">
		<Card title="Publish">
			<p class="adm-muted">
				{#if data.doc.publishedAt}
					Live since {fmtAgo(data.doc.publishedAt)}, published by {data.doc.publishedBy}.
				{:else}
					Volunteers see the starter path until this is published.
				{/if}
			</p>
			<form method="POST" action="?/publish" use:enhance={submit}>
				<Button
					type="submit"
					size="lg"
					full
					disabled={busy || dirty || (data.doc.status === 'published' && !data.doc.hasChanges)}
				>
					Publish
				</Button>
			</form>
			{#if dirty}<p class="adm-muted">Save your changes first.</p>{/if}
		</Card>

		<Card title="History">
			<ol class="hist">
				{#each data.revisions as r (r.id)}
					<li>
						<span><strong>{r.by}</strong>, {fmtAgo(r.at)}: {r.note || r.action}</span>
						{#if r.action !== 'publish'}
							<form method="POST" action="?/restore" use:enhance={submit}>
								<input type="hidden" name="revision" value={r.id} />
								<Button type="submit" variant="quiet" disabled={busy}>Bring back</Button>
							</form>
						{/if}
					</li>
				{/each}
			</ol>
		</Card>
	</div>

	{#if showPreview}
		<Card class="s-12" title="Preview: what volunteers will see once published">
			<h2 class="pv-title">{data.doc.title}</h2>
			<BlockBody doc={data.preview} pageKey={`path-${data.job}`} />
			<PathSteps
				steps={data.doc.steps}
				nextId={data.doc.steps[0]?.id ?? null}
				tone={data.tone}
				{guideTitle}
			/>
		</Card>
	{/if}
</div>

<style>
	.col {
		display: grid;
		gap: var(--gutter);
		align-content: start;
	}
	.lab {
		display: block;
		font-weight: 600;
		margin: var(--s-3) 0 var(--s-1);
	}
	.big {
		font-size: var(--t-md);
		width: 100%;
	}
	.edit-steps {
		list-style: none;
		margin: var(--s-4) 0 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
	}
	.edit-step {
		display: grid;
		grid-template-columns: 40px 1fr auto;
		gap: var(--s-3);
		padding: var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
	}
	.n {
		font-size: var(--t-lg);
		font-weight: 700;
		color: var(--ink2);
	}
	.fields {
		min-width: 0;
		display: grid;
	}
	.fields :global(input),
	.fields :global(select) {
		width: 100%;
	}
	.tools {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.add {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--s-3);
		margin-top: var(--s-4);
	}
	.add .lab {
		width: 100%;
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	.hist {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.hist li {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: var(--s-2);
		overflow-wrap: anywhere;
	}
	.pv-title {
		margin: 0 0 var(--s-3);
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	@media (max-width: 640px) {
		.edit-step {
			grid-template-columns: 1fr;
		}
		.n {
			display: none;
		}
		.tools {
			flex-direction: row;
			flex-wrap: wrap;
		}
	}
</style>
