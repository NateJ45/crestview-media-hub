<script lang="ts">
	// One public page in the page editor (docs/DESIGN.md "Page editor"), on the editor
	// template's focused bar: back, the page's name and the one action bar (Preview, Save draft,
	// Publish). Under it a workbench: a rail on the left holding ONE panel at a time (the
	// sections list, the fields of the section being edited, or one of the whole-page panels:
	// search and sharing, publish later, history, about) and the preview filling the rest. On a
	// phone the rail and the preview take turns (Edit / Preview). Save keeps a working copy (with
	// a note for the history); the preview shows that saved copy inside the public layout;
	// Publish (now or at a planned time) makes it what visitors see. Home can only be published
	// by an admin.
	import { onMount, tick, untrack } from 'svelte';
	import { backLink } from '#lib/back-link.js';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { reloadPage } from '#lib/reload.js';
	import {
		Badge,
		Button,
		ConfirmSheet,
		EmptyState,
		Field,
		FieldRow,
		IconButton,
		ListRow,
		Sheet
	} from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import HistoryList from '#lib/components/content/HistoryList.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import BlockPicker from '#lib/components/content/pages/BlockPicker.svelte';
	import DetailRows from '#lib/components/content/pages/DetailRows.svelte';
	import PageWorkbench from '#lib/components/content/pages/PageWorkbench.svelte';
	import PreviewStage from '#lib/components/content/pages/PreviewStage.svelte';
	import RailPanel from '#lib/components/content/pages/RailPanel.svelte';
	import SectionList from '#lib/components/content/pages/SectionList.svelte';
	import SeedCopy from '#lib/components/content/words/SeedCopy.svelte';
	import SaveSheet from '#lib/editor/SaveSheet.svelte';
	import { barActions, docState } from '#lib/editor/doc-state.js';
	import { focusWordsSoon } from '#lib/editor/find-words.js';
	import { toast } from '#lib/toast.svelte.js';
	import { shortDay } from '#lib/plan-words.js';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import { BLOCKS } from '#lib/blocks/registry.js';
	import type { BlockType, PageMeta } from '#lib/blocks/types.js';
	import {
		emptyBlock,
		firstWords,
		sectionName,
		insertedAfter,
		moved,
		type FieldProblem
	} from '#lib/blocks/edit.js';
	import FieldForm from './FieldForm.svelte';
	import PhotoPicker from './PhotoPicker.svelte';
	import { page as route } from '$app/state';
	import { fmtAgo, lastSaved } from '../../format.js';
	import type { PageProps } from './$types';

	type Then = 'save' | 'preview' | 'publish';
	type Panel = 'list' | 'section' | 'seo' | 'later' | 'history' | 'about';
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

	// "Edit this section" on the live page (site/EditHere) names one: its fields are open from the start.
	const asked = untrack(() => route.url.searchParams);
	const opened = untrack(() => meta.blocks.findIndex((b) => b.id === asked.get('section')));
	let panel = $state<Panel>(opened < 0 ? 'list' : 'section');
	let view = $state<'edit' | 'preview'>('edit');
	let railEl = $state<HTMLElement>();
	let selected = $state<number | null>(opened < 0 ? null : opened);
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
	// A narrow window starts on the phone picture: the wide page drawn 390px across is unreadable.
	// It reads no state, so it runs once, in the browser.
	$effect(() => {
		if (window.matchMedia('(max-width: 719px)').matches) device = 'phone';
	});
	let previewKey = $state(0);

	const label = $derived(data.info.label);
	// Opened from the live page: the back link returns there, to the section being edited.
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
	/** Show one panel in the rail and put the keyboard on its heading (or its first field). */
	async function show(next: Panel, first = false) {
		panel = next;
		view = 'edit';
		await tick();
		railEl?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'nearest' });
		const field = first
			? railEl?.querySelector<HTMLElement>('.body input, .body textarea, .body select')
			: null;
		(field ?? railEl?.querySelector<HTMLElement>('h2'))?.focus({ preventScroll: true });
	}
	function edit(i: number) {
		selected = i;
		void show('section');
	}
	/** Back to the sections list, with the keyboard on the row that was open. */
	async function done() {
		const i = selected;
		selected = null;
		panel = 'list';
		await tick();
		const btn = i === null ? null : document.getElementById(`edit-${i}`);
		btn?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'nearest' });
		(btn ?? railEl?.querySelector<HTMLElement>('h2'))?.focus({ preventScroll: true });
	}

	// Words highlighted on the live page: their field takes the focus with the words selected.
	onMount(() => (opened < 0 ? undefined : focusWordsSoon(asked.get('words'))));

	function moveBlock(i: number, by: -1 | 1) {
		meta.blocks = moved(meta.blocks, i, by);
		if (selected === i) selected = i + by;
		else if (selected === i + by) selected = i;
		problems = [];
	}
	function reorder(from: number, to: number) {
		const next = [...meta.blocks];
		const [b] = next.splice(from, 1);
		next.splice(to, 0, b);
		meta.blocks = next;
		problems = [];
	}
	function toggleHidden(i: number) {
		const b = meta.blocks[i];
		if (b.hidden) delete b.hidden;
		else b.hidden = true;
	}
	function removeBlock(i: number) {
		meta.blocks = meta.blocks.filter((_, j) => j !== i);
		if (selected === i) {
			selected = null;
			panel = 'list';
		} else if (selected !== null && selected > i) selected--;
		removeAsk = null;
		removeOpen = false;
		problems = [];
	}
	function askRemove(i: number) {
		removeAsk = i;
		removeOpen = true;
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
		edit(Math.min(after + 1, meta.blocks.length - 1));
	}

	// "What did you change?" is asked on Publish only (flow audit 8): a draft or a preview is
	// private, so it saves at once.
	let saveForm = $state<HTMLFormElement>();
	async function ask(next: Then) {
		then = next;
		if (next === 'publish') {
			saveOpen = true;
			return;
		}
		await tick();
		saveForm?.requestSubmit();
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
				await reloadPage();
				// A restore replaces the page; a save keeps what is on screen.
				if (d?.restored) {
					meta = copy(data.meta);
					selected = null;
					panel = 'list';
				}
				savedJson = d?.restored ? JSON.stringify(data.meta) : json;
				base = d?.updatedAt ?? data.doc?.updatedAt ?? base;
				flash = null;
				toast.show({ message: d?.message ?? 'Done.', tone: 'ok' });
				// Every save changes what the preview would show.
				previewKey++;
				if (d?.preview) view = 'preview';
			} else if (result.type === 'failure') {
				problems = d?.problems ?? [];
				if (d?.field !== 'note') saveOpen = false;
				flash = { text: d?.message ?? 'That did not work. Try again.', bad: true };
				const first = problems.find((p) => p.block !== null);
				if (first && first.block !== null) edit(first.block);
				else if (problems.some((p) => p.block === null && p.field)) void show('seo');
				else if (d?.field === 'when') void show('later');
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
	const rows = $derived(
		meta.blocks.map((b, i) => ({
			i,
			id: b.id,
			type: b.type,
			label: BLOCKS[b.type].label,
			words: firstWords(b),
			hidden: !!b.hidden,
			problem: blockProblems(i).length > 0
		}))
	);
	const hiddenCount = $derived(meta.blocks.filter((b) => b.hidden).length);
	const current = $derived(selected !== null ? (meta.blocks[selected] ?? null) : null);
	// The preview scrolls to the section being edited (every block keeps its id on the page).
	const previewSrc = $derived(
		`/preview/${data.slug}?v=${previewKey}${current ? `#${current.id}` : ''}`
	);
	const whoSees = $derived(
		live
			? 'Everyone who visits the site sees the published copy. Saved changes stay here until you publish.'
			: 'Visitors see the words built into the hub until a copy is published.'
	);
	const about = $derived([
		{ label: 'Status', value: dstate.label, tone: dstate.tone },
		{
			label: 'Last saved',
			value: data.doc ? savedWords.replace(/^(last )?saved\s+/i, '') : 'Nothing saved yet'
		},
		...(data.doc?.updatedBy ? [{ label: 'Edited by', value: data.doc.updatedBy }] : []),
		...(data.doc?.published
			? [
					{ label: 'Published', value: fmtAgo(data.doc.published.at) },
					{ label: 'Published by', value: data.doc.published.by }
				]
			: []),
		{ label: 'Who sees it', value: whoSees, wide: true }
	]);

	// Secondary only: Save, Publish and Preview are the bar's buttons.
	const menu = $derived([
		{ label: 'View the live page', href: data.info.path },
		{ label: 'About this page', onselect: () => void show('about') },
		...(data.revisions.length ? [{ label: 'History', onselect: () => void show('history') }] : [])
	]);
	// "On a day..." in the Publish menu: the Publish later panel, with the keyboard on the day.
	function planForADay() {
		void show('later', true);
	}
	function showPreview() {
		if (dirty) return ask('preview');
		previewKey++;
		view = 'preview';
	}
	const addOptions = $derived([
		{ value: '-1', label: 'The very top' },
		...meta.blocks.map((b, i) => ({
			value: String(i),
			label: `${i + 1}. ${BLOCKS[b.type].label}${firstWords(b, 30) ? `: ${firstWords(b, 30)}` : ''}`
		}))
	]);
	const backToList = { label: 'Sections', onclick: () => void done() };
	// The editor for formatted words is not part of this page's first load (FieldForm.svelte). It comes
	// straight after, so the first section opened usually finds it here.
	$effect(() => void import('#lib/editor/BlockEditor.svelte').catch(() => {}));
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<ContentEditor
	focus
	title={label}
	back={fromSite
		? { href: `${data.info.path}${current ? `#${current.id}` : ''}`, label: 'Back to the page' }
		: backLink(
				route.url,
				{ href: '/admin/content?show=pages', label: 'All pages' },
				'Back to your search'
			)}
	bar={{
		state: dstate,
		actions: acts,
		saved: savedLine,
		onSaveDraft: () => ask('save'),
		onPublish: () => (dirty ? ask('publish') : publishForm?.requestSubmit()),
		preview: { onclick: showPreview, switched: true },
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
	<PageWorkbench bind:view>
		{#snippet rail()}
			<div class="stack" bind:this={railEl} style="min-height: 0; flex: 1">
				{#if data.brokenCopy}
					<Notice bad>
						The saved copy of this page did not pass the checks, so the editor opened today's page
						instead. Saving replaces the broken copy.
					</Notice>
				{/if}
				{#if flash}<Notice bad={flash.bad}>{flash.text}</Notice>{/if}
				{#each pageProblems as p, i (i)}<Notice bad>{p.message}</Notice>{/each}

				{#if panel === 'section' && current && selected !== null}
					<RailPanel
						title="{selected + 1}. {sectionName(current) || BLOCKS[current.type].label}"
						sub={sectionName(current) ? BLOCKS[current.type].label : undefined}
						about={BLOCKS[current.type].help}
						back={backToList}
					>
						{#snippet action()}
							<IconButton
								icon="arrow-up"
								label="Edit the section above"
								disabled={selected === 0}
								onclick={() => selected !== null && edit(selected - 1)}
							/>
							<IconButton
								icon="arrow-down"
								label="Edit the section below"
								disabled={selected === meta.blocks.length - 1}
								onclick={() => selected !== null && edit(selected + 1)}
							/>
						{/snippet}
						{#if current.hidden}
							<Notice>
								This section is hidden, so visitors do not see it.
								<Button
									type="button"
									variant="quiet"
									size="sm"
									onclick={() => selected !== null && toggleHidden(selected)}
								>
									Show it on the page
								</Button>
							</Notice>
						{/if}
						{#key current.id}
							<FieldForm
								obj={current as unknown as Record<string, unknown>}
								fields={BLOCKS[current.type].fields}
								idBase="b-{current.id}"
								problems={selProblems}
								photos={data.photos}
								videos={data.videos}
							/>
						{/key}
						{#if !BLOCKS[current.type].fields.length}
							<p style="margin: 0; color: var(--ink2)">
								Nothing to type here: this section fills itself in.
							</p>
						{/if}
						{#snippet foot()}
							<Button type="button" variant="secondary" onclick={done}>Done</Button>
						{/snippet}
					</RailPanel>
				{:else if panel === 'seo'}
					<RailPanel
						title="Search and sharing"
						sub="What Google and a shared link show for this page."
						back={backToList}
					>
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
							rows={4}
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
						{#snippet foot()}
							<Button type="button" variant="secondary" onclick={done}>Done</Button>
						{/snippet}
					</RailPanel>
				{:else if panel === 'later' && data.canPublish}
					<RailPanel
						title="Publish later"
						sub="The saved copy goes live by itself at the time you pick."
						back={backToList}
					>
						{#if data.schedule}
							<Notice>
								<strong>Goes live on {data.schedule.when}.</strong>
								Planned by {data.schedule.by}. Changes saved after it was planned wait for the next
								publish.
							</Notice>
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
						<form method="POST" action="?/schedule" class="stack" use:enhance={submit}>
							<FieldRow>
								<Field label="Day" id="pl-date" name="date" type="date" required />
								<Field label="Time" id="pl-time" name="time" type="time" required />
							</FieldRow>
							<p style="margin: 0; font-size: var(--t-sm); color: var(--ink3)">
								{data.schedule ? 'A new time replaces the plan. ' : ''}Times are on the church's
								clock (Eastern time).
								{dirty ? 'Save your changes first: the plan takes the saved copy.' : ''}
								{!data.doc ? 'Save the page once before planning it.' : ''}
							</p>
							<div>
								<Button type="submit" disabled={submitting || dirty || !data.doc} busy={submitting}>
									Publish at that time
								</Button>
							</div>
						</form>
					</RailPanel>
				{:else if panel === 'history'}
					<RailPanel
						flush
						title="History"
						sub={dirty
							? 'Save your changes before bringing back an older version.'
							: 'Bringing one back fills the editor. Nothing goes live until you publish.'}
						back={backToList}
					>
						<HistoryList
							revisions={data.revisions}
							words={actionWords}
							thing={label}
							{submit}
							busy={submitting || dirty}
						/>
					</RailPanel>
				{:else if panel === 'about'}
					<RailPanel title="About this page" back={backToList}>
						<DetailRows rows={about} />
						<!-- It draws a QR code, which nobody needs until this panel is open. -->
						{#await import('#lib/components/SharePanel.svelte') then { default: SharePanel }}
							<SharePanel url="{route.url.origin}{data.info.path}" name={label} />
						{/await}
					</RailPanel>
				{:else}
					<RailPanel
						flush
						tour="page-sections"
						title="Sections"
						sub="{meta.blocks.length} on this page, top to bottom{hiddenCount
							? `, ${hiddenCount} hidden`
							: ''}"
					>
						{#snippet action()}
							<Button
								data-tour="page-add"
								type="button"
								variant="secondary"
								size="sm"
								icon="plus"
								onclick={openAdd}
							>
								Add
							</Button>
						{/snippet}
						{#if data.seed}<SeedCopy missing={data.seed.missing} />{/if}
						{#if !data.canPublish}
							<p
								style="margin: 0; padding: var(--s-3) var(--s-4); border-bottom: 1px solid var(--ln); font-size: var(--t-sm); color: var(--ink2)"
							>
								<Icon name="lock" size={14} />
								{isHome
									? 'Only an admin can publish Home. Save your changes and an admin can publish them.'
									: 'Save your changes and someone who can publish pages will make them live.'}
							</p>
						{/if}
						{#if rows.length}
							<SectionList
								{rows}
								{selected}
								page={label}
								onedit={edit}
								onmove={moveBlock}
								onreorder={reorder}
								ontoggle={toggleHidden}
								onremove={askRemove}
							/>
						{:else}
							<EmptyState variant="line" title="No sections yet. Add one to start." />
						{/if}
						<p
							style="margin: 0; padding: var(--s-4) var(--s-4) var(--s-1); font-size: var(--t-sm); font-weight: var(--w-semi); color: var(--ink3)"
						>
							The whole page
						</p>
						<ListRow
							as="button"
							title="Search and sharing"
							meta={meta.seo.title || 'No page title yet'}
							onclick={() => void show('seo')}
						>
							{#snippet status()}
								{#if seoProblems.size}<Badge tone="warn">Needs fixing</Badge>{/if}
							{/snippet}
						</ListRow>
						{#if data.canPublish}
							<div data-tour="page-later">
								<ListRow
									as="button"
									title="Publish later"
									meta={data.schedule ? `Goes live ${data.schedule.when}` : 'Nothing planned'}
									onclick={() => void show('later')}
								/>
							</div>
						{/if}
						{#if data.revisions.length}
							<div data-tour="history">
								<ListRow
									as="button"
									title="History"
									meta="{data.revisions.length} change{data.revisions.length === 1
										? ''
										: 's'} kept. Any one can be brought back."
									onclick={() => void show('history')}
								/>
							</div>
						{/if}
						<ListRow
							as="button"
							title="About this page"
							meta={data.doc ? `${dstate.label}. ${savedWords}` : 'Nothing saved yet'}
							onclick={() => void show('about')}
						/>
					</RailPanel>
				{/if}
			</div>
		{/snippet}

		{#snippet stage()}
			<PreviewStage
				src={previewSrc}
				title="Preview of {label}"
				bind:device
				{dirty}
				busy={submitting}
				never={!data.doc}
				onsave={() => ask('preview')}
				onreload={() => previewKey++}
			/>
		{/snippet}
	</PageWorkbench>

	<!-- Out of the flow: it holds only hidden fields and the sheet, so it must add no row. -->
	<form
		method="POST"
		action="?/save"
		style="position: absolute"
		use:enhance={submit}
		bind:this={saveForm}
	>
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

<Sheet
	bind:open={addOpen}
	title="Add a section"
	subtitle="Pick what it looks like. You fill in its words next."
	size="tall"
>
	<div class="stack">
		<Field
			type="select"
			label="Put it after"
			id="add-after"
			bind:value={addAfterStr}
			options={addOptions}
		/>
		<BlockPicker onpick={addBlock} />
	</div>
</Sheet>

<ConfirmSheet
	bind:open={removeOpen}
	title="Remove this section?"
	body={removeAsk !== null && meta.blocks[removeAsk]
		? `Section ${removeAsk + 1}, ${BLOCKS[meta.blocks[removeAsk].type].label}, comes off the page when you save. It stays in the history, so an earlier version can bring it back.`
		: ''}
	confirmLabel="Remove it"
	cancelLabel="Keep it"
	tone="danger"
	onconfirm={() => removeAsk !== null && removeBlock(removeAsk)}
/>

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
