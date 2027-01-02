<script lang="ts">
	// The guide editor (existing guide and /admin/wiki/new) as its own calm, full-height
	// screen: the admin layout drops its sidebar, header and tab bar here. A slim sticky bar
	// (back, title, save state, Preview, Save, a quiet menu), then the writing column with the
	// title and summary, Page details in a drawer, and the body editor with its sticky toolbar.
	// Save draft keeps the words for the team to review later (readers keep the published guide);
	// Publish asks "What did you change?" in a small sheet (one tap answers or your own words)
	// and makes the words live. A new guide is created as a draft.
	// Drafts autosave to this browser every 3 seconds; leaving with unsaved changes asks
	// first; a save that lost a race keeps the person's text. Ctrl or Cmd+S saves.
	import { onMount, tick, untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { Button, Field, Sheet, StatusChip } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
	import ChoiceGroup from '#lib/components/ChoiceGroup.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import TourSlot from '#lib/components/tours/TourSlot.svelte';
	import BlockEditor from '#lib/editor/BlockEditor.svelte';
	import SaveSheet from '#lib/editor/SaveSheet.svelte';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import { autogrow } from '#lib/editor/autogrow.js';
	import {
		draftIsFresh,
		draftKey,
		latestDraft,
		pruneDrafts,
		sameContent,
		writeDraft,
		type Draft,
		type DraftFields,
		type DraftStore
	} from '#lib/wiki/drafts.js';
	import { SAVE_WORDS, isApple, saveState, shortcut } from '#lib/editor/mode.js';
	import { detailsLine } from '#lib/wiki/details-line.js';
	import { uploadWikiPicture } from '#lib/wiki/upload.js';
	import { suggestSlug } from '#lib/wiki/tree-edit.js';
	import { AREAS, JOBS, WIKI_LIMITS, areaLabel } from '#lib/wiki/types.js';
	import EditorFrame from '#lib/components/content/EditorFrame.svelte';
	import SharePanel from '#lib/components/SharePanel.svelte';
	import { page } from '$app/state';
	import { safeFrom } from '#lib/back-link.js';
	import { keepQuery } from '#lib/keep-query.js';
	import { fmtStamp, lastSaved } from '../../format.js';
	import type { PageProps } from './$types';

	type FormShape = {
		ok?: boolean;
		message?: string;
		stale?: boolean;
		updatedAt?: string;
		errors?: Record<string, string | undefined>;
		values?: Partial<DraftFields> & { symptomsText?: string };
	} | null;

	let { data, form }: Pick<PageProps, 'data' | 'form'> = $props();
	const f = $derived(form as FormShape);
	const isNew = $derived(data.mode === 'new');
	const errors = $derived(f?.errors ?? {});
	// The details drawer opens by itself when one of its fields needs fixing.
	const detailErrors = $derived(
		!!(errors.area || errors.symptoms || errors.ask || errors.parentId || errors.slug)
	);

	// ---- State, started from the saved page (or what a failed submit sent back) ----

	const fromPage = (): DraftFields => {
		const p = data.page;
		return {
			title: p?.title ?? data.startTitle,
			summary: p?.summary ?? '',
			area: p?.area ?? (data.limited ? 'worship' : ''),
			jobs: p ? [...p.jobs] : [],
			symptoms: p ? p.symptoms.join('\n') : '',
			ask: p?.ask ?? '',
			body: p?.body ?? '',
			slug: '',
			parentId: data.parentId,
			note: ''
		};
	};
	// State, so "Not saved yet" clears the moment a save lands (not on the next key press).
	let saved = $state.raw<DraftFields>(untrack(fromPage));
	const start: DraftFields = untrack(() => {
		const v = form && (form as FormShape)?.values;
		if (!v) return fromPage();
		return {
			...fromPage(),
			...v,
			symptoms: v.symptomsText ?? v.symptoms ?? '',
			jobs: v.jobs ?? []
		};
	});

	let title = $state(start.title);
	let summary = $state(start.summary);
	let area = $state(start.area);
	let jobs = $state<string[]>(start.jobs);
	let symptoms = $state(start.symptoms);
	let ask = $state(start.ask);
	let body = $state(start.body);
	let slug = $state(start.slug);
	let slugTouched = $state(!!start.slug);
	let parentId = $state(start.parentId);
	let note = $state(start.note);
	let base = $state(untrack(() => data.page?.updatedAt ?? ''));
	/** Which action the form posts: Save draft or Publish (the create action is for new guides). */
	let intent = $state<'save' | 'publish'>('save');
	let hasDraftNow = $state(untrack(() => !!data.page?.hasDraft));
	let neverPubNow = $state(untrack(() => !!data.page?.neverPublished));
	let justPublished = $state(false);
	let copied = $state(false);

	const fields = (): DraftFields => ({
		title,
		summary,
		area,
		jobs: [...jobs],
		symptoms,
		ask,
		body,
		slug,
		parentId,
		note
	});
	const dirty = $derived(!sameContent(fields(), saved));

	/** The guides a person can link to from the editor. */
	const links = $derived(
		data.choices
			.filter((c) => c.published)
			.map((c) => ({ id: c.id, title: c.title, href: `/wiki/${c.slug}`, depth: c.depth }))
	);
	const parentSlug = $derived(data.choices.find((c) => c.id === parentId)?.slug ?? '');
	// The web address follows the title until the person edits it.
	$effect(() => {
		if (isNew && !slugTouched) slug = suggestSlug(parentSlug, title);
	});

	function load(d: DraftFields) {
		title = d.title;
		summary = d.summary;
		area = d.area;
		jobs = [...d.jobs];
		symptoms = d.symptoms;
		ask = d.ask;
		body = d.body;
		if (isNew) {
			slug = d.slug;
			slugTouched = !!d.slug;
			parentId = d.parentId;
		}
	}

	// ---- Drafts, the clock, leaving ----

	const pageId = untrack(() => data.page?.id ?? 'new');
	let store: DraftStore | null = null;
	let pending = $state<{ draft: Draft; older: boolean } | null>(null);
	let draftKept = $state(false);
	let savedAt = $state<number | null>(null);
	let now = $state(Date.now());
	let submitting = $state(false);
	let confirmDiscard = $state(false);

	const key = () => draftKey(pageId, base);

	onMount(() => {
		try {
			store = window.localStorage;
		} catch {
			store = null;
		}
		if (store && !f?.values) {
			const found = latestDraft(store, pageId, key());
			if (found && draftIsFresh(found.draft, saved))
				pending = { draft: found.draft, older: found.olderVersion };
		}
		const autosave = setInterval(() => {
			if (!store || pending || !dirty || submitting) return;
			draftKept = writeDraft(store, key(), fields());
			pruneDrafts(store, pageId, key());
		}, 3000);
		const clock = setInterval(() => (now = Date.now()), 20_000);
		return () => {
			clearInterval(autosave);
			clearInterval(clock);
		};
	});

	function clearDrafts() {
		if (store) pruneDrafts(store, pageId);
		draftKept = false;
	}
	function keepDraft() {
		if (pending) load(pending.draft);
		pending = null;
	}
	function dropDraft() {
		clearDrafts();
		pending = null;
	}
	function discard() {
		load(saved);
		note = '';
		clearDrafts();
		confirmDiscard = false;
	}

	// Leaving with unsaved changes asks first (the sheet below); closing the tab asks the browser.
	const guard = useUnsavedGuard(() => dirty);

	const submit: SubmitFunction = () => {
		submitting = true;
		return async ({ result, update }) => {
			submitting = false;
			if (result.type === 'success') {
				const d = result.data as
					{ updatedAt?: string; published?: boolean; neverPublished?: boolean } | undefined;
				if (d?.updatedAt) base = d.updatedAt;
				if (d?.published) {
					hasDraftNow = false;
					neverPubNow = false;
					justPublished = true;
				} else {
					hasDraftNow = !d?.neverPublished;
					neverPubNow = !!d?.neverPublished;
					justPublished = false;
				}
				saved = fields();
				note = '';
				savedAt = Date.now();
				saveOpen = false;
				clearDrafts();
			} else if (result.type === 'redirect') {
				guard.allowLeaving();
				clearDrafts();
			}
			await update({ reset: false });
		};
	};

	// ---- The focused screen: save state, preview, drawer, save sheet, menu, keys ----

	let formEl = $state<HTMLFormElement>();
	let editor = $state<{ openHelp: () => void }>();
	let tab = $state<'write' | 'preview'>('write');
	/** Formatted as you type, or the plain Markdown (BlockEditor switches it for some pages). */
	let mode = $state<'rich' | 'markdown'>('rich');
	let detailsOpen = $state(false);
	let saveOpen = $state(false);
	let menuOpen = $state(false);
	let menuWrap = $state<HTMLElement>();
	let apple = $state(false);
	onMount(() => (apple = isApple(navigator.platform || navigator.userAgent)));

	const ss = $derived(saveState({ dirty, submitting, isNew }));
	// "Last saved 5 minutes ago": from this session's save, else from when the guide was last saved.
	const savedIso = $derived(
		savedAt ? new Date(savedAt).toISOString() : isNew ? '' : (data.page?.updatedAt ?? '')
	);
	const stateWords = $derived(
		ss === 'saved' ? lastSaved(savedIso, now) || SAVE_WORDS.saved : SAVE_WORDS[ss]
	);
	const frameState = $derived(
		isNew
			? { label: 'Not created yet', tone: 'neutral' as const }
			: data.page!.archivedAt
				? { label: 'Archived', tone: 'neutral' as const }
				: neverPubNow
					? { label: 'Draft', tone: 'neutral' as const }
					: hasDraftNow || dirty
						? { label: 'Live, with unpublished changes', tone: 'warn' as const }
						: { label: 'Live', tone: 'ok' as const }
	);
	const seen = $derived(
		isNew
			? 'A new guide starts as a draft. The team sees it once you publish it.'
			: data.page!.archivedAt
				? 'Nobody on the team sees it while it is archived.'
				: neverPubNow
					? 'Nobody on the team can read it until you publish it.'
					: `Everyone on the team who signs in can read it${areaLabel(area) ? `, under ${areaLabel(area)}` : ''}${hasDraftNow || dirty ? ', as last published. Saved changes wait until you publish' : ''}.`
	);
	// The one word in the bar for where the guide stands for the team: never the same as "saved".
	const standing = $derived(
		isNew
			? { state: 'state-draft', label: 'New draft' }
			: data.page!.archivedAt
				? { state: 'state-archived', label: 'Archived' }
				: neverPubNow
					? { state: 'state-draft', label: 'Draft, not published' }
					: hasDraftNow || dirty
						? { state: 'state-unpublished', label: 'Live, changes not published' }
						: { state: 'state-live', label: 'Live' }
	);
	const stateMore = $derived(
		ss === 'unsaved' && draftKept ? 'A copy is kept on this computer.' : ''
	);

	$effect(() => {
		if (detailErrors) detailsOpen = true;
	});
	$effect(() => {
		if (errors.note) {
			intent = 'publish';
			saveOpen = true;
		}
	});

	/** Save draft (or create the guide as a draft): no question asked. */
	async function saveDraftNow() {
		menuOpen = false;
		if (submitting || (!isNew && !dirty)) return;
		saveOpen = false;
		intent = 'save';
		await tick();
		formEl?.requestSubmit();
	}
	/** Publish asks "What did you change?" first, except the first time. */
	async function askPublish() {
		menuOpen = false;
		if (submitting || isNew) return;
		intent = 'publish';
		if (neverPubNow) {
			note = 'First version';
			await tick();
			formEl?.requestSubmit();
			return;
		}
		saveOpen = true;
		await tick();
		document.getElementById('g-note')?.focus();
	}
	function publishNow() {
		intent = 'publish';
		formEl?.requestSubmit();
	}
	const canPublish = $derived(!isNew && (dirty || hasDraftNow || neverPubNow));
	const guideUrl = $derived(data.page ? `${page.url.origin}/wiki/${data.page.slug}` : '');
	async function copyLink() {
		try {
			await navigator.clipboard.writeText(guideUrl);
			copied = true;
			setTimeout(() => (copied = false), 3000);
		} catch {
			/* the link is also in the Sharing panel */
		}
	}

	function globalKeys(e: KeyboardEvent) {
		if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 's') {
			e.preventDefault();
			if (saveOpen && note.trim()) publishNow();
			else void saveDraftNow();
		}
		if (e.key === 'Escape' && menuOpen) {
			menuOpen = false;
			menuWrap?.querySelector<HTMLButtonElement>('.fx-more')?.focus();
		}
	}
	// Enter in a one-line field never sends the form by surprise; in the publish sheet it does publish.
	function formKeys(e: KeyboardEvent) {
		const t = e.target as HTMLElement;
		if (e.key === 'Enter' && t.tagName === 'INPUT' && !t.closest('.save-sheet')) e.preventDefault();
	}
	function outside(e: PointerEvent) {
		if (menuOpen && menuWrap && !menuWrap.contains(e.target as Node)) menuOpen = false;
	}
	function fromMenu(fn: () => void) {
		menuOpen = false;
		fn();
	}

	// Opened from the guide itself ("Edit" on /wiki/..., `?from=guide`): back to it. From a course's
	// or a path's editor or a lesson (`?from=<its address>`): back to that. Anywhere else: All guides.
	const back = $derived.by(() => {
		const from = safeFrom(page.url);
		if (!isNew && page.url.searchParams.get('from') === 'guide')
			return { href: `/wiki/${data.page!.slug}`, words: 'Back to the guide' };
		if (from?.startsWith('/admin/courses/')) return { href: from, words: 'Back to the course' };
		if (from?.startsWith('/admin/paths/')) return { href: from, words: 'Back to the path' };
		if (from?.startsWith('/my/learn/c/')) return { href: from, words: 'Back to the lesson' };
		return { href: '/admin/wiki?kind=guides', words: 'All guides' };
	});
	const pageTitle = $derived(title.trim() || (isNew ? 'New guide' : data.page!.title));
	// Typing again clears the "Published" line.
	$effect(() => {
		if (dirty) justPublished = false;
	});
	const details = $derived(detailsLine({ area, jobs, ask }));
