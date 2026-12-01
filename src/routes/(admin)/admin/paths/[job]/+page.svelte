<script lang="ts">
	// Edit one job's learning path: a short intro in the shared editor, then the steps in order.
	// Save keeps a draft (with "What did you change?"); Publish shows it to volunteers.
	import { enhance, type SubmitFunction } from '$app/forms';
	import { tick } from 'svelte';
	import { Button, Card, Field } from '#lib/components/ui/index.js';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import { barActions, docState } from '#lib/editor/doc-state.js';
	import { toast } from '#lib/toast.svelte.js';
	import { BlockBody, BlockEditor, SaveSheet, useUnsavedGuard } from '#lib/editor/index.js';
	import PathSteps from '#lib/components/training/PathSteps.svelte';
	import { STEP_INFO, STEP_KINDS, type PathStep, type StepKind } from '#lib/training-paths.js';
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

	// The path is created as a draft the first time anyone opens it, so it always has a document.
	const dstate = $derived(
		docState({
			doc: {
				status: data.doc.status === 'published' ? 'published' : 'draft',
				hasChanges: data.doc.hasChanges
			},
			dirty,
			hasBuiltIn: false
		})
	);
	const acts = $derived(barActions(dstate.key, { canPublish: true, hasPreview: true }));
	let previewEl = $state<HTMLElement>();
	async function openPreview() {
		showPreview = true;
		await tick();
		previewEl?.scrollIntoView({
			behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
			block: 'start'
		});
	}
	const menu = $derived(data.revisions.length ? [{ label: 'History', href: '#history' }] : []);

	// Publish with unsaved words saves them first, then publishes what was saved.
	let publishAfter = $state(false);
	const submitById = (id: string) =>
		(document.getElementById(id) as HTMLFormElement).requestSubmit();
	const openSave = (live: boolean) => {
		publishAfter = live;
		saveOpen = true;
	};

	const submit: SubmitFunction = ({ action, cancel }) => {
		// A restore would replace the typed words, so it waits until they are saved or undone.
		if (dirty && action.search.startsWith('?/restore')) {
			cancel();
			toast.show({ message: 'Save or undo your changes first.', tone: 'info' });
			return;
		}
		busy = true;
		const chain = publishAfter && action.search.startsWith('?/save');
		return async ({ result, update }) => {
			let ok = false;
			if (result.type === 'success') {
				ok = true;
				saveOpen = false;
				note = '';
				toast.show({
					message: (result.data as { message?: string } | undefined)?.message ?? 'Done.',
					tone: 'ok'
				});
			}
			await update();
			busy = false;
			if (chain) {
				publishAfter = false;
				if (ok) submitById('pub-form');
			}
		};
	};
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<ContentEditor
	title={`Learning ${data.label}`}
	back={{ href: '/admin/paths', label: 'All learning paths' }}
	bar={{
		state: dstate,
		actions: acts,
		saved: `Last edited by ${data.doc.updatedBy}, ${fmtAgo(data.doc.updatedAt)}`,
		onSaveDraft: () => openSave(false),
		onPublish: () => (dirty ? openSave(true) : submitById('pub-form')),
		preview: { onclick: openPreview },
		menu,
		busy
	}}
>
	{#if form?.message && !form.ok}
		<p class="adm-problem" role="alert">
			{form.message}
		</p>
	{/if}

	<div class="dash">
		<form class="s-8 m-12 stack" method="POST" action="?/save" use:enhance={submit}>
			<input type="hidden" name="body" value={body} />
			<input type="hidden" name="steps" value={JSON.stringify(steps)} />
			<input type="hidden" name="updatedAt" value={data.doc.updatedAt} />

			<Card tour="path-intro" title="Title and introduction">
				<Field id="path-title" label="Title" name="title" bind:value={title} maxlength={120} />
				<p class="lab">A few words before the steps (optional)</p>
				<BlockEditor
					bind:value={body}
					blocks={['bold', 'italic', 'link', 'bullets', 'tip', 'note', 'undo', 'redo']}
				/>
			</Card>

			<Card tour="path-edit-steps" title="Steps" figure={`${steps.length}`}>
				<p class="adm-muted">
					Volunteers tick the guide and video steps themselves. A coordinator signs off the Sunday
					steps on the person's page, and that also updates the Training tab.
				</p>
				<ol class="edit-steps">
					{#each steps as s, i (s.id)}
						<li class="edit-step">
							<span class="n" aria-hidden="true">{i + 1}</span>
							<div class="stack">
								<Field
									type="select"
									id={`kind-${s.id}`}
									label="Kind of step"
									bind:value={s.kind}
									options={STEP_KINDS.map((k) => ({ value: k, label: STEP_INFO[k].label }))}
								/>
								<Field
									id={`title-${s.id}`}
									label="What to do"
									bind:value={s.title}
									maxlength={120}
								/>
								{#if s.kind === 'guide'}
									<Field
										type="select"
										id={`ref-${s.id}`}
										label="Which guide"
										bind:value={s.ref}
										options={[
											{ value: '', label: 'Choose a guide' },
											...data.guides.map((g) => ({ value: g.slug, label: g.title }))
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
											...data.courses.map((c) => ({ value: c.slug, label: c.title }))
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
									Up<span class="visually-hidden"> (move step {i + 1} up)</span>
								</Button>
								<Button
									type="button"
									variant="secondary"
									icon="arrow-down"
									onclick={() => move(i, 1)}
									disabled={i === steps.length - 1}
								>
									Down<span class="visually-hidden"> (move step {i + 1} down)</span>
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

			<SaveSheet
				bind:open={saveOpen}
				bind:note
				submitting={busy}
				kind="path"
				submitLabel={publishAfter ? 'Publish' : 'Save the draft'}
			/>
		</form>

		<div class="s-4 m-12 stack">
			<form id="pub-form" method="POST" action="?/publish" use:enhance={submit} hidden></form>

			<div id="history">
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
		</div>

		{#if showPreview}
			<div class="s-12" bind:this={previewEl}>
				<Card title="Preview: what volunteers will see once published">
					<h2 class="pv-title">{data.doc.title}</h2>
					<BlockBody doc={data.preview} pageKey={`path-${data.job}`} />
					<PathSteps
						steps={data.doc.steps}
						nextId={data.doc.steps[0]?.id ?? null}
						tone={data.tone}
						{guideTitle}
					/>
				</Card>
			</div>
		{/if}
	</div>
</ContentEditor>

<style>
	.lab {
		margin: var(--s-3) 0 var(--s-1);
		font-weight: 600;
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
	}
	.n {
		font-size: var(--t-lg);
		font-weight: 700;
		color: var(--ink2);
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
