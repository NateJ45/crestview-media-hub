<script lang="ts">
	// One public page in the page editor (docs/DESIGN.md "Page editor"). The page's sections
	// are a numbered, ruled list; the chosen section's fields sit beside it from 1024px and
	// under it on phones. Save keeps a working copy (with a note for the history); the
	// preview shows that saved copy inside the public layout; Publish (now or at a planned
	// time) makes it what visitors see. Home can only be published by an admin.
	import { tick, untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import Icon from '#lib/components/Icon.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { Badge, Button, Card, Sheet } from '#lib/components/ui/index.js';
	import SaveSheet from '#lib/editor/SaveSheet.svelte';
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
	import { fmtAgo, fmtStamp } from '../../format.js';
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
	let addAfter = $state(-1);
	let removeAsk = $state<number | null>(null);
	let removeOpen = $state(false);
	let publishForm = $state<HTMLFormElement>();
	let device = $state<'phone' | 'desktop'>('desktop');
	let previewKey = $state(0);
	let previewW = $state(0);
	let fieldsEl = $state<HTMLElement>();
	let previewEl = $state<HTMLElement>();

	const label = $derived(data.info.label);
	const isHome = $derived(data.slug === 'home');
	const live = $derived(data.doc?.status === 'published');
	const notLive = $derived(!!data.doc && (data.doc.hasChanges || data.doc.status !== 'published'));
	const status = $derived(
		data.schedule
			? { label: 'Planned', tone: 'info' as const }
			: !data.doc || data.doc.status !== 'published'
				? { label: 'Not published', tone: 'neutral' as const }
				: data.doc.hasChanges
					? { label: 'Draft changes not live yet', tone: 'warn' as const }
					: { label: 'Live', tone: 'ok' as const }
	);
	const stateWords = $derived(
		submitting
			? 'Saving...'
			: dirty
				? 'Changes not saved'
				: notLive
					? 'Saved, not live yet'
					: live
						? 'Everything here is live'
						: 'Saved'
	);

	const blockProblems = (i: number) => problems.filter((p) => p.block === i);
	const problemMap = (list: FieldProblem[]) => new Map(list.map((p) => [p.field, p.message]));
	const selProblems = $derived(selected === null ? new Map() : problemMap(blockProblems(selected)));
	const seoProblems = $derived(problemMap(problems.filter((p) => p.block === null && p.field)));
	const pageProblems = $derived(problems.filter((p) => p.block === null && !p.field));

	const scale = $derived(previewW ? Math.min(1, previewW / (device === 'phone' ? 390 : 1280)) : 1);
	const frame = $derived(device === 'phone' ? { w: 390, h: 780 } : { w: 1280, h: 860 });

	async function edit(i: number) {
		selected = i;
		await tick();
		if (window.matchMedia('(max-width: 1023px)').matches)
			fieldsEl?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
		fieldsEl?.querySelector<HTMLElement>('input, textarea, select, button')?.focus({
			preventScroll: true
		});
	}
	const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

	/** Close the fields; on phones go back to the section's row in the list. */
	async function done() {
		const i = selected;
		selected = null;
		await tick();
		if (i === null) return;
		const row = document.getElementById(`row-${i}`);
		if (window.matchMedia('(max-width: 1023px)').matches)
			row?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' });
		row?.querySelector<HTMLElement>('.tool.main')?.focus({ preventScroll: true });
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
		addAfter = selected ?? meta.blocks.length - 1;
		addOpen = true;
	}
	function addBlock(type: BlockType) {
		const b = emptyBlock(
			type,
			meta.blocks.map((x) => x.id)
		);
		meta.blocks = insertedAfter(meta.blocks, addAfter, b);
		addOpen = false;
		problems = [];
		void edit(Math.min(addAfter + 1, meta.blocks.length - 1));
	}

	function ask(next: Then) {
		then = next;
		saveOpen = true;
	}

	const submit: SubmitFunction = () => {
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
				flash = { text: d?.message ?? 'Done.', bad: false };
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
</script>

<svelte:window onbeforeunload={guard.onUnload} />
<Seo title="Editing {label}" noindex />

<div class="pe">
	<header class="pe-bar">
		<a class="pe-back" href="/admin/pages">
			<span class="flip" aria-hidden="true"><Icon name="arrow-right" size={22} /></span>
			<span>All pages</span>
		</a>
		<div class="pe-id">
			<h1 class="pe-title">{label}</h1>
			<span class="pe-state" class:dirty role="status">
				<i class="dot" aria-hidden="true"></i>{stateWords}
			</span>
		</div>
		<a class="pe-live" href={data.info.path} target="_blank" rel="noopener">
			<span>Live page</span><Icon name="external" size={18} />
		</a>
	</header>

	<div class="pe-main">
		<div class="pe-status">
			<Badge tone={status.tone}>{status.label}</Badge>
			{#if data.doc}
				<span class="adm-meta">
					Last edited by {data.doc.updatedBy},
					<time datetime={data.doc.updatedAt} title={fmtStamp(data.doc.updatedAt)}>
						{fmtAgo(data.doc.updatedAt)}
					</time>{#if data.doc.published}. Published by {data.doc.published.by}, {fmtAgo(
							data.doc.published.at
						)}{/if}.
				</span>
			{:else}
				<span class="adm-meta">Not saved yet. Visitors see the words built into the hub.</span>
			{/if}
		</div>
		{#if data.brokenCopy}
			<p class="flash bad" role="alert">
				The saved copy of this page did not pass the checks, so the editor opened today's page
				instead. Saving replaces the broken copy.
			</p>
		{/if}
		{#if flash}
			<p class="flash" class:bad={flash.bad} role="status">{flash.text}</p>
		{/if}
		{#each pageProblems as p, i (i)}<p class="flash bad">{p.message}</p>{/each}

		<div class="pe-grid">
			<div class="pe-col">
				<Card pad="flush" title="Sections" figure="{meta.blocks.length} on this page">
					{#snippet action()}
						<Button type="button" variant="quiet" icon="plus" onclick={openAdd}>
							Add a section
						</Button>
					{/snippet}
					<ol class="rows">
						{#each meta.blocks as b, i (b.id)}
							{@const spec = BLOCKS[b.type]}
							{@const words = firstWords(b)}
							{@const bad = blockProblems(i).length > 0}
							<li class="row" id="row-{i}" class:on={selected === i} class:off={b.hidden}>
								<div class="row-top">
									<span class="num" aria-hidden="true">{i + 1}</span>
									<div class="row-text">
										<p class="row-label">
											<span class="visually-hidden">Section {i + 1}:</span>
											{spec.label}
											{#if b.hidden}<Badge>Hidden</Badge>{/if}
											{#if bad}<Badge tone="bad">Needs fixing</Badge>{/if}
										</p>
										{#if words}<p class="row-words">{words}</p>{/if}
									</div>
								</div>
								<div class="row-tools">
									<button
										type="button"
										class="tool main"
										aria-pressed={selected === i}
										onclick={() => edit(i)}
										aria-label="Edit section {i + 1}, {spec.label}"
									>
										<Icon name="edit" size={18} /><span>Edit</span>
									</button>
									<button
										type="button"
										class="tool"
										disabled={i === 0}
										onclick={() => moveBlock(i, -1)}
										aria-label="Move section {i + 1} up"
									>
										<Icon name="arrow-up" size={18} /><span>Up</span>
									</button>
									<button
										type="button"
										class="tool"
										disabled={i === meta.blocks.length - 1}
										onclick={() => moveBlock(i, 1)}
										aria-label="Move section {i + 1} down"
									>
										<Icon name="arrow-down" size={18} /><span>Down</span>
									</button>
									<button
										type="button"
										class="tool"
										onclick={() => toggleHidden(i)}
										aria-label="{b.hidden ? 'Show' : 'Hide'} section {i + 1}"
									>
										<span>{b.hidden ? 'Show' : 'Hide'}</span>
									</button>
									<button
										type="button"
										class="tool bad"
										onclick={() => ((removeAsk = i), (removeOpen = true))}
										aria-label="Remove section {i + 1}"
									>
										<Icon name="close" size={18} /><span>Remove</span>
									</button>
								</div>
							</li>
						{:else}
							<li class="row"><p class="adm-muted">No sections yet. Add one to start.</p></li>
						{/each}
					</ol>
				</Card>

				<Card pad="lg" title="Search and sharing">
					<div class="seo">
						<div class="field">
							<label for="seo-title">Page title</label>
							<p class="hint" id="seo-title-hint">
								Shown on the browser tab and in search results.
							</p>
							<input
								id="seo-title"
								class="input"
								bind:value={meta.seo.title}
								aria-describedby="seo-title-hint{seoProblems.get('seo.title')
									? ' seo-title-err'
									: ''}"
								aria-invalid={seoProblems.get('seo.title') ? 'true' : undefined}
							/>
							{#if seoProblems.get('seo.title')}
								<p class="err" id="seo-title-err">{seoProblems.get('seo.title')}</p>
							{/if}
						</div>
						<div class="field">
							<label for="seo-desc">Description</label>
							<p class="hint" id="seo-desc-hint">
								One or two sentences for search results and shared links. About 120 to 160 letters
								reads best.
							</p>
							<textarea
								id="seo-desc"
								class="input"
								rows="3"
								bind:value={meta.seo.description}
								aria-describedby="seo-desc-hint seo-desc-len"></textarea>
							<p class="hint" id="seo-desc-len" class:long={descLen > 160} aria-live="polite">
								{descLen} letters{descLen > 160
									? '. Search results may cut it short.'
									: descLen < 50
										? '. A little more would help.'
										: '. Good length.'}
							</p>
						</div>
						<PhotoPicker
							label="Share picture"
							id="seo-image"
							photos={data.photos}
							value={meta.seo.image}
							error={seoProblems.get('seo.image') ?? null}
							none="No picture: the hub's usual share card shows."
							onpick={(ref) => (meta.seo.image = ref)}
						/>
					</div>
				</Card>
			</div>

			<div class="pe-col">
				<section class="panel" bind:this={fieldsEl} aria-labelledby="fields-h" tabindex="-1">
					{#if selected !== null && meta.blocks[selected]}
						{@const b = meta.blocks[selected]}
						<div class="panel-head">
							<h2 id="fields-h">Section {selected + 1}: {BLOCKS[b.type].label}</h2>
							<Button type="button" variant="quiet" onclick={done}>Done</Button>
						</div>
						<p class="adm-muted panel-help">{BLOCKS[b.type].help}</p>
						{#key b.id}
							<FieldForm
								obj={b as unknown as Record<string, unknown>}
								fields={BLOCKS[b.type].fields}
								idBase="b-{b.id}"
								problems={selProblems}
								photos={data.photos}
							/>
						{/key}
					{:else}
						<h2 id="fields-h">Change the words</h2>
						<p class="adm-muted">
							Pick Edit on a section to change its words, links and pictures. Nothing goes live
							until you publish.
						</p>
					{/if}
				</section>

				<section class="panel" bind:this={previewEl} aria-labelledby="pv-h">
					<div class="panel-head">
						<h2 id="pv-h">Preview</h2>
						<div class="adm-toggle" role="group" aria-label="Preview size">
							<button
								type="button"
								aria-pressed={device === 'phone'}
								onclick={() => (device = 'phone')}
							>
								Phone
							</button>
							<button
								type="button"
								aria-pressed={device === 'desktop'}
								onclick={() => (device = 'desktop')}
							>
								Desktop
							</button>
						</div>
					</div>
					<p class="adm-muted">
						{dirty
							? 'The preview shows the last saved copy. Save and preview to see your changes.'
							: 'The saved copy, exactly as visitors would see it once published.'}
					</p>
					<div class="pv-box" bind:clientWidth={previewW}>
						<div
							class="pv-clip"
							style:width="{frame.w * scale}px"
							style:height="{frame.h * scale}px"
						>
							{#key previewKey}
								<iframe
									title="Preview of {label}"
									src="/preview/{data.slug}?v={previewKey}"
									width={frame.w}
									height={frame.h}
									style:transform="scale({scale})"
									loading="lazy"
								></iframe>
							{/key}
						</div>
					</div>
					<div class="pv-actions">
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
				</section>

				{#if data.canPublish}
					<Card pad="lg" title="Publish later">
						{#if data.schedule}
							<div class="plan">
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
							</div>
						{/if}
						{#if data.lastProblem && !data.schedule}
							<p class="flash bad">
								The publish planned for {data.lastProblem.when} did not happen. {data.lastProblem
									.problem}
							</p>
						{/if}
						<form method="POST" action="?/schedule" use:enhance={submit} class="later">
							<p class="adm-muted">
								{data.schedule ? 'Pick a new time to replace the plan. ' : ''}The saved copy goes
								live by itself at the time you pick, on the church's clock (Eastern time).
							</p>
							<div class="when">
								<label class="field">
									<span>Day</span>
									<input class="input" type="date" name="date" required />
								</label>
								<label class="field">
									<span>Time</span>
									<input class="input" type="time" name="time" required />
								</label>
							</div>
							{#if dirty}
								<p class="hint">Save your changes first: the plan takes the saved copy.</p>
							{/if}
							<Button type="submit" variant="secondary" disabled={submitting || dirty || !data.doc}>
								Publish at that time
							</Button>
						</form>
					</Card>
				{/if}

				{#if data.revisions.length}
					<Card pad="flush" title="History" figure="{data.revisions.length} changes">
						<ul class="hist">
							{#each data.revisions as r (r.id)}
								<li>
									<div>
										<strong>{actionWords[r.action] ?? r.action}</strong>
										by {r.editedBy},
										<time datetime={r.editedAt}>{fmtStamp(r.editedAt)}</time>
										{#if r.note}<p class="adm-muted">{r.note}</p>{/if}
									</div>
									{#if r.action !== 'archive' && r.action !== 'unarchive'}
										<form method="POST" action="?/restore" use:enhance={submit}>
											<input type="hidden" name="revision" value={r.id} />
											<Button
												type="submit"
												variant="quiet"
												disabled={submitting || dirty}
												aria-label="Restore the version {actionWords[r.action] ??
													r.action} by {r.editedBy}, {fmtStamp(r.editedAt)}"
											>
												Restore
											</Button>
										</form>
									{/if}
								</li>
							{/each}
						</ul>
						{#if dirty}
							<p class="hist-note adm-muted">
								Save your changes before bringing back an older version.
							</p>
						{/if}
					</Card>
				{/if}
			</div>
		</div>
	</div>

	<form method="POST" action="?/save" use:enhance={submit} class="pe-foot">
		<input type="hidden" name="meta" value={json} />
		<input type="hidden" name="baseUpdatedAt" value={base} />
		<input type="hidden" name="then" value={then} />
		<div class="foot-bar">
			<p class="foot-state" class:dirty>{stateWords}</p>
			<div class="foot-btns">
				<Button
					type="button"
					variant={data.canPublish ? 'secondary' : 'primary'}
					onclick={() => ask('save')}
					disabled={submitting || !dirty}
				>
					Save
				</Button>
				<span class="wide-only">
					<Button
						type="button"
						variant="secondary"
						onclick={() => ask('preview')}
						disabled={submitting || !dirty}
					>
						Save and preview
					</Button>
				</span>
				{#if data.canPublish}
					<Button
						type="button"
						onclick={() => (dirty ? ask('publish') : publishForm?.requestSubmit())}
						disabled={submitting || (!dirty && !notLive)}
					>
						{dirty ? 'Save and publish' : 'Publish'}
					</Button>
				{/if}
			</div>
			{#if !data.canPublish}
				<p class="foot-note">
					{isHome
						? 'Only an admin can publish Home. Save your changes and an admin can publish them.'
						: 'Save your changes and someone who can publish pages will make them live.'}
				</p>
			{/if}
		</div>
		<SaveSheet
			bind:open={saveOpen}
			bind:note
			{submitting}
			error={flash?.bad && saveOpen ? flash.text : null}
			id="pe-note"
			submitLabel={then === 'publish'
				? 'Save and publish'
				: then === 'preview'
					? 'Save and preview'
					: 'Save'}
		/>
	</form>
</div>

<form method="POST" action="?/publish" use:enhance={submit} bind:this={publishForm} hidden></form>

<Sheet bind:open={addOpen} title="Add a section">
	<div class="add">
		<label class="field">
			<span>Put it after</span>
			<select class="input" bind:value={addAfter}>
				<option value={-1}>The very top</option>
				{#each meta.blocks as b, i (b.id)}
					<option value={i}>
						{i + 1}. {BLOCKS[b.type].label}{firstWords(b, 30) ? `: ${firstWords(b, 30)}` : ''}
					</option>
				{/each}
			</select>
		</label>
		<ul class="types">
			{#each BLOCK_TYPES as t (t)}
				<li>
					<button type="button" class="type" onclick={() => addBlock(t)}>
						<strong>{BLOCKS[t].label}</strong>
						<span>{BLOCKS[t].help}</span>
					</button>
				</li>
			{/each}
		</ul>
	</div>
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

<style>
	.pe {
		min-height: 100dvh;
		display: flex;
		flex-direction: column;
	}
	.pe-bar {
		position: sticky;
		top: 0;
		z-index: 7;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 64px;
		padding: 0 var(--gutter);
		background: var(--sf);
		border-bottom: 1px solid var(--ln);
	}
	.pe-back,
	.pe-live {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border-radius: var(--r-sm);
		color: var(--acc);
		font-weight: 700;
		text-decoration: none;
		white-space: nowrap;
		transition: background var(--dur-1) var(--press);
	}
	.pe-back:hover,
	.pe-live:hover {
		background: var(--accbg);
	}
	.pe-back:focus-visible,
	.pe-live:focus-visible,
	.tool:focus-visible,
	.type:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.flip {
		display: inline-flex;
		transform: scaleX(-1);
	}
	.pe-id {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: var(--s-3);
		padding-left: var(--s-3);
		border-left: 1px solid var(--ln);
	}
	.pe-title {
		margin: 0;
		font-size: var(--t-base);
		font-weight: 700;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.pe-state {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.pe-state.dirty {
		color: var(--ink);
		font-weight: 600;
	}
	.dot {
		width: 8px;
		height: 8px;
		border-radius: var(--r-pill);
		background: var(--ink3);
		transition: background var(--dur-2) var(--ease-out);
	}
	.pe-state.dirty .dot {
		background: var(--warn);
	}
	@media (max-width: 599px) {
		.pe-live span,
		.pe-state {
			display: none;
		}
	}
	.pe-main {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		padding: var(--s-5) var(--gutter) var(--s-8);
	}
	.pe-status {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	.flash {
		margin: 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-md);
		background: var(--okbg);
		color: var(--ok);
		font-weight: 600;
	}
	.flash.bad {
		background: var(--badbg);
		color: var(--badink);
	}
	.pe-grid {
		display: grid;
		gap: var(--s-5);
		align-items: start;
	}
	@media (min-width: 1024px) {
		.pe-grid {
			grid-template-columns: minmax(360px, 5fr) minmax(0, 7fr);
		}
	}
	.pe-col {
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
		min-width: 0;
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.row {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding: var(--s-4) var(--s-5);
		border-top: 1px solid var(--ln);
		border-left: 4px solid transparent;
		transition:
			background var(--dur-2) var(--ease-out),
			border-color var(--dur-2) var(--ease-out);
	}
	.row:first-child {
		border-top: 0;
	}
	.row.on {
		background: var(--accbg);
		border-left-color: var(--acc);
	}
	.row.off .row-text {
		opacity: 0.7;
	}
	.row-top {
		display: flex;
		gap: var(--s-3);
		align-items: flex-start;
	}
	.num {
		flex-shrink: 0;
		min-width: 2ch;
		font-size: var(--t-lg);
		font-weight: 700;
		line-height: 1.1;
		color: var(--ink3);
		font-variant-numeric: tabular-nums;
	}
	.row.on .num {
		color: var(--acc);
	}
	.row-text {
		min-width: 0;
	}
	.row-label {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		font-weight: 700;
	}
	.row-words {
		margin: var(--s-1) 0 0;
		color: var(--ink2);
		overflow-wrap: anywhere;
	}
	.row-tools {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.tool {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border: 1px solid var(--ln2);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
		transition:
			background var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	.tool:hover:not(:disabled) {
		background: var(--accbg);
	}
	.tool:active:not(:disabled) {
		transform: scale(0.97);
	}
	.tool:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.tool.main[aria-pressed='true'] {
		background: var(--acc);
		border-color: var(--acc);
		color: var(--sf);
	}
	.tool.bad {
		color: var(--badink);
	}
	.seo,
	.add {
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
	}
	.field > label,
	.field > span {
		font-weight: 700;
	}
	.input {
		font-size: var(--t-base);
	}
	.hint {
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.hint.long {
		color: var(--warn);
		font-weight: 600;
	}
	.err {
		margin: 0;
		color: var(--badink);
		font-weight: 600;
	}
	.panel {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding: var(--s-5);
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow: var(--e-1);
		outline: none;
		scroll-margin-top: 80px;
		min-width: 0;
	}
	.panel h2 {
		margin: 0;
		font-size: var(--t-lg);
	}
	.panel > p {
		margin: 0;
	}
	.panel-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.panel-help {
		margin-bottom: var(--s-2) !important;
	}
	.pv-box {
		width: 100%;
		min-width: 0;
		display: flex;
		justify-content: center;
		background: var(--sf2);
		border-radius: var(--r-md);
		padding: var(--s-3) 0;
		overflow: hidden;
	}
	.pv-clip {
		overflow: hidden;
		border-radius: var(--r-sm);
		box-shadow: var(--e-1);
		background: var(--bg);
	}
	.pv-clip iframe {
		display: block;
		border: 0;
		transform-origin: 0 0;
	}
	.pv-actions,
	.plan {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	.plan {
		justify-content: space-between;
		margin-bottom: var(--s-4);
	}
	.plan p {
		margin: 0;
		max-width: 60ch;
	}
	.later {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-3);
	}
	.later > p {
		margin: 0;
	}
	.when {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	.when .field {
		flex: 1 1 160px;
	}
	.hist {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.hist li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		padding: var(--s-4) var(--s-5);
		border-top: 1px solid var(--ln);
	}
	.hist li:first-child {
		border-top: 0;
	}
	.hist p {
		margin: var(--s-1) 0 0;
	}
	.hist-note {
		margin: 0;
		padding: 0 var(--s-5) var(--s-4);
	}
	.types {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.type {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		width: 100%;
		min-height: var(--btn-h);
		padding: var(--s-3) var(--s-4);
		border: 1px solid var(--ln2);
		border-radius: var(--r-md);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition: background var(--dur-1) var(--press);
	}
	.type:hover {
		background: var(--accbg);
	}
	.type span {
		color: var(--ink2);
	}
	.pe-foot {
		position: sticky;
		bottom: 0;
		z-index: 6;
	}
	.foot-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-4);
		padding: var(--s-3) var(--gutter);
		background: var(--sf);
		border-top: 1px solid var(--ln);
		box-shadow: 0 -8px 24px -16px rgba(0, 0, 0, 0.25);
	}
	.foot-state {
		margin: 0;
		color: var(--ink2);
	}
	.foot-state.dirty {
		color: var(--ink);
		font-weight: 700;
	}
	.foot-btns {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.foot-note {
		flex-basis: 100%;
		margin: 0;
		color: var(--ink2);
	}
	@media (max-width: 599px) {
		.wide-only,
		.foot-state {
			display: none;
		}
		.foot-btns {
			width: 100%;
		}
		.foot-btns > :global(*) {
			flex: 1 1 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.row,
		.tool,
		.type,
		.dot,
		.pe-back,
		.pe-live {
			transition: none;
		}
	}
</style>
