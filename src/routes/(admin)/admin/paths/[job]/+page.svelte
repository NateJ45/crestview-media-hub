<script lang="ts">
	// Edit one job's learning path: the steps in order, with its title and a short introduction beside
	// them. Save keeps a draft (with "What did you change?"); Publish shows it to volunteers. The
	// preview under them is the path as it stands on screen, saved or not.
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto } from '$app/navigation';
	import { expand } from '#lib/motion.js';
	import { tick, untrack } from 'svelte';
	import { Button, Card, Field } from '#lib/components/ui/index.js';
	import HiddenFields from '#lib/components/admin/HiddenFields.svelte';
	import PathStepsEditor from '#lib/components/admin/PathStepsEditor.svelte';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import { withFrom } from '#lib/back-link.js';
	import type { LessonGuide } from '#lib/course-lessons.js';
	import { barActions, docState, revisionWords } from '#lib/editor/doc-state.js';
	import { toast } from '#lib/toast.svelte.js';
	import {
		BlockBody,
		BlockEditor,
		SaveSheet,
		parseWiki,
		useUnsavedGuard
	} from '#lib/editor/index.js';
	import PathSteps from '#lib/components/training/PathSteps.svelte';
	import type { PathStep } from '#lib/training-paths.js';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// The editor's own copy: filled from the first paint (an effect does not run on the server), and
	// again whenever a save or restore brings new data.
	const first = untrack(() => data.doc);
	let title = $state(first.title);
	let body = $state(first.body);
	let steps = $state<PathStep[]>(first.steps.map((s) => ({ ...s })));
	let opened = $state(first.updatedAt);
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

	// The intro editor shows once it has words or is asked for.
	let introOpen = $state(false);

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

	// Opening a guide's words keeps what is not saved yet first, so nothing is lost on the way.
	const may = $derived(new Set(data.mayEdit));
	const wordsAt = (g: LessonGuide) =>
		may.has(g.id) ? withFrom(`/admin/wiki/${g.id}`, `/admin/paths/${data.job}`) : null;
	let goNext = '';
	function openWords(e: MouseEvent, href: string) {
		if (!dirty || e.ctrlKey || e.metaKey || e.shiftKey) return;
		e.preventDefault();
		goNext = href;
		publishAfter = false;
		submitById('save-form');
	}
	let problemEl = $state<HTMLElement>();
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
			const ok = result.type === 'success';
			const next = goNext;
			goNext = '';
			if (ok) note = '';
			if (ok && !chain && !next) {
				toast.show({
					message: (result.data as { message?: string } | undefined)?.message ?? 'Done.',
					tone: 'ok'
				});
			}
			saveOpen = false;
			await update({ reset: false });
			busy = false;
			publishAfter = false;
			if (!ok) {
				// The bar stays in view while the page is scrolled: bring why it did not work there too.
				await tick();
				problemEl?.focus();
			} else if (next) await goto(next);
			else if (chain) submitById('pub-form');
		};
	};
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<ContentEditor
	title={`Learning ${data.label}`}
	back={{ href: '/admin/wiki?kind=paths', label: 'All learning paths' }}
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
		<p class="adm-problem" role="alert" tabindex="-1" bind:this={problemEl}>{form.message}</p>
	{/if}

	<form id="save-form" method="POST" action="?/save" use:enhance={submit}>
		<HiddenFields
			values={{
				title,
				body,
				steps: JSON.stringify(steps),
				updatedAt: data.doc.updatedAt
			}}
		/>
		<SaveSheet
			bind:open={saveOpen}
			bind:note
			submitting={busy}
			kind="path"
			submitLabel={publishAfter ? 'Publish' : 'Save the draft'}
		/>
	</form>

	<div class="dash">
		<div class="s-8 m-12 stack">
			<PathStepsEditor
				bind:steps
				job={data.job}
				guides={data.guides}
				courses={data.courses}
				videos={data.videos}
				{wordsAt}
				onwords={openWords}
			/>
		</div>

		<div class="s-4 m-12 stack">
			<Card tour="path-intro" title="Title and introduction">
				<Field id="path-title" label="Title" bind:value={title} maxlength={120} />
				{#if body.trim() || introOpen}
					<p class="lab">A few words before the steps (optional)</p>
					<BlockEditor
						bind:value={body}
						blocks={['bold', 'italic', 'link', 'bullets', 'tip', 'note', 'undo', 'redo']}
					/>
				{:else}
					<Button type="button" variant="quiet" onclick={() => (introOpen = true)}>
						Add a few words before the steps
					</Button>
				{/if}
			</Card>

			<form id="pub-form" method="POST" action="?/publish" use:enhance={submit} hidden></form>

			<div id="history">
				<Card title="History">
					<ol class="hist">
						{#each data.revisions as r (r.id)}
							<li>
								<span><strong>{r.by}</strong>, {fmtAgo(r.at)}: {revisionWords(r)}</span>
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
			<div class="s-12" bind:this={previewEl} transition:expand>
				<Card title="What volunteers will see">
					<h2 class="pv-title">{title}</h2>
					<BlockBody doc={parseWiki(body)} pageKey={`path-${data.job}`} />
					<PathSteps {steps} nextId={steps[0]?.id ?? null} tone={data.tone} {guideTitle} />
				</Card>
			</div>
		{/if}
	</div>
</ContentEditor>

<style>
	.lab {
		margin: var(--s-3) 0 var(--s-1);
		font-weight: var(--w-semi);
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
</style>
