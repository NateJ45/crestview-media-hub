<script lang="ts">
	// One short email's words: the subject, an opening and a closing. Between them sit the
	// fixed live parts (shown locked; they fill themselves in for each person). The preview on
	// the right redraws a moment after you stop typing, with real rota data for the chosen
	// person. Save keeps a draft; Publish makes the email use these words. Nothing is sent.
	import { untrack } from 'svelte';
	import { deserialize, enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import Icon from '#lib/components/Icon.svelte';
	import { Badge, Button, Card } from '#lib/components/ui/index.js';
	import { SaveSheet, autogrow, useUnsavedGuard } from '#lib/editor/index.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtAgo, fmtStamp } from '../../format.js';
	import type { PageProps } from './$types';

	type Copy = { subject: string; intro: string; closing: string };
	type FormShape = {
		message?: string;
		field?: string;
		stale?: boolean;
		updatedAt?: string;
		restored?: boolean;
		values?: Copy & { note: string };
	} | null;
	type Preview = { subject: string; preheader: string; html: string; text: string } | null;

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);

	let saved = $state<Copy>(untrack(() => ({ ...data.copy })));
	const start = untrack(() => (form as FormShape)?.values ?? { ...data.copy, note: '' });
	let subject = $state(start.subject);
	let intro = $state(start.intro);
	let closing = $state(start.closing);
	let note = $state('');
	let base = $state(untrack(() => data.doc?.updatedAt ?? ''));
	let saveOpen = $state(false);
	let goLive = $state(false);
	let submitting = $state(false);
	let historyOpen = $state(false);

	let preview = $state<Preview>(untrack(() => data.preview.preview));
	let noEmail = $state<string | null>(untrack(() => data.preview.noEmail));
	let problem = $state<{ field: string; message: string } | null>(null);
	let drawing = $state(false);

	const dirty = $derived(
		subject !== saved.subject || intro !== saved.intro || closing !== saved.closing
	);
	const guard = useUnsavedGuard(() => dirty);

	const status = $derived(
		!data.doc
			? { label: 'Using the starting words', tone: 'neutral' as const }
			: data.doc.status === 'draft'
				? { label: 'Draft, not used yet', tone: 'neutral' as const }
				: data.doc.hasChanges
					? { label: 'Unpublished changes', tone: 'warn' as const }
					: { label: 'In use', tone: 'ok' as const }
	);

	// Redraw the preview a moment after typing stops.
	let timer: ReturnType<typeof setTimeout> | undefined;
	let asked = 0;
	async function redraw() {
		const mine = ++asked;
		drawing = true;
		const body = new FormData();
		body.set('subject', subject);
		body.set('intro', intro);
		body.set('closing', closing);
		body.set('person', data.preview.person);
		try {
			const res = await fetch('?/preview', {
				method: 'POST',
				body,
				headers: { 'x-sveltekit-action': 'true' }
			});
			const result = deserialize(await res.text());
			if (mine !== asked) return;
			if (result.type === 'success' && result.data) {
				const d = result.data as {
					preview: Preview;
					noEmail: string | null;
					problem: { field: string; message: string } | null;
				};
				problem = d.problem;
				if (!d.problem) {
					preview = d.preview;
					noEmail = d.noEmail;
				}
			}
		} finally {
			if (mine === asked) drawing = false;
		}
	}
	$effect(() => {
		void [subject, intro, closing];
		if (!dirty) return;
		clearTimeout(timer);
		timer = setTimeout(redraw, 600);
		return () => clearTimeout(timer);
	});

	function openSave(live: boolean) {
		goLive = live;
		saveOpen = true;
	}

	const submit: SubmitFunction = () => {
		submitting = true;
		return async ({ result, update }) => {
			submitting = false;
			if (result.type === 'success') {
				const d = result.data as { updatedAt?: string; restored?: boolean } | undefined;
				saveOpen = false;
				note = '';
				await invalidateAll();
				if (d?.restored) {
					subject = data.copy.subject;
					intro = data.copy.intro;
					closing = data.copy.closing;
				}
				saved = { subject, intro, closing };
				preview = data.preview.preview;
				noEmail = data.preview.noEmail;
				base = d?.updatedAt ?? data.doc?.updatedAt ?? base;
				await update({ reset: false, invalidateAll: false });
			} else {
				await update({ reset: false });
			}
		};
	};

	const fieldError = (name: string) =>
		f?.field === name ? f.message : problem?.field === name ? problem.message : null;

	const actionWords: Record<string, string> = {
		create: 'Started',
		save: 'Saved',
		publish: 'Published',
		restore: 'Brought back older words'
	};
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<AdminHeader
	title="{data.label} email"
	lede="Change the words around the live parts. The live parts fill themselves in for each person and cannot be taken out."
