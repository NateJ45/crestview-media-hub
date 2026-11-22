<script lang="ts">
	// The guide editor (existing guide and /admin/wiki/new). Fields, then the body editor,
	// then a sticky bar to save. Drafts autosave to this browser every 3 seconds; leaving with
	// unsaved changes asks first; a save that lost a race keeps the person's text.
	import { onMount, untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { beforeNavigate, goto } from '$app/navigation';
	import { Button, Card, Field, Sheet } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import WikiEditor from '#lib/components/wiki/editor/WikiEditor.svelte';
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
	import { suggestSlug } from '#lib/wiki/tree-edit.js';
	import { inSentence } from '#lib/wiki/when.js';
	import { AREAS, JOBS, WIKI_LIMITS } from '#lib/wiki/types.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtAgo, fmtStamp } from '../../format.js';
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
	// The details card opens by itself when one of its fields needs fixing.
	const detailErrors = $derived(
		!!(errors.area || errors.symptoms || errors.ask || errors.parentId || errors.slug)
	);

	// ---- State, started from the saved page (or what a failed submit sent back) ----

	const fromPage = (): DraftFields => {
		const p = data.page;
		return {
			title: p?.title ?? '',
			summary: p?.summary ?? '',
			area: p?.area ?? '',
			jobs: p ? [...p.jobs] : [],
			symptoms: p ? p.symptoms.join('\n') : '',
			ask: p?.ask ?? '',
			body: p?.body ?? '',
			slug: '',
			parentId: data.parentId,
			note: ''
		};
	};
	let saved: DraftFields = untrack(fromPage);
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
	let leaving = false;
	let confirmDiscard = $state(false);
	let confirmLeave = $state(false);
	let leaveTo: URL | null = null;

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

	beforeNavigate(({ cancel, to, type }) => {
		if (leaving || !dirty || type === 'leave') return;
		cancel();
		leaveTo = to?.url ?? null;
		confirmLeave = true;
	});
	function leaveAnyway() {
		confirmLeave = false;
		leaving = true;
		if (leaveTo) void goto(leaveTo);
	}
	function onUnload(e: BeforeUnloadEvent) {
		if (dirty && !leaving) e.preventDefault();
	}

	const submit: SubmitFunction = () => {
		submitting = true;
		return async ({ result, update }) => {
			submitting = false;
			if (result.type === 'success') {
				const d = result.data as { updatedAt?: string } | undefined;
				if (d?.updatedAt) base = d.updatedAt;
				saved = fields();
				note = '';
				savedAt = Date.now();
				clearDrafts();
			} else if (result.type === 'redirect') {
				leaving = true;
				clearDrafts();
			}
			await update({ reset: false });
		};
	};

	const status = $derived.by(() => {
		if (dirty)
			return draftKept
				? 'Changes not saved yet. A copy is kept on this computer.'
				: 'Changes not saved yet.';
		if (savedAt) return `Saved ${inSentence(fmtAgo(new Date(savedAt).toISOString(), now))}.`;
		return isNew ? 'Nothing written yet.' : 'No changes yet.';
	});

	const pageTitle = $derived(isNew ? 'New guide' : data.page!.title);
</script>

<svelte:window onbeforeunload={onUnload} />

<AdminHeader
	title={pageTitle}
	lede={isNew
		? 'Write a new guide. It stays hidden from the team until you save it.'
		: 'Change the words, then save. Every save is kept in the history, so you can always go back.'}
>
	{#snippet actions()}
		{#if !isNew}
			<Button href="/wiki/{data.page!.slug}" variant="secondary" icon="book">
				View as the team sees it
			</Button>
			<Button href="/admin/wiki/{data.page!.id}/history" variant="secondary" icon="clock">
				History
			</Button>
		{/if}
	{/snippet}
</AdminHeader>

<a class="back" href="/admin/wiki">
	<span class="flip"><Icon name="arrow-right" size={20} /></span>All guides
</a>

{#if !isNew && data.page!.archivedAt}
	<p class="banner warn" role="status">
		This guide is archived, so the team cannot see it. Bring it back from Archived guides on the
		list.
	</p>
{/if}

{#if pending}
	<div class="banner" role="status">
		<p>
			You have changes from {fmtStamp(new Date(pending.draft.savedAt).toISOString())} that were not saved.
			{#if pending.older}
				They were started from an older version of this guide, so check them before you save.
			{/if}
		</p>
		<div class="row">
			<Button type="button" onclick={keepDraft}>Keep them</Button>
			<Button type="button" variant="secondary" onclick={dropDraft}>Throw them away</Button>
		</div>
	</div>
{/if}

{#if f?.message && !f.ok}
	<p class="banner {f.stale ? 'warn' : 'bad'}" role="alert">{f.message}</p>
{/if}

<form method="POST" action={isNew ? '?/create' : '?/save'} use:enhance={submit} class="wrap">
	<input type="hidden" name="baseUpdatedAt" value={base} />

	<Card tone="default">
		<div class="fields">
			<Field
				label="Title"
				id="g-title"
				name="title"
				bind:value={title}
				error={errors.title}
				maxlength={WIKI_LIMITS.title}
				required
				autocomplete="off"
			/>
			<Field
				label="One-line summary"
				id="g-summary"
				name="summary"
				hint="Shown under the title and in lists, so people know if this is the right guide."
				bind:value={summary}
				error={errors.summary}
				maxlength={WIKI_LIMITS.summary}
				autocomplete="off"
			/>
			<details class="more-fields" open={isNew || detailErrors}>
				<summary>
					<span class="mf-chev" aria-hidden="true"><Icon name="chevron" size={20} /></span>
					<span class="mf-words">
						<span class="mf-title">Page details</span><span class="mf-sub">
							Section, jobs, words people might search for, who to ask
						</span>
					</span>
				</summary>
				<div class="mf-body">
					<Field label="Section" id="g-area" error={errors.area}>
						{#snippet children(a)}
							<select class="input" name="area" bind:value={area} {...a}>
								<option value="">No section</option>
								{#each AREAS as ar (ar.id)}<option value={ar.id}>{ar.label}</option>{/each}
							</select>
						{/snippet}
					</Field>

					<fieldset class="jobs">
						<legend>Jobs it helps</legend>
						<div class="chips">
							{#each JOBS as j (j.id)}
								{@const on = jobs.includes(j.id)}
								<label
									class="chip"
									class:on
									style="--c: var(--{j.tone}); --cbg: var(--{j.tone}bg); --cs: var(--{j.tone}solid)"
								>
									<input type="checkbox" name="jobs" value={j.id} bind:group={jobs} />
									<span class="tick" aria-hidden="true">
										{#if on}<Icon name="check" size={18} stroke={3} />{/if}
									</span>
									<span>{j.label}</span>
								</label>
							{/each}
						</div>
					</fieldset>

					<Field
						label="What people might type when it goes wrong"
						id="g-symptoms"
						hint="One phrase per line, in their own words. For example: no sound from the speakers. Search uses these first."
						error={errors.symptoms}
					>
						{#snippet children(a)}
							<textarea class="input" name="symptoms" rows="4" bind:value={symptoms} {...a}
							></textarea>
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
										<option value={c.id}>{'  '.repeat(c.depth)}{c.title}</option>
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
				</div>
			</details>
		</div>
	</Card>

	<WikiEditor bind:value={body} guides={data.choices} error={errors.body} />

	{#if !isNew}
		<div class="notebox">
			<Field
				label="What did you change?"
				id="g-note"
				name="note"
				hint="A few words. People see this in the history."
				bind:value={note}
				error={errors.note}
				maxlength={200}
				required
				autocomplete="off"
			/>
		</div>
	{/if}

	<div class="bar">
		<p class="state" role="status" class:dirty>{status}</p>
		<div class="btns">
			<Button
				type="button"
				variant="secondary"
				disabled={!dirty || submitting}
				onclick={() => (confirmDiscard = true)}
			>
				Discard changes
			</Button>
			<Button type="submit" disabled={submitting || (!isNew && !dirty)}>
				{submitting ? 'Saving...' : isNew ? 'Create the guide' : 'Save'}
			</Button>
		</div>
	</div>
</form>

<Sheet bind:open={confirmDiscard} title="Throw away your changes?">
	<p>
		{isNew
			? 'Everything you have written on this page will be cleared.'
			: 'Your words go back to how they were when you opened this page. The saved guide is not touched.'}
	</p>
	{#snippet footer()}
		<Button type="button" variant="danger" onclick={discard}>Yes, throw them away</Button>
		<Button type="button" variant="secondary" onclick={() => (confirmDiscard = false)}>
			Keep writing
		</Button>
	{/snippet}
</Sheet>

<Sheet bind:open={confirmLeave} title="Leave without saving?">
	<p>
		You have changes that are not saved. A copy is kept on this computer, so you can pick them up
		again when you come back.
	</p>
	{#snippet footer()}
		<Button type="button" variant="secondary" onclick={() => (confirmLeave = false)}>
			Keep writing
		</Button>
		<Button type="button" variant="danger" onclick={leaveAnyway}>Leave without saving</Button>
	{/snippet}
</Sheet>

<style>
	.back {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		align-self: flex-start;
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--acc);
		text-decoration: none;
	}
	.back:hover {
		text-decoration: underline;
	}
	.flip {
		display: inline-flex;
		transform: scaleX(-1);
	}
	.banner {
		padding: var(--s-4) var(--s-5);
		border-radius: var(--r-md);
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
	.wrap {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
		min-width: 0;
	}
	.fields {
		display: grid;
		gap: var(--s-5);
		grid-template-columns: minmax(0, 1fr);
		max-width: 48rem;
	}
	.fields select.input {
		appearance: auto;
	}
	.jobs {
		border: 0;
		padding: 0;
		margin: 0;
		min-width: 0;
	}
	.jobs legend {
		font-size: var(--t-base);
		font-weight: 700;
		margin-bottom: 6px;
		padding: 0;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	.chip {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: 0 var(--s-5) 0 var(--s-3);
		border: 2px solid var(--ln2);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink);
		font-size: var(--t-base);
		font-weight: 600;
		cursor: pointer;
		transition:
			transform var(--dur-1) var(--press),
			background var(--dur-1) var(--press),
			border-color var(--dur-1) var(--press);
	}
	.chip:active {
		transform: scale(0.97);
	}
	.chip input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	.chip:has(input:focus-visible) {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.tick {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: 50%;
		border: 2px solid var(--cs);
		color: var(--c);
	}
	.chip.on {
		background: var(--cbg);
		border-color: var(--cs);
		color: var(--c);
	}
	.notebox {
		max-width: 48rem;
	}
	.bar {
		position: sticky;
		bottom: 0;
		z-index: 11;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3) var(--s-5);
		margin: 0 calc(var(--gutter) * -1);
		padding: var(--s-3) var(--gutter) max(var(--s-3), env(safe-area-inset-bottom));
		border-top: 1px solid var(--ln2);
		background: var(--sf);
		box-shadow: var(--e-2);
	}
	.state {
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--ink2);
		flex: 1 1 14rem;
	}
	.state.dirty {
		color: var(--warn);
	}
	.btns {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	@media (max-width: 480px) {
		.btns {
			width: 100%;
		}
		.btns :global(.btn) {
			flex: 1 1 8rem;
		}
	}
	/* Page details: closed for an existing guide, so the writing area is near the top. */
	.more-fields {
		border-top: 1px solid var(--ln);
		padding-top: var(--s-2);
	}
	.more-fields summary {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--btn-h);
		list-style: none;
		cursor: pointer;
		border-radius: var(--r-sm);
	}
	.more-fields summary::-webkit-details-marker {
		display: none;
	}
	.more-fields summary:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	.mf-chev {
		display: flex;
		color: var(--ink2);
		transition: transform var(--dur-2) var(--ease-out);
	}
	.more-fields[open] .mf-chev {
		transform: rotate(90deg);
	}
	.mf-words {
		display: flex;
		flex-direction: column;
	}
	.mf-title {
		font-weight: 700;
		color: var(--ink);
	}
	.mf-sub {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.mf-body {
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
		padding-top: var(--s-4);
	}
	@media (prefers-reduced-motion: reduce) {
		.mf-chev {
			transition: none;
		}
	}
</style>
