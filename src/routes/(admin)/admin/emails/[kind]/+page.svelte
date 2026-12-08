<script lang="ts">
	// One short email's words: the subject, an opening and a closing. Between them sit the
	// fixed live parts (shown locked; they fill themselves in for each person). The preview on
	// the right redraws a moment after you stop typing, with real rota data for the chosen
	// person. Publish makes the email use these words; Save as a draft (in More) keeps a
	// draft. Nothing is sent.
	import { untrack } from 'svelte';
	import { deserialize, enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Button, Card, Field, FormLayout, Hidden, Menu } from '#lib/components/ui/index.js';
	import EmailSending from '#lib/components/content/EmailSending.svelte';
	import MediaChoiceSheet from '#lib/components/content/MediaChoiceSheet.svelte';
	import TokenList from '#lib/components/content/TokenList.svelte';
	import FixedParts from '#lib/components/content/FixedParts.svelte';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import EmailPreview from '#lib/components/content/EmailPreview.svelte';
	import HistoryTable from '#lib/components/content/HistoryTable.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import { SaveSheet, useUnsavedGuard } from '#lib/editor/index.js';
	import { barActions, docState } from '#lib/editor/doc-state.js';
	import { toast } from '#lib/toast.svelte.js';
	import { tokenWord, withToken } from '#lib/email-token-words.js';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	type Copy = { subject: string; intro: string; closing: string; hero: string };
	type FormShape = {
		message?: string;
		field?: string;
		stale?: boolean;
		updatedAt?: string;
		restored?: boolean;
		values?: Copy & { note: string };
		sendingNote?: string;
	} | null;
	type Preview = { subject: string; preheader: string; html: string; text: string } | null;

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);

	let saved = $state<Copy>(untrack(() => ({ ...data.copy })));
	const start = untrack(() => (form as FormShape)?.values ?? { ...data.copy, note: '' });
	let subject = $state(start.subject);
	let intro = $state(start.intro);
	let closing = $state(start.closing);
	let hero = $state(start.hero);
	let picking = $state(false);
	const picture = $derived(data.pictures.find((p) => p.ref === hero));
	let note = $state('');
	let base = $state(untrack(() => data.doc?.updatedAt ?? ''));
	let saveOpen = $state(false);
	let goLive = $state(false);
	let submitting = $state(false);

	let preview = $state<Preview>(untrack(() => data.preview.preview));
	let noEmail = $state<string | null>(untrack(() => data.preview.noEmail));
	let problem = $state<{ field: string; message: string } | null>(null);
	let drawing = $state(false);

	const dirty = $derived(
		subject !== saved.subject ||
			intro !== saved.intro ||
			closing !== saved.closing ||
			hero !== saved.hero
	);
	const guard = useUnsavedGuard(() => dirty);

	const dstate = $derived(
		docState({
			doc: data.doc ? { status: data.doc.status, hasChanges: data.doc.hasChanges } : null,
			dirty,
			hasBuiltIn: true
		})
	);
	const acts = $derived(barActions(dstate.key, { canPublish: true, hasPreview: true }));
	const savedLine = $derived(
		[
			data.doc && !dirty
				? `Last edited by ${data.doc.updatedBy}, ${fmtAgo(data.doc.updatedAt)}`
				: '',
			`Goes out: ${data.when}`
		]
			.filter(Boolean)
			.join('. ')
	);
	// "Insert" beside the opening and closing: the same fill-in words the server accepts in
	// every field (checkEmailCopy), added at the end of what is typed.
	const insertItems = (put: (token: string) => void) =>
		data.tokens.map((t) => ({ label: tokenWord(t.token), onselect: () => put(t.token) }));
	const insertIntro = $derived(
		insertItems((t) => {
			intro = withToken(intro, t);
		})
	);
	const insertClosing = $derived(
		insertItems((t) => {
			closing = withToken(closing, t);
		})
	);
	const menu = $derived(data.revisions.length ? [{ label: 'History', href: '#history' }] : []);
	let previewEl = $state<HTMLElement>();
	function showPreview() {
		previewEl?.scrollIntoView({
			behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
			block: 'start'
		});
		if (dirty) void redraw();
	}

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
		body.set('hero', hero);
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
		void [subject, intro, closing, hero];
		if (!dirty) return;
		clearTimeout(timer);
		timer = setTimeout(redraw, 600);
		return () => clearTimeout(timer);
	});

	function openSave(live: boolean) {
		goLive = live;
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
		return async ({ result, update }) => {
			submitting = false;
			if (result.type === 'success') {
				const d = result.data as
					{ updatedAt?: string; restored?: boolean; message?: string } | undefined;
				saveOpen = false;
				note = '';
				await invalidateAll();
				toast.show({ message: d?.message ?? 'Done.', tone: 'ok' });
				if (d?.restored) {
					subject = data.copy.subject;
					intro = data.copy.intro;
					closing = data.copy.closing;
					hero = data.copy.hero;
				}
				saved = { subject, intro, closing, hero };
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

{#snippet previewCard()}
	<Card title="Preview" label="Email preview">
		{#snippet action()}
			{#if data.preview.people.length}
				<form method="GET">
					<Field
						type="select"
						label="Preview for"
						id="em-person"
						name="person"
						value={data.preview.person}
						options={data.preview.people.map((p) => ({ value: p, label: p }))}
						onchange={(e) => e.currentTarget.form?.requestSubmit()}
					/>
				</form>
			{/if}
		{/snippet}
		<p aria-live="polite">
			{drawing
				? 'Redrawing...'
				: data.preview.person
					? `For ${data.preview.person}. Nothing is sent.`
					: 'With made-up details. Nothing is sent.'}
			{#if data.preview.linkNote}{data.preview.linkNote}{/if}
		</p>
		{#if !data.preview.date}
			<p>There is no upcoming Sunday in the rota copy yet.</p>
		{:else if noEmail}
			<p>{noEmail}</p>
		{:else if preview}
			<EmailPreview
				subject={preview.subject}
				html={preview.html}
				dim={drawing}
				frameTitle="The {data.label} email"
			/>
		{/if}
	</Card>
{/snippet}

{#if data.words}
	<ContentEditor
		measure="960px"
		title={data.label}
		back={{ href: '/admin/emails', label: 'All emails' }}
		bar={{
			state: dstate,
			actions: acts,
			saved: savedLine,
			onSaveDraft: () => openSave(false),
			onPublish: () =>
				dirty
					? openSave(true)
					: (document.getElementById('pub-form') as HTMLFormElement).requestSubmit(),
			preview: { onclick: showPreview },
			menu,
			busy: submitting
		}}
	>
		{#if f?.message && !f.updatedAt && f.field !== 'note'}
			<Notice bad>{f.message}</Notice>
		{/if}

		<EmailSending label={data.label} sending={data.sending} note={f?.sendingNote} />

		<div class="grid-2">
			<form method="POST" action="?/save" use:enhance={submit}>
				<Hidden fields={{ baseUpdatedAt: base, publish: goLive ? '1' : '0', hero }} />

				<FormLayout
					wide
					title="The words"
					lede="The live parts fill themselves in for each person and cannot be taken out."
				>
					<div>
						<p><strong>Picture across the top</strong></p>
						<Button type="button" variant="secondary" icon="image" onclick={() => (picking = true)}>
							{picture ? picture.title : 'The built-in one (or none)'}
						</Button>
					</div>
					<Field
						label="Subject line"
						id="em-subject"
						name="subject"
						max={120}
						maxlength={120}
						bind:value={subject}
						hint="What people see in their inbox."
						error={fieldError('subject')}
					/>
					<Field
						type="textarea"
						label="Opening"
						id="em-intro"
						name="intro"
						rows={4}
						bind:value={intro}
						placeholder="Optional. A line or two before the live parts."
						error={fieldError('intro')}
					/>
					<div class="ins"><Menu label="Insert" items={insertIntro} align="start" /></div>
					<FixedParts parts={data.fixed} />
					<Field
						type="textarea"
						label="Closing"
						id="em-closing"
						name="closing"
						rows={4}
						bind:value={closing}
						placeholder="Optional. A thank you, or who to ask."
						hint="Leave a blank line to start a new paragraph."
						error={fieldError('closing')}
					/>
					<div class="ins"><Menu label="Insert" items={insertClosing} align="start" /></div>
					<div>
						<p><strong>These fill themselves in</strong></p>
						<TokenList
							items={data.tokens.map((t) => ({
								key: t.token,
								word: tokenWord(t.token),
								means: t.means
							}))}
						/>
					</div>
				</FormLayout>

				<SaveSheet
					bind:open={saveOpen}
					bind:note
					{submitting}
					error={f?.field === 'note' ? f.message : null}
					id="em-note"
					kind="email"
					submitLabel={goLive ? 'Publish' : 'Save the draft'}
				/>
			</form>

			<div bind:this={previewEl}>{@render previewCard()}</div>
		</div>

		<MediaChoiceSheet
			bind:open={picking}
			title="Picture across the top"
			items={data.pictures}
			value={hero || null}
			none="The built-in one (or none)"
			empty="No picture in the library is ready for the public yet."
			onpick={(ref) => {
				hero = ref ?? '';
				picking = false;
			}}
		/>

		<form id="pub-form" method="POST" action="?/publish" use:enhance={submit} hidden></form>

		<HistoryTable
			revisions={data.revisions}
			words={actionWords}
			{submit}
			busy={submitting}
			restorable={(r) => r.action !== 'create'}
		/>
	</ContentEditor>
{:else}
	<ContentEditor
		measure="960px"
		title={data.label}
		back={{ href: '/admin/emails', label: 'All emails' }}
		status="Goes out: {data.when}. Its words are fixed."
	>
		<EmailSending label={data.label} sending={data.sending} note={f?.sendingNote} />
		{@render previewCard()}
	</ContentEditor>
{/if}

<style>
	.ins {
		display: flex;
		margin-top: calc(var(--s-2) * -1);
	}
</style>