>
	{#snippet meta()}
		<Badge tone={status.tone}>{status.label}</Badge>
		<span class="adm-meta">Goes out {data.when}.</span>
		{#if data.doc}
			<span class="adm-meta">
				Last edited by {data.doc.updatedBy},
				<time datetime={data.doc.updatedAt} title={fmtStamp(data.doc.updatedAt)}>
					{fmtAgo(data.doc.updatedAt)}
				</time>.
			</span>
		{/if}
	{/snippet}
	{#snippet actions()}
		<Button href="/admin/emails?email={data.kind}" variant="quiet">All emails</Button>
	{/snippet}
</AdminHeader>

<div class="split">
	<form method="POST" action="?/save" use:enhance={submit} class="ed">
		<input type="hidden" name="baseUpdatedAt" value={base} />
		<input type="hidden" name="publish" value={goLive ? '1' : '0'} />

		<Card pad="lg" label="The words">
			<div class="fields">
				<div class="field">
					<label for="em-subject">Subject line</label>
					<input
						id="em-subject"
						name="subject"
						maxlength="120"
						bind:value={subject}
						aria-invalid={!!fieldError('subject')}
						aria-describedby="em-subject-hint"
					/>
					<p class="hint" id="em-subject-hint">What people see in their inbox.</p>
					{#if fieldError('subject')}<p class="err">{fieldError('subject')}</p>{/if}
				</div>

				<div class="field">
					<label for="em-intro">Opening</label>
					<textarea
						id="em-intro"
						name="intro"
						rows="3"
						bind:value={intro}
						use:autogrow
						placeholder="Optional. A line or two before the live parts."
						aria-invalid={!!fieldError('intro')}></textarea>
					{#if fieldError('intro')}<p class="err">{fieldError('intro')}</p>{/if}
				</div>

				<div class="fixed" role="group" aria-labelledby="em-fixed">
					<p class="fixed-h" id="em-fixed">
						<Icon name="info" size={18} /> Filled in for each person, always there
					</p>
					<ol>
						{#each data.fixed as part, i (i)}
							<li>{part}</li>
						{/each}
					</ol>
				</div>

				<div class="field">
					<label for="em-closing">Closing</label>
					<textarea
						id="em-closing"
						name="closing"
						rows="3"
						bind:value={closing}
						use:autogrow
						placeholder="Optional. A thank you, or who to ask."
						aria-invalid={!!fieldError('closing')}></textarea>
					{#if fieldError('closing')}<p class="err">{fieldError('closing')}</p>{/if}
				</div>

				<div class="tokens">
					<p class="hint">These fill themselves in:</p>
					<ul>
						{#each data.tokens as t (t.token)}
							<li><code>{t.token}</code> {t.means}</li>
						{/each}
					</ul>
					<p class="hint">Leave a blank line to start a new paragraph.</p>
				</div>
			</div>
		</Card>

		{#if f?.message && f.field !== 'note'}
			<p class="flash" class:bad={!!f.field || f.stale} role="status">{f.message}</p>
		{/if}
		<div class="bar">
			{#if data.doc?.status === 'published' && !dirty && !data.doc.hasChanges}
				<p class="adm-meta">These words are in use. Change something to publish again.</p>
			{:else}
				<Button type="button" onclick={() => openSave(true)} disabled={submitting}>Publish</Button>
				<Button
					type="button"
					variant="secondary"
					onclick={() => openSave(false)}
					disabled={submitting}
				>
					Save as a draft
				</Button>
				{#if dirty}<span class="adm-meta">You have changes that are not saved.</span>{/if}
			{/if}
		</div>

		<SaveSheet
			bind:open={saveOpen}
			bind:note
			{submitting}
			error={f?.field === 'note' ? f.message : null}
			id="em-note"
			submitLabel={goLive ? 'Publish' : 'Save the draft'}
		/>
	</form>

	<div class="side">
		<Card title="Preview" label="Email preview">
			{#snippet action()}
				<form method="GET" class="who">
					<label for="em-person" class="sr">Preview for</label>
					<select
						id="em-person"
						name="person"
						class="input"
						onchange={(e) => e.currentTarget.form?.requestSubmit()}
					>
						{#each data.preview.people as p (p)}
							<option value={p} selected={p === data.preview.person}>{p}</option>
						{/each}
					</select>
					<noscript><Button type="submit" variant="secondary" size="md">Show</Button></noscript>
				</form>
			{/snippet}
			<p class="adm-meta live" aria-live="polite">
				{drawing ? 'Redrawing...' : `For ${data.preview.person}. Nothing is sent.`}
				{#if data.preview.linkNote}{data.preview.linkNote}{/if}
			</p>
			{#if !data.preview.date}
				<p class="calm">There is no upcoming Sunday in the rota copy yet.</p>
			{:else if noEmail}
				<p class="calm">{noEmail}</p>
			{:else if preview}
				<dl class="meta">
					<dt>Subject</dt>
					<dd>{preview.subject}</dd>
				</dl>
				<iframe
					class="frame"
					class:dim={drawing}
					title="The {data.label} email as {data.preview.person} would see it"
					sandbox=""
					srcdoc={preview.html}
				></iframe>
			{/if}
		</Card>
	</div>
</div>

{#if data.doc?.hasChanges && !dirty}
	<form method="POST" action="?/publish" use:enhance={submit} class="pub">
		<p>The saved draft is not in use yet.</p>
		<Button type="submit" variant="secondary" disabled={submitting}>Publish the saved draft</Button>
	</form>
{/if}

{#if data.revisions.length}
	<Card
		pad="flush"
		title="History"
		figure="{data.revisions.length} change{data.revisions.length === 1 ? '' : 's'}"
	>
		{#snippet action()}
			<Button
				type="button"
				variant="quiet"
				onclick={() => (historyOpen = !historyOpen)}
				aria-expanded={historyOpen}
			>
				{historyOpen ? 'Hide' : 'Show'}
			</Button>
		{/snippet}
		{#if historyOpen}
			<ul class="hist">
				{#each data.revisions as r (r.id)}
					<li>
						<div>
							<strong>{actionWords[r.action] ?? r.action}</strong>
							by {r.editedBy},
							<time datetime={r.editedAt}>{fmtStamp(r.editedAt)}</time>
							{#if r.note}<p class="quiet">{r.note}</p>{/if}
						</div>
						{#if r.action !== 'create'}
							<form method="POST" action="?/restore" use:enhance={submit}>
								<input type="hidden" name="revision" value={r.id} />
								<Button type="submit" variant="quiet" disabled={submitting}>Bring this back</Button>
							</form>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</Card>
{/if}

<style>
	.split {
		display: grid;
		gap: var(--gutter);
		margin-top: var(--s-4);
		align-items: start;
	}
	@media (min-width: 1200px) {
		.split {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		}
		.side {
			position: sticky;
			top: var(--s-4);
		}
	}
	.ed {
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
		min-width: 0;
	}
	.fields {
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.field label {
		font-weight: 600;
	}
	.field input,
	.field textarea {
		min-height: var(--btn-h);
		padding: var(--s-3);
		border: 1px solid var(--ln2);
		border-radius: var(--r-md);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		width: 100%;
	}
	.field textarea {
		resize: vertical;
		line-height: 1.5;
	}
	.fixed {
		padding: var(--s-4) var(--s-5);
		border: 1px dashed var(--ln2);
		border-radius: var(--r-md);
		background: var(--sf2);
	}
	.fixed-h {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0 0 var(--s-2);
		font-weight: 600;
		color: var(--ink2);
	}
	.fixed ol {
		margin: 0;
		padding-left: var(--s-6);
		color: var(--ink2);
	}
	.fixed li + li {
		margin-top: var(--s-1);
	}
	.tokens ul {
		margin: var(--s-1) 0 var(--s-2);
		padding-left: var(--s-5);
	}
	.tokens code {
		font-weight: 700;
		color: var(--acc);
	}
	.hint {
		margin: 0;
		color: var(--ink2);
	}
	.err {
		margin: 0;
		color: var(--badink);
		font-weight: 600;
	}
	.bar {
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
	.who select {
		min-height: 44px;
		max-width: 12rem;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}
	.live,
	.calm {
		margin: 0 0 var(--s-3);
	}
	.meta {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: var(--s-1) var(--s-4);
		margin: 0 0 var(--s-3);
	}
	.meta dt {
		color: var(--ink3);
	}
	.meta dd {
		margin: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.frame {
		display: block;
		width: 100%;
		height: 680px;
		border: 1px solid var(--ln2);
		border-radius: var(--r-md);
		background: #ffffff;
		transition: opacity var(--dur-1) var(--ease-out);
	}
	.frame.dim {
		opacity: 0.6;
	}
	@media (prefers-reduced-motion: reduce) {
		.frame {
			transition: none;
		}
	}
	.pub {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
		margin: var(--s-5) 0;
	}
	.pub p {
		margin: 0;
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
	.hist p {
		margin: var(--s-1) 0 0;
	}
</style>
