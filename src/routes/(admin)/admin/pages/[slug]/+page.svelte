<script lang="ts">
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	// One public page in the page editor (docs/DESIGN.md "Page editor"), on the editor
	// template's focused bar: back, the page's name, the save state in grey words, and the one
	// action (Publish for people who may, Save for the rest) with the rest in More. The page's
	// sections are one row each (name, state, ONE "Edit" and a worded "More" for move, hide and
	// remove); the chosen section's fields sit beside the list from 1024px and under it on
	// phones. Save keeps a working copy (with a note for the history); the preview shows that
	// saved copy inside the public layout; Publish (now or at a planned time) makes it what
	// visitors see. Home can only be published by an admin.
	import { tick, untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import {
		Button,
		Card,
		DataTable,
		Field,
		Menu,
		Segmented,
		Sheet
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import ChoiceList from '#lib/components/content/ChoiceList.svelte';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import HistoryTable from '#lib/components/content/HistoryTable.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import PreviewFrame from '#lib/components/content/PreviewFrame.svelte';
	import TwoColumns from '#lib/components/content/TwoColumns.svelte';
	import SaveSheet from '#lib/editor/SaveSheet.svelte';
	import { barActions, docState } from '#lib/editor/doc-state.js';
	import { toast } from '#lib/toast.svelte.js';
	import { shortDay } from '#lib/plan-words.js';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import { BLOCKS, BLOCK_TYPES } from '#lib/blocks/registry.js';
	import type { BlockType, PageMeta } from '#lib/blocks/types.js';
	import {
		emptyBlock,
		firstWords,
		insertedAfter,
		moved,
		type FieldProblem
	} from '#lib/blocks/edit.js';
	import FieldForm from './FieldForm.svelte';
	import PhotoPicker from './PhotoPicker.svelte';
	import EditorFrame from '#lib/components/content/EditorFrame.svelte';
	import SharePanel from '#lib/components/SharePanel.svelte';
	import { page as route } from '$app/state';
	import { fmtAgo, lastSaved } from '../../format.js';
	import type { PageProps } from './$types';

	type Then = 'save' | 'preview' | 'publish';
	type Reply = {
		message?: string;
		field?: string;
		stale?: boolean;
		updatedAt?: string;
		restored?: boolean;
		preview?: boolean;
		problems?: FieldProblem[];
	};

	let { data }: PageProps = $props();

	const copy = (m: PageMeta): PageMeta => JSON.parse(JSON.stringify(m));
	let meta = $state<PageMeta>(untrack(() => copy(data.meta)));
	let savedJson = $state(untrack(() => JSON.stringify(data.meta)));
	let base = $state(untrack(() => data.doc?.updatedAt ?? ''));
	const json = $derived(JSON.stringify(meta));
	const dirty = $derived(json !== savedJson);
	const guard = useUnsavedGuard(() => dirty);

	let selected = $state<number | null>(null);
	let note = $state('');
	let then = $state<Then>('save');
	let saveOpen = $state(false);
	let submitting = $state(false);
	let flash = $state<{ text: string; bad: boolean } | null>(null);
	let problems = $state<FieldProblem[]>([]);
	let addOpen = $state(false);
	let addAfterStr = $state('-1');
	let removeAsk = $state<number | null>(null);
	let removeOpen = $state(false);
	let publishForm = $state<HTMLFormElement>();
	let device = $state('desktop');
	let previewKey = $state(0);
	let fieldsEl = $state<HTMLElement>();
	let previewEl = $state<HTMLElement>();

	const label = $derived(data.info.label);
	// Opened from "Edit this page" on the live site: the back link returns there.
	const fromSite = $derived(route.url.searchParams.get('from') === 'site');
	const isHome = $derived(data.slug === 'home');
	const live = $derived(data.doc?.status === 'published');
	const savedWords = $derived(data.doc ? lastSaved(data.doc.updatedAt) : '');
	// The pages screen has no archive: an archived row (never made here) is treated as a draft.
	const dstate = $derived(
		docState({
			doc: data.doc
				? {
						status: data.doc.status === 'archived' ? 'draft' : data.doc.status,
						hasChanges: data.doc.hasChanges
					}
				: null,
			dirty,
			hasBuiltIn: true
		})
	);
	const acts = $derived(barActions(dstate.key, { canPublish: data.canPublish, hasPreview: true }));
	// A planned publish is worth saying beside the state: the badge keeps the model's words.
	const savedLine = $derived(
		[data.schedule ? `Planned for ${data.schedule.when}` : '', savedWords]
			.filter(Boolean)
			.join('. ')
	);

	const blockProblems = (i: number) => problems.filter((p) => p.block === i);
	const problemMap = (list: FieldProblem[]) => new Map(list.map((p) => [p.field, p.message]));
	const selProblems = $derived(selected === null ? new Map() : problemMap(blockProblems(selected)));
	const seoProblems = $derived(problemMap(problems.filter((p) => p.block === null && p.field)));
	const pageProblems = $derived(problems.filter((p) => p.block === null && !p.field));

	const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	async function edit(i: number) {
		selected = i;
		await tick();
		if (window.matchMedia('(max-width: 1023px)').matches)
			fieldsEl?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
		fieldsEl?.querySelector<HTMLElement>('input, textarea, select, button')?.focus({
			preventScroll: true
		});
	}

	/** Close the fields; on phones go back to the section's row in the list. */
	async function done() {
		const i = selected;
		selected = null;
		await tick();
		if (i === null) return;
		const btn = document.getElementById(`edit-${i}`);
		if (window.matchMedia('(max-width: 1023px)').matches)
			btn?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' });
		btn?.focus({ preventScroll: true });
	}

	function moveBlock(i: number, by: -1 | 1) {
		meta.blocks = moved(meta.blocks, i, by);
		if (selected === i) selected = i + by;
		else if (selected === i + by) selected = i;
		problems = [];
	}
	function toggleHidden(i: number) {
		const b = meta.blocks[i];
		if (b.hidden) delete b.hidden;
		else b.hidden = true;
	}
	function removeBlock(i: number) {
		meta.blocks = meta.blocks.filter((_, j) => j !== i);
		if (selected === i) selected = null;
		else if (selected !== null && selected > i) selected--;
		removeAsk = null;
		removeOpen = false;
		problems = [];
	}
	function openAdd() {
		addAfterStr = String(selected ?? meta.blocks.length - 1);
		addOpen = true;
	}
	function addBlock(type: BlockType) {
		const after = Number(addAfterStr);
		const b = emptyBlock(
			type,
			meta.blocks.map((x) => x.id)
		);
		meta.blocks = insertedAfter(meta.blocks, after, b);
		addOpen = false;
		problems = [];
		void edit(Math.min(after + 1, meta.blocks.length - 1));
	}

	function ask(next: Then) {
		then = next;
		saveOpen = true;
	}

	const submit: SubmitFunction = ({ action, cancel }) => {
		// Archive and restore would drop or replace the typed words: wait until they are saved or undone.
		if (dirty && (action.search.startsWith('?/archive') || action.search.startsWith('?/restore'))) {
			cancel();
			toast.show({ message: 'Save or undo your changes first.', tone: 'info' });
			return;
		}
		submitting = true;
		flash = null;
		return async ({ result }) => {
			submitting = false;
			const d = (result.type === 'success' || result.type === 'failure' ? result.data : {}) as
				Reply | undefined;
			if (result.type === 'success') {
				saveOpen = false;
				note = '';
				problems = [];
				await invalidateAll();
				// A restore replaces the page; a save keeps what is on screen.
				if (d?.restored) meta = copy(data.meta);
				savedJson = d?.restored ? JSON.stringify(data.meta) : json;
				base = d?.updatedAt ?? data.doc?.updatedAt ?? base;
				flash = null;
				toast.show({ message: d?.message ?? 'Done.', tone: 'ok' });
				if (d?.preview) {
					previewKey++;
					await tick();
					previewEl?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
				}
			} else if (result.type === 'failure') {
				problems = d?.problems ?? [];
				if (d?.field !== 'note') saveOpen = false;
				flash = { text: d?.message ?? 'That did not work. Try again.', bad: true };
				const first = problems.find((p) => p.block !== null);
				if (first && first.block !== null) selected = first.block;
			} else if (result.type === 'error') {
				flash = {
					text:
						result.status === 403
							? 'You cannot do that here. Ask an admin.'
							: 'Something went wrong. Your changes are still on screen. Try again.',
					bad: true
				};
				saveOpen = false;
			}
		};
	};

	const actionWords: Record<string, string> = {
		create: 'Started',
		save: 'Saved',
		publish: 'Published',
		restore: 'Brought back an older version',
		archive: 'Archived',
		unarchive: 'Brought back'
	};
	const descLen = $derived(meta.seo.description.length);
	const descHint = $derived(
		`One or two sentences for search results and shared links. About 120 to 160 letters reads best. ${descLen} letters${
			descLen > 160
				? '. Search results may cut it short.'
				: descLen < 50
					? '. A little more would help.'
					: '. Good length.'
		}`
	);

	// ---- The sections: one row each ----
	type Row = { i: number; id: string; name: string; words: string; state: string; hidden: boolean };
	const rows = $derived<Row[]>(
		meta.blocks.map((b, i) => ({
			i,
			id: b.id,
			name: `${i + 1}. ${BLOCKS[b.type].label}`,
			words: firstWords(b),
			state: blockProblems(i).length ? 'Needs fixing' : b.hidden ? 'Hidden' : '',
			hidden: !!b.hidden
		}))
	);
	const columns: Column<Row>[] = [
		{ key: 'name', label: 'Section' },
		{ key: 'words', label: 'Starts with' },
		{
			key: 'state',
			label: 'State',
			type: 'chip',
			tone: (r) => (r.state === 'Needs fixing' ? 'bad' : 'neutral')
		},
		{ key: 'act', label: 'Edit or change', type: 'actions' }
	];
	const rowMenu = (r: Row) => [
		...(r.i > 0 ? [{ label: 'Move up', onselect: () => moveBlock(r.i, -1) }] : []),
		...(r.i < meta.blocks.length - 1
			? [{ label: 'Move down', onselect: () => moveBlock(r.i, 1) }]
			: []),
		{
			label: r.hidden ? 'Show on the page' : 'Hide from the page',
			onselect: () => toggleHidden(r.i)
		},
		{
			label: 'Remove',
			danger: true,
			onselect: () => {
				removeAsk = r.i;
				removeOpen = true;
			}
		}
	];

	// Secondary only: Save, Publish and Preview are the bar's buttons.
	const menu = $derived([
		...(data.revisions.length ? [{ label: 'History', href: '#history' }] : []),
		{ label: 'View the live page', href: data.info.path }
	]);
	// "On a day..." in the Publish menu: the one Publish later card, scrolled to and focused.
	function planForADay() {
		const card = document.getElementById('publish-later');
		card?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' });
		void tick().then(() => document.getElementById('pl-date')?.focus({ preventScroll: true }));
	}
	function showPreview() {
		if (dirty) return ask('preview');
		previewKey++;
		void tick().then(() =>
			previewEl?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' })
		);
	}
	const addOptions = $derived([
		{ value: '-1', label: 'The very top' },
		...meta.blocks.map((b, i) => ({
			value: String(i),
			label: `${i + 1}. ${BLOCKS[b.type].label}${firstWords(b, 30) ? `: ${firstWords(b, 30)}` : ''}`
		}))
	]);
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<ContentEditor
	focus
	title={label}
	back={fromSite
		? { href: data.info.path, label: 'Back to the page' }
		: { href: '/admin/pages', label: 'All pages' }}
	bar={{
		state: dstate,
		actions: acts,
		saved: savedLine,
		onSaveDraft: () => ask('save'),
		onPublish: () => (dirty ? ask('publish') : publishForm?.requestSubmit()),
		preview: { onclick: showPreview },
		publishLabel: dirty ? 'Save and publish' : 'Publish',
		// Only people who may publish get the split; the rest keep Save only (a dimmed Publish).
		publishMenu: data.canPublish
			? {
					onSchedule: planForADay,
					planned: data.schedule ? shortDay(data.schedule.publishAt) : ''
				}
			: undefined,
		menu,
		busy: submitting
	}}
>
	<EditorFrame
		state={dstate}
		saved={data.doc ? savedWords : 'Nothing saved yet'}
		by={data.doc?.updatedBy ?? ''}
		published={data.doc?.published
			? { by: data.doc.published.by, when: fmtAgo(data.doc.published.at) }
			: null}
		visibility={live
			? 'Everyone who visits the site sees the published copy. Saved changes stay here until you publish.'
			: 'Visitors see the words built into the hub until a copy is published.'}
		label="About this page"
	>
		{#snippet sharing()}
			<SharePanel url="{route.url.origin}{data.info.path}" name={label} />
		{/snippet}
		{#if data.brokenCopy}
			<Notice bad>
				The saved copy of this page did not pass the checks, so the editor opened today's page
				instead. Saving replaces the broken copy.
			</Notice>
		{/if}
		{#if flash}<Notice bad={flash.bad}>{flash.text}</Notice>{/if}
		{#each pageProblems as p, i (i)}<Notice bad>{p.message}</Notice>{/each}
		{#if !data.canPublish}
			<p class="measure">
				{isHome
					? 'Only an admin can publish Home. Save your changes and an admin can publish them.'
					: 'Save your changes and someone who can publish pages will make them live.'}
			</p>
		{/if}

		<TwoColumns>
			{#snippet left()}
				<Card tour="page-sections" pad="flush" title="Sections" figure={meta.blocks.length}>
					{#snippet action()}
						<Button
							data-tour="page-add"
							type="button"
							variant="quiet"
							icon="plus"
							onclick={openAdd}
						>
							Add a section
						</Button>
					{/snippet}
					<DataTable
						{columns}
						{rows}
						rowKey={(r) => r.id}
						caption="Sections of {label}"
						rowmenu={(r) => [
							[{ label: 'Edit', icon: 'edit', onselect: () => edit(r.i) }],
							rowMenu(r)
						]}
					>
						{#snippet actions(r)}
							<Button
								type="button"
								variant="secondary"
								id="edit-{r.i}"
								aria-pressed={selected === r.i}
								aria-label="Edit section {r.name}"
								onclick={() => edit(r.i)}
							>
								Edit
							</Button>
							<Menu label="More" items={rowMenu(r)} />
						{/snippet}
						{#snippet empty()}
							<EmptyState variant="line" title="No sections yet. Add one to start." />
						{/snippet}
					</DataTable>
				</Card>

				<Card pad="lg" title="Search and sharing">
					<Field
						label="Page title"
						id="seo-title"
						bind:value={meta.seo.title}
						hint="Shown on the browser tab and in search results."
						error={seoProblems.get('seo.title') ?? null}
					/>
					<Field
						type="textarea"
						label="Description"
						id="seo-desc"
						rows={3}
						bind:value={meta.seo.description}
						hint={descHint}
					/>
					<PhotoPicker
						label="Share picture"
						id="seo-image"
						photos={data.photos}
						value={meta.seo.image}
						error={seoProblems.get('seo.image') ?? null}
						none="No picture: the hub's usual share card shows."
						onpick={(ref) => (meta.seo.image = ref)}
					/>
				</Card>
			{/snippet}

			{#snippet right()}
				<div bind:this={fieldsEl} tabindex="-1">
					<Card
						pad="lg"
						title={selected !== null && meta.blocks[selected]
							? `Section ${selected + 1}: ${BLOCKS[meta.blocks[selected].type].label}`
							: 'Change the words'}
					>
						{#snippet action()}
							{#if selected !== null}
								<Button type="button" variant="quiet" onclick={done}>Done</Button>
							{/if}
						{/snippet}
						{#if selected !== null && meta.blocks[selected]}
							{@const b = meta.blocks[selected]}
							<p>{BLOCKS[b.type].help}</p>
							{#key b.id}
								<FieldForm
									obj={b as unknown as Record<string, unknown>}
									fields={BLOCKS[b.type].fields}
									idBase="b-{b.id}"
									problems={selProblems}
									photos={data.photos}
									videos={data.videos}
								/>
							{/key}
						{:else}
							<p>
								Pick Edit on a section to change its words, links and pictures. Nothing goes live
								until you publish.
							</p>
						{/if}
					</Card>
				</div>

				<div bind:this={previewEl}>
					<Card tour="page-preview" pad="lg" title="Preview">
						{#snippet action()}
							<Segmented
								options={[
									{ value: 'phone', label: 'Phone' },
									{ value: 'desktop', label: 'Desktop' }
								]}
								bind:value={device}
								name="pe-device"
								legend="Preview size"
							/>
						{/snippet}
						<p>
							{dirty
								? 'The preview shows the last saved copy. Save and preview to see your changes.'
								: 'The saved copy, exactly as visitors would see it once published.'}
						</p>
						{#key previewKey}
							<PreviewFrame
								src="/preview/{data.slug}?v={previewKey}"
								title="Preview of {label}"
								device={device === 'phone' ? 'phone' : 'desktop'}
							/>
						{/key}
						<div class="form-row">
							<Button
								type="button"
								variant="secondary"
								onclick={() => ask('preview')}
								disabled={submitting || !dirty}
							>
								Save and preview
							</Button>
							<Button type="button" variant="quiet" onclick={() => previewKey++}>
								Reload the preview
							</Button>
						</div>
					</Card>
				</div>

				{#if data.canPublish}
					<div id="publish-later" data-tour="page-later">
						<Card pad="lg" title="Publish later">
							{#if data.schedule}
								<p>
									<strong>Goes live on {data.schedule.when}.</strong>
									Planned by {data.schedule.by}. Changes saved after it was planned wait for the
									next publish.
								</p>
								<form method="POST" action="?/cancelSchedule" use:enhance={submit}>
									<Button type="submit" variant="secondary" disabled={submitting}>
										Cancel the plan
									</Button>
								</form>
							{/if}
							{#if data.lastProblem && !data.schedule}
								<Notice bad>
									The publish planned for {data.lastProblem.when} did not happen. {data.lastProblem
										.problem}
								</Notice>
							{/if}
							<form method="POST" action="?/schedule" use:enhance={submit}>
								<p>
									{data.schedule ? 'Pick a new time to replace the plan. ' : ''}The saved copy goes
									live by itself at the time you pick, on the church's clock (Eastern time).
								</p>
								<div class="form-row">
									<Field label="Day" id="pl-date" name="date" type="date" required />
									<Field label="Time" id="pl-time" name="time" type="time" required />
								</div>
								{#if dirty}<p>Save your changes first: the plan takes the saved copy.</p>{/if}
								<Button
									type="submit"
									variant="secondary"
									disabled={submitting || dirty || !data.doc}
								>
									Publish at that time
								</Button>
							</form>
						</Card>
					</div>
				{/if}

				<HistoryTable
					revisions={data.revisions}
					words={actionWords}
					{submit}
					busy={submitting || dirty}
				/>
				{#if dirty && data.revisions.length}
					<p>Save your changes before bringing back an older version.</p>
				{/if}
			{/snippet}
		</TwoColumns>
	</EditorFrame>

	<form method="POST" action="?/save" use:enhance={submit}>
		<input type="hidden" name="meta" value={json} />
		<input type="hidden" name="baseUpdatedAt" value={base} />
		<input type="hidden" name="then" value={then} />
		<SaveSheet
			bind:open={saveOpen}
			bind:note
			{submitting}
			error={flash?.bad && saveOpen ? flash.text : null}
			id="pe-note"
			kind="page"
			submitLabel={then === 'publish'
				? 'Save and publish'
				: then === 'preview'
					? 'Save and preview'
					: 'Save'}
		/>
	</form>
</ContentEditor>

<form method="POST" action="?/publish" use:enhance={submit} bind:this={publishForm} hidden></form>

<Sheet bind:open={addOpen} title="Add a section">
	<Field
		type="select"
		label="Put it after"
		id="add-after"
		bind:value={addAfterStr}
		options={addOptions}
	/>
	<ChoiceList
		choices={BLOCK_TYPES.map((t) => ({ id: t, label: BLOCKS[t].label, help: BLOCKS[t].help }))}
		onpick={(id) => addBlock(id as BlockType)}
	/>
</Sheet>

<Sheet bind:open={removeOpen} title="Remove this section?">
	{#if removeAsk !== null && meta.blocks[removeAsk]}
		<p>
			Section {removeAsk + 1}, {BLOCKS[meta.blocks[removeAsk].type].label}, comes off the page when
			you save. It stays in the history, so an earlier version can bring it back.
		</p>
	{/if}
	{#snippet footer()}
		<Button
			type="button"
			variant="danger"
			onclick={() => removeAsk !== null && removeBlock(removeAsk)}
		>
			Remove it
		</Button>
		<Button type="button" variant="secondary" onclick={() => (removeOpen = false)}>Keep it</Button>
	{/snippet}
</Sheet>

<Sheet bind:open={guard.confirmLeave} title="Leave without saving?">
	<p>Your changes to {label} are not saved yet. If you leave now they are lost.</p>
	{#snippet footer()}
		<Button type="button" onclick={() => ((guard.confirmLeave = false), ask('save'))}>
			Save first
		</Button>
		<Button type="button" variant="secondary" onclick={() => (guard.confirmLeave = false)}>
			Keep editing
		</Button>
		<Button type="button" variant="danger" onclick={guard.leaveAnyway}>Leave without saving</Button>
	{/snippet}
</Sheet>