</script>

<svelte:window onbeforeunload={guard.onUnload} onkeydown={globalKeys} onpointerdown={outside} />
<Seo title={isNew ? 'New guide' : `Editing ${data.page!.title}`} noindex />

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<form
	bind:this={formEl}
	method="POST"
	action={isNew ? '?/create' : keepQuery(page.url, intent)}
	use:enhance={submit}
	class="fx"
	onkeydown={formKeys}
>
	<input type="hidden" name="baseUpdatedAt" value={base} />

	<header class="fx-bar">
		<a class="fx-back" href={back.href} aria-label={back.words}>
			<span class="flip" aria-hidden="true"><Icon name="arrow-right" size={22} /></span>
			<span class="fx-back-w">{back.words}</span>
		</a>
		<div class="fx-id">
			<span class="fx-title">{pageTitle}</span>
			<span data-tour="guide-standing">
				<StatusChip state={standing.state} label={standing.label} />
			</span>
			<span
				class="fx-state"
				class:dirty={ss === 'unsaved'}
				role="status"
				title={stateMore}
				data-tour="guide-state"
			>
				<i class="dot" aria-hidden="true"></i>{stateWords}{#if stateMore}<span
						class="visually-hidden"
					>
						. {stateMore}
					</span>{/if}
			</span>
		</div>
		<button
			type="button"
			class="fx-btn fx-preview"
			data-tour="guide-preview"
			class:always={mode === 'rich'}
			aria-pressed={tab === 'preview'}
			onclick={() => (tab = tab === 'preview' ? 'write' : 'preview')}
		>
			<Icon name={tab === 'preview' ? 'edit' : 'book'} size={20} />
			<span class="fx-w">{tab === 'preview' ? 'Write' : 'Preview'}</span>
		</button>
		<button
			type="button"
			class="fx-btn fx-draft"
			data-tour="guide-save"
			disabled={submitting || (!isNew && !dirty)}
			data-tip="Save draft ({shortcut('s', apple)})"
			onclick={saveDraftNow}
		>
			{#if submitting && intent === 'save'}Saving{:else if isNew}Create<span class="fx-w">
					the draft
				</span>{:else}Save<span class="fx-w"> draft</span>{/if}
		</button>
		{#if !isNew}
			<button
				type="button"
				class="fx-btn fx-save"
				data-tour="guide-publish"
				disabled={submitting || !canPublish}
				title={canPublish ? undefined : 'Nothing new to publish'}
				onclick={askPublish}
			>
				{#if submitting && intent === 'publish'}Publishing{:else}Publish{/if}
			</button>
		{/if}
		<TourSlot part="help" />
		<div class="fx-menu" bind:this={menuWrap}>
			<button
				type="button"
				class="fx-btn fx-more"
				data-tour="guide-more"
				aria-haspopup="menu"
				aria-expanded={menuOpen}
				onclick={() => (menuOpen = !menuOpen)}
			>
				<Icon name="menu" size={22} />
				<span class="visually-hidden">More: page details, history, move, archive</span>
			</button>
			{#if menuOpen}
				<div class="fx-list" role="menu" aria-label="More">
					<button
						type="button"
						role="menuitem"
						onclick={() => fromMenu(() => (detailsOpen = true))}
					>
						<Icon name="list" size={20} />Page details
					</button>
					<button type="button" role="menuitem" onclick={() => fromMenu(() => editor?.openHelp())}>
						<Icon name="bulb" size={20} />How to write a guide
					</button>
					{#if !isNew}
						{#if !neverPubNow}
							<a role="menuitem" href="/wiki/{data.page!.slug}">
								<Icon name="book" size={20} />View as the team sees it
							</a>
						{/if}
						<a role="menuitem" href="/admin/wiki/{data.page!.id}/history">
							<Icon name="clock" size={20} />History
						</a>
						<a role="menuitem" href="/admin/wiki?kind=guides&move={data.page!.id}">
							<Icon name="route" size={20} />Move this guide
						</a>
						{#if !data.page!.archivedAt}
							<a role="menuitem" href="/admin/wiki?kind=guides&archive={data.page!.id}">
								<Icon name="arrow-down" size={20} />Archive this guide
							</a>
						{/if}
					{/if}
					<button
						type="button"
						role="menuitem"
						disabled={!dirty || submitting}
						onclick={() => fromMenu(() => (confirmDiscard = true))}
					>
						<Icon name="close" size={20} />Discard changes
					</button>
				</div>
			{/if}
		</div>
	</header>

	<EditorFrame
		wide={mode !== 'rich'}
		bare
		state={frameState}
		saved={isNew ? 'Not saved yet' : lastSaved(savedIso, now)}
		by={data.page?.updatedBy ?? ''}
		visibility={seen}
		label="About this guide"
	>
		{#snippet sharing()}
			{#if isNew}
				<p>Create the draft, then publish it, to get a link to share.</p>
			{:else if neverPubNow}
				<p>Publish the guide to get a link to share.</p>
			{:else}
				<SharePanel url="{page.url.origin}/wiki/{data.page!.slug}" name={title || 'this guide'} />
			{/if}
		{/snippet}
		<BlockEditor
			bind:this={editor}
			bind:value={body}
			bind:tab
			bind:mode
			{links}
			upload={uploadWikiPicture}
			maxImageBytes={WIKI_LIMITS.assetBytes}
			error={errors.body}
			previewTitle={title}
			previewSummary={summary}
		>
			{#snippet lead()}
				<div class="lead">
					{#if !isNew && data.page!.archivedAt}
						<p class="banner warn" role="status">
							This guide is archived, so the team cannot see it. Bring it back from Archived guides
							on the list.
						</p>
					{/if}
					{#if pending}
						<div class="banner" role="status">
							<p>
								You have changes from {fmtStamp(new Date(pending.draft.savedAt).toISOString())} that were
								not saved.
								{#if pending.older}
									They were started from an older version of this guide, so check them before you
									save.
								{/if}
							</p>
							<div class="row">
								<Button type="button" onclick={keepDraft}>Keep them</Button>
								<Button type="button" variant="secondary" onclick={dropDraft}>
									Throw them away
								</Button>
							</div>
						</div>
					{/if}
					{#if justPublished && !isNew}
						<div class="banner" role="status">
							<p>Published. The team now sees this version.</p>
							<div class="row">
								<Button type="button" variant="secondary" onclick={copyLink}>
									{copied ? 'Link copied' : 'Copy link'}
								</Button>
								<Button href={`/wiki/${data.page!.slug}`} variant="secondary">
									Back to the guide
								</Button>
							</div>
						</div>
					{/if}
					{#if f?.message && !f.ok}
						<p class="banner {f.stale ? 'warn' : 'bad'}" role="alert">{f.message}</p>
					{/if}

					<label class="lbl" for="g-title">Title</label>
					<!-- Textareas that grow, so a long title or summary wraps instead of being cut off. -->
					<textarea
						id="g-title"
						name="title"
						class="t-in"
						rows="1"
						use:autogrow={title}
						bind:value={title}
						maxlength={WIKI_LIMITS.title}
						required
						autocomplete="off"
						placeholder="What is this guide for?"
						aria-invalid={errors.title ? 'true' : undefined}
						aria-describedby={errors.title ? 'g-title-err' : undefined}></textarea>
					{#if errors.title}<p class="ferr" id="g-title-err">{errors.title}</p>{/if}
					<label class="lbl" for="g-summary">One-line summary</label>
					<textarea
						id="g-summary"
						name="summary"
						class="s-in"
						rows="1"
						use:autogrow={summary}
						bind:value={summary}
						maxlength={WIKI_LIMITS.summary}
						autocomplete="off"
						placeholder="Shown under the title, so people know it is the right guide"
						aria-invalid={errors.summary ? 'true' : undefined}></textarea>
					{#if errors.summary}<p class="ferr">{errors.summary}</p>{/if}
					<button
						type="button"
						class="details"
						class:bad={detailErrors}
						onclick={() => (detailsOpen = true)}
					>
						<Icon name="list" size={20} />
						<span class="d-words">
							<span class="d-title">Page details</span><span class="d-sub">{details}</span>
						</span>
						<span class="d-chev" aria-hidden="true"><Icon name="chevron" size={18} /></span>
					</button>
				</div>
			{/snippet}
		</BlockEditor>
	</EditorFrame>

	<Sheet bind:open={detailsOpen} side="right" title="Page details">
		<p class="sheet-p">Where the guide sits and how people find it. Saved with the guide.</p>
		<Field label="Section" id="g-area" error={errors.area}>
			{#snippet children(a)}
				<select class="input" name="area" bind:value={area} {...a}>
					<!-- The worship leader may use the Band and booth section only. -->
					{#if !data.limited}<option value="">No section</option>{/if}
					{#each data.limited ? AREAS.filter((ar) => ar.id === 'worship') : AREAS as ar (ar.id)}
						<option value={ar.id}>{ar.label}</option>
					{/each}
				</select>
			{/snippet}
		</Field>

		<ChoiceGroup
			legend="Jobs it helps"
			hint="It shows on those jobs' pages. Pick none for everyone."
		>
			{#each JOBS as j (j.id)}
				<ChoiceChip
					type="checkbox"
					name="jobs"
					value={j.id}
					label={j.label}
					checked={jobs.includes(j.id)}
					onchange={() =>
						(jobs = jobs.includes(j.id) ? jobs.filter((x) => x !== j.id) : [...jobs, j.id])}
				/>
			{/each}
		</ChoiceGroup>

		<Field
			label="What people might type when it goes wrong"
			id="g-symptoms"
			hint="One phrase per line, in their own words. For example: no sound from the speakers. Search uses these first."
			error={errors.symptoms}
		>
			{#snippet children(a)}
				<textarea class="input" name="symptoms" rows="4" bind:value={symptoms} {...a}></textarea>
			{/snippet}
		</Field>

		<Field
			label="Who to ask"
			id="g-ask"
			name="ask"
			hint="Shown at the bottom of the guide, for example: Jordan."
			bind:value={ask}
			error={errors.ask}
			maxlength={WIKI_LIMITS.ask}
			autocomplete="off"
		/>

		{#if isNew}
			<Field label="Where it goes" id="g-parent" error={errors.parentId}>
				{#snippet children(a)}
					<select class="input" name="parentId" bind:value={parentId} {...a}>
						<option value="">Top level</option>
						{#each data.choices as c (c.id)}
							<option value={c.id}>{'  '.repeat(c.depth)}{c.title}</option>
						{/each}
					</select>
				{/snippet}
			</Field>
			<Field
				label="Web address"
				id="g-slug"
				name="slug"
				hint="Fills in from the title. It does not change later, so links keep working."
				bind:value={slug}
				error={errors.slug}
				oninput={() => (slugTouched = true)}
				autocomplete="off"
				autocapitalize="off"
				spellcheck={false}
			/>
		{/if}
		{#snippet footer()}
			<Button type="button" onclick={() => (detailsOpen = false)}>Done</Button>
		{/snippet}
	</Sheet>

	{#if !isNew}
		<SaveSheet
			bind:open={saveOpen}
			bind:note
			{submitting}
			error={errors.note}
			id="g-note"
			intro="A few words for the history, so the team can see what is new. Publishing makes the guide live for everyone."
			submitLabel="Publish the guide"
			kind="guide"
		/>
	{/if}
</form>

<Sheet bind:open={confirmDiscard} title="Throw away your changes?">
	<p>
		{isNew
			? 'Everything you have written on this page will be cleared.'
			: 'Your words go back to how they were when you opened this page. Anything already saved or published is not touched.'}
	</p>
	{#snippet footer()}
		<Button type="button" variant="danger" onclick={discard}>Yes, throw them away</Button>
		<Button type="button" variant="secondary" onclick={() => (confirmDiscard = false)}>
			Keep writing
		</Button>
	{/snippet}
</Sheet>

<Sheet bind:open={guard.confirmLeave} title="Leave without saving?">
	<p>
		Your changes are not saved yet. A copy is kept on this computer, so they come back when you open
		this guide again.
	</p>
	{#snippet footer()}
		<Button type="button" onclick={() => ((guard.confirmLeave = false), void saveDraftNow())}>
			Save first
		</Button>
		<Button type="button" variant="secondary" onclick={() => (guard.confirmLeave = false)}>
			Keep writing
		</Button>
		<Button type="button" variant="danger" onclick={guard.leaveAnyway}>Leave without saving</Button>
	{/snippet}
</Sheet>

<style>
	/* The focused writing screen (docs/DESIGN.md "Focused writing"). */
	.fx {
		--fx-top: 64px;
		min-height: 100dvh;
		display: flex;
		flex-direction: column;
	}
	.fx-bar {
		position: sticky;
		top: 0;
		z-index: var(--z-sticky);
		display: flex;
		align-items: center;
		gap: var(--s-2);
		height: var(--fx-top);
		padding: 0 var(--gutter);
		background: var(--sf);
		border-bottom: 1px solid var(--ln);
	}
	.fx-back {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: var(--tap);
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-3) 0 var(--s-2);
		border-radius: var(--r-sm);
		color: var(--acc);
		font-weight: var(--w-bold);
		text-decoration: none;
		white-space: nowrap;
		transition: background var(--dur-1) var(--press);
	}
	.fx-back:hover {
		background: var(--accbg);
	}
	.flip {
		display: inline-flex;
		transform: scaleX(-1);
	}
	.fx-id {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: baseline;
		gap: var(--s-3);
		padding-left: var(--s-2);
		border-left: 1px solid var(--ln);
	}
	.fx-title {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: var(--w-bold);
	}
	.fx-state {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		flex-shrink: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
		white-space: nowrap;
	}
	.dot {
		width: 8px;
		height: 8px;
		border-radius: var(--r-pill);
		background: var(--ink3);
		transition: background var(--dur-2) var(--ease-out);
	}
	.fx-state.dirty {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.fx-state.dirty .dot {
		background: var(--warn);
	}
	.fx-btn {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-2);
		min-width: var(--tap);
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border: 1px solid var(--ln2);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		font-weight: var(--w-bold);
		white-space: nowrap;
		cursor: pointer;
		transition:
			transform var(--dur-1) var(--press),
			background var(--dur-1) var(--press);
	}
	.fx-btn:hover:not(:disabled) {
		background: var(--accbg);
	}
	.fx-btn:active:not(:disabled) {
		transform: scale(0.97);
	}
	.fx-btn:focus-visible,
	.fx-back:focus-visible,
	.fx-list :is(a, button):focus-visible,
	.details:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.fx-preview[aria-pressed='true'] {
		background: var(--accbg);
		border-color: var(--acc);
	}
	.fx-save {
		min-height: var(--btn-h);
		padding: 0 var(--s-5);
		border-color: var(--acc);
		background: var(--acc);
		color: var(--sf);
	}
	.fx-save:hover:not(:disabled) {
		background: var(--acc);
		filter: brightness(1.08);
	}
	.fx-save:disabled {
		cursor: default;
		opacity: 0.55;
	}

	.fx-more {
		padding: 0;
		border-color: transparent;
	}
	.fx-menu {
		position: relative;
	}
	.fx-list {
		position: absolute;
		right: 0;
		top: calc(100% + var(--s-2));
		z-index: var(--z-menu);
		display: flex;
		flex-direction: column;
		min-width: 17rem;
		padding: var(--s-2);
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--e-3);
		animation: fx-in var(--dur-2) var(--ease-out);
	}
	@keyframes fx-in {
		from {
			opacity: 0;
			transform: translateY(-4px);
		}
	}
	.fx-list :is(a, button) {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
		text-align: left;
		text-decoration: none;
		cursor: pointer;
	}
	.fx-list :is(a, button):hover:not(:disabled) {
		background: var(--accbg);
	}
	.fx-list button:disabled {
		color: var(--ink3);
		cursor: default;
	}
	/* From 1280px the preview sits beside the writing, so the toggle is not needed. */
	@media (min-width: 1280px) {
		.fx-preview:not(.always) {
			display: none;
		}
	}
	@media (max-width: 1023.98px) {
		.fx-title {
			display: none;
		}
		.fx-id {
			border-left: 0;
			padding-left: 0;
		}
	}
	/* Phones: the bar keeps to what fits. */
	@media (max-width: 639.98px) {
		.fx {
			--fx-top: 60px;
		}
		.fx-bar {
			gap: var(--s-1);
			padding: 0 var(--s-2);
		}
		.fx-back-w {
			display: none;
		}
		.fx-back {
			padding: 0 var(--s-2);
		}
		/* The standing and the save state get a slim strip of their own under the buttons, so a
		   phone always says whether this is a draft and whether it is saved. */
		.fx {
			--fx-top: calc(60px + var(--s-8)); /* raw-ok: the bar's row plus the strip */
		}
		.fx-bar {
			flex-wrap: wrap;
			height: auto;
			row-gap: 0;
		}
		.fx-back {
			min-height: 60px; /* raw-ok: the bar's row */
			margin-inline-end: auto;
		}
		.fx-id {
			order: 9;
			flex: 0 0 100%;
			align-items: center;
			justify-content: space-between;
			min-height: var(--s-8);
			margin-inline: calc(var(--s-2) * -1);
			padding-inline: var(--s-3);
			border-top: 1px solid var(--ln);
			background: var(--sf2);
		}
		.fx-save {
			padding: 0 var(--s-4);
		}
	}
	@media (max-width: 479.98px) {
		.fx-preview .fx-w,
		.fx-draft .fx-w {
			display: none;
		}
	}

	/* ---- The writing column's head: title, summary, Page details ---- */
	.lead {
		display: flex;
		flex-direction: column;
		margin-bottom: var(--s-4);
	}
	.lbl {
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.t-in,
	.s-in {
		width: 100%;
		margin: var(--s-h) 0 var(--s-4);
		padding: var(--s-1) 0;
		border: 0;
		border-bottom: 2px solid transparent;
		background: transparent;
		color: var(--ink);
		font: inherit;
		outline: none;
		transition: border-color var(--dur-2) var(--ease-out);
		/* Wrap, never clip: grows with the text (autogrow, or field-sizing where supported). */
		display: block;
		resize: none;
		overflow: hidden;
		overflow-wrap: anywhere;
		field-sizing: content;
	}
	.t-in {
		font-size: var(--t-2xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		letter-spacing: var(--track-head);
	}
	.s-in {
		font-size: var(--t-md);
		color: var(--ink2);
	}
	.t-in:focus,
	.s-in:focus {
		border-bottom-color: var(--acc);
	}
	.t-in::placeholder,
	.s-in::placeholder {
		color: var(--ink3);
	}
	.t-in[aria-invalid='true'],
	.s-in[aria-invalid='true'] {
		border-bottom-color: var(--bad);
	}
	.ferr {
		margin: calc(-1 * var(--s-3)) 0 var(--s-3);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--bad);
	}
	.details {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition: background var(--dur-1) var(--press);
	}
	.details:hover {
		background: var(--accbg);
	}
	.details.bad {
		border-color: var(--bad);
	}
	.d-words {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.d-title {
		font-weight: var(--w-bold);
	}
	.d-sub {
		font-size: var(--t-sm);
		color: var(--ink2);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.d-chev {
		display: inline-flex;
		color: var(--ink2);
	}
	.sheet-p {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.banner {
		padding: var(--s-4) var(--s-5);
		border-radius: var(--r-sm);
		border-left: 4px solid var(--sky);
		background: var(--skybg);
		color: var(--ink);
		font-size: var(--t-base);
	}
	.banner.warn {
		border-color: var(--warn);
		background: var(--warnbg);
	}
	.banner.bad {
		border-color: var(--bad);
		background: var(--badbg);
	}
	.banner .row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
		margin-top: var(--s-3);
	}
	.fields {
		display: grid;
		gap: var(--s-5);
		grid-template-columns: minmax(0, 1fr);
		max-width: 48rem;
	}
</style>
