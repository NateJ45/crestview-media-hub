<script lang="ts">
	// The Photo or Video field card (`?job=`), edited with the shared ListEditor inside
	// EditorFrame: the camera, "Being checked", the one-line intro, then the four lists (settings,
	// every-shot steps, the fix list, the lines under the glance part). Save draft keeps a draft
	// (readers still see the published card); Publish makes it live. The built-in card is the
	// starting point until someone saves, and the fallback if a saved card is ever invalid.
	// Earlier versions come back from the history; "Use the built-in card" archives, never deletes.
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Field, FormLayout, Hidden } from '#lib/components/ui/index.js';
	import SectionIndex, { type IndexSection } from '#lib/components/admin/SectionIndex.svelte';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import EditorFrame from '#lib/components/content/EditorFrame.svelte';
	import HistoryTable from '#lib/components/content/HistoryTable.svelte';
	import ListEditor from '#lib/components/content/ListEditor.svelte';
	import SituationEditor from '#lib/components/content/SituationEditor.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import { afterAction, savedLine } from '#lib/editor/after-action.js';
	import { barActions, docState } from '#lib/editor/doc-state.js';
	import { toast } from '#lib/toast.svelte.js';
	import SaveSheet from '#lib/editor/SaveSheet.svelte';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import {
		CAMERA_LABELS,
		CAMERA_MAKES,
		FIELD_CARD_LIMITS,
		FIX_FIELDS,
		LINE_FIELDS,
		SECTION_TITLES,
		SETTING_FIELDS,
		STEP_FIELDS,
		fieldCardPath,
		type CameraMake,
		type FieldCard,
		type FieldCardProblems,
		type FixItem,
		type LineItem,
		type LineSection,
		type SettingItem,
		type SituationItem,
		type StepItem
	} from '#lib/field-cards.js';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	type FormShape = {
		message?: string;
		stale?: boolean;
		noteProblem?: boolean;
		problems?: FieldCardProblems;
		updatedAt?: string;
		restored?: boolean;
	} | null;

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);
	const refusal = $derived(f?.message && !f.updatedAt ? f : null);

	const start = untrack(() => data.card as FieldCard);
	let camera = $state<CameraMake>(start.camera);
	let checked = $state(start.checked);
	let intro = $state(start.intro);
	let settings = $state<SettingItem[]>(structuredClone(start.settings));
	let steps = $state<StepItem[]>(structuredClone(start.steps));
	let fixes = $state<FixItem[]>(structuredClone(start.fixes));
	let lines = $state<LineItem[]>(structuredClone(start.lines));
	let situations = $state<SituationItem[]>(structuredClone(start.situations));

	const current = (): FieldCard => ({
		job: data.job,
		camera,
		checked,
		intro,
		settings,
		steps,
		fixes,
		lines,
		situations
	});
	const snapshot = (c: FieldCard) => JSON.stringify(c);
	let saved = $state(untrack(() => snapshot(data.card as FieldCard)));
	let note = $state('');
	let base = $state(untrack(() => data.doc?.updatedAt ?? ''));
	let saveOpen = $state(false);
	let publishing = $state(false);
	let submitting = $state(false);

	const archived = $derived(data.doc?.status === 'archived');
	const json = $derived(snapshot(current()));
	const dirty = $derived(json !== saved);
	const guard = useUnsavedGuard(() => dirty);

	// The index: Basics and the four lists. "Changed" compares each part with the saved copy.
	let currentSection = $state('basics');
	const was = $derived(JSON.parse(saved) as FieldCard);
	const differs = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);
	const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
	const problemIn = (p: unknown) =>
		!!p && (Array.isArray(p) ? p.length > 0 : Object.keys(p).length > 0);
	const sections = $derived<IndexSection[]>([
		{
			id: 'basics',
			label: 'Camera and intro',
			summary: `${CAMERA_LABELS[camera]}, ${checked ? 'checked' : 'being checked'}`,
			changed: camera !== was.camera || checked !== was.checked || intro !== was.intro,
			problem: !!f?.problems?.intro
		},
		{
			id: 'settings',
			label: 'Set it once',
			summary: count(settings.length, 'setting', 'settings'),
			changed: differs(settings, was.settings),
			problem: problemIn(f?.problems?.settings)
		},
		{
			id: 'steps',
			label: 'Every shot',
			summary: count(steps.length, 'step', 'steps'),
			changed: differs(steps, was.steps),
			problem: problemIn(f?.problems?.steps)
		},
		{
			id: 'fixes',
			label: 'Fix it',
			summary: count(fixes.length, 'fix', 'fixes'),
			changed: differs(fixes, was.fixes),
			problem: problemIn(f?.problems?.fixes)
		},
		{
			id: 'lines',
			label: 'Under the glance part',
			summary: count(lines.length, 'line', 'lines'),
			changed: differs(lines, was.lines),
			problem: problemIn(f?.problems?.lines)
		},
		{
			id: 'situations',
			label: 'Tricky situations',
			summary: count(situations.length, 'situation', 'situations'),
			changed: differs(situations, was.situations),
			problem: problemIn(f?.problems?.situations)
		}
	]);

	const doc = $derived(docState({ doc: data.doc, dirty }));
	const actions = $derived(barActions(doc.key, { hasPreview: false }));
	const savedText = $derived(
		data.doc ? savedLine(fmtAgo(data.doc.updatedAt), data.doc.updatedBy) : ''
	);

	const other = $derived(data.job === 'photo' ? 'video' : 'photo');
	const submitById = (id: string) =>
		(document.getElementById(id) as HTMLFormElement).requestSubmit();
	const menu = $derived([
		{ label: 'See the card as people do', href: fieldCardPath(data.job) },
		{
			label: `Edit the ${other === 'photo' ? 'Photo' : 'Video'} card`,
			href: `/admin/content/field-cards?job=${other}`
		},
		...(data.revisions.length ? [{ label: 'History', href: '#history' }] : []),
		...(!archived && data.doc
			? [{ label: 'Use the built-in card', onselect: () => submitById('archive-form') }]
			: [])
	]);

	const blank = (keys: string[]) => () => ({
		id: globalThis.crypto.randomUUID(),
		...Object.fromEntries(keys.map((k) => [k, '']))
	});
	const lineFields = $derived(
		LINE_FIELDS.map((fl) =>
			fl.key === 'section'
				? {
						...fl,
						options: (Object.keys(SECTION_TITLES[data.job]) as LineSection[]).map((s) => ({
							value: s,
							label: SECTION_TITLES[data.job][s]
						}))
					}
				: fl
		)
	);
	const sectionWord = (s: unknown) => SECTION_TITLES[data.job][(s as LineSection) ?? 'rules'] ?? '';

	function ask(publish: boolean) {
		publishing = publish;
		saveOpen = true;
	}
	const publish = () => (dirty ? ask(true) : submitById('pub-form'));

	function reset(c: FieldCard) {
		camera = c.camera;
		checked = c.checked;
		intro = c.intro;
		settings = structuredClone(c.settings);
		steps = structuredClone(c.steps);
		fixes = structuredClone(c.fixes);
		lines = structuredClone(c.lines);
		situations = structuredClone(c.situations);
	}

	const submit: SubmitFunction = ({ action, cancel }) => {
		if (dirty && (action.search.startsWith('?/archive') || action.search.startsWith('?/restore'))) {
			cancel();
			toast.show({ message: 'Save or undo your changes first.', tone: 'info' });
			return;
		}
		submitting = true;
		const plainSave = action.search === '?/save';
		return async ({ result, update }) => {
			submitting = false;
			const ok = await afterAction({
				result,
				update,
				refresh: () => invalidateAll(),
				onSuccess: (d) => {
					saveOpen = false;
					note = '';
					if (!plainSave) reset(data.card as FieldCard);
					saved = plainSave ? snapshot(current()) : snapshot(data.card as FieldCard);
					base = (d.updatedAt as string | undefined) ?? data.doc?.updatedAt ?? base;
				}
			});
			if (!ok) saveOpen = result.type === 'failure' && !!(result.data as FormShape)?.noteProblem;
		};
	};

	const LEDE =
		'Write for someone who has never held a camera: instructions, never theory. Camera words in curly brackets ({shutterMode}, {trackingFocus}, {expComp}, {battery}) fill in from the camera below. Room rules name places and actions, never people.';

	const actionWords: Record<string, string> = {
		create: 'Built-in copy',
		save: 'Saved',
		publish: 'Went live',
		restore: 'Brought back an older version',
		archive: 'Went back to the built-in',
		unarchive: 'Brought back'
	};
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<ContentEditor
	title={data.title}
	back={{ href: '/admin/content', label: 'All content' }}
	bar={{
		state: doc,
		actions,
		saved: savedText,
		onSaveDraft: () => ask(false),
		onPublish: publish,
		archived: archived
			? { label: 'Bring my card back', onclick: () => submitById('unarchive-form') }
			: undefined,
		menu,
		busy: submitting
	}}
>
	<EditorFrame
		state={{ label: doc.label, tone: doc.tone }}
		saved={data.doc ? savedText : ''}
		by={data.doc?.updatedBy ?? ''}
		published={data.doc?.published
			? { by: data.doc.published.by, when: fmtAgo(data.doc.published.at) }
			: null}
		visibility="The Creative team and the leaders read this card from the shoot board, on a phone, often mid-service. Saving a draft changes nothing for them until you publish."
		label="About field cards"
	>
		{#if refusal}<Notice bad={!!refusal.problems || refusal.stale || refusal.noteProblem}>
				{refusal.message}
			</Notice>{/if}

		<form method="POST" action={publishing ? '?/publish' : '?/save'} use:enhance={submit}>
			<Hidden fields={{ baseUpdatedAt: base, card: json }} />
			<FormLayout wide lede={LEDE}>
				<SectionIndex {sections} bind:current={currentSection} label="Parts of this card">
					{#snippet section(sec)}
						{#if sec.id === 'basics'}
							<div class="stack">
								<Field
									label="Camera"
									id="fc-camera"
									type="select"
									options={CAMERA_MAKES.map((m) => ({ value: m, label: CAMERA_LABELS[m] }))}
									bind:value={camera}
									hint="The card uses the words printed on this camera."
								/>
								<Field
									type="checkbox"
									label="The numbers have been tried in the room"
									id="fc-checked"
									bind:checked
									hint={'Until this is ticked, the card says "Being checked".'}
								/>
								<Field
									label="One line at the top"
									id="fc-intro"
									bind:value={intro}
									max={FIELD_CARD_LIMITS.intro}
									error={f?.problems?.intro}
								/>
							</div>
						{:else if sec.id === 'settings'}
							<ListEditor
								bind:items={settings}
								fields={SETTING_FIELDS}
								itemLabel={(i) => `${i.set || 'New setting'}: ${i.to || ''}`}
								newItem={blank(['set', 'to', 'note']) as () => SettingItem}
								problems={f?.problems?.settings}
								addLabel="Add a setting"
								uid="fcs"
							/>
						{:else if sec.id === 'steps'}
							<ListEditor
								bind:items={steps}
								fields={STEP_FIELDS}
								itemLabel={(i) => String(i.text || 'New step')}
								newItem={blank(['text']) as () => StepItem}
								problems={f?.problems?.steps}
								addLabel="Add a step"
								uid="fcp"
							/>
						{:else if sec.id === 'fixes'}
							<ListEditor
								bind:items={fixes}
								fields={FIX_FIELDS}
								itemLabel={(i) => String(i.when || 'New fix')}
								newItem={blank(['when', 'fix']) as () => FixItem}
								problems={f?.problems?.fixes}
								addLabel="Add a fix"
								uid="fcf"
							/>
						{:else if sec.id === 'situations'}
							<SituationEditor bind:items={situations} problems={f?.problems?.situations} />
						{:else}
							<ListEditor
								bind:items={lines}
								fields={lineFields}
								itemLabel={(i) => `${sectionWord(i.section)}: ${String(i.text || 'New line')}`}
								newItem={() => ({ ...blank(['text'])(), section: 'rules' }) as LineItem}
								problems={f?.problems?.lines}
								addLabel="Add a line"
								uid="fcl"
							/>
						{/if}
					{/snippet}
				</SectionIndex>
			</FormLayout>

			<SaveSheet
				bind:open={saveOpen}
				bind:note
				{submitting}
				error={f?.noteProblem ? f.message : null}
				id="fc-note"
				submitLabel={publishing ? 'Publish' : 'Save draft'}
			/>
		</form>

		<form id="pub-form" method="POST" action="?/publish" use:enhance={submit} hidden>
			<Hidden fields={{ card: json, note: 'Published the saved draft', baseUpdatedAt: base }} />
		</form>
		<form id="archive-form" method="POST" action="?/archive" use:enhance={submit} hidden></form>
		<form id="unarchive-form" method="POST" action="?/unarchive" use:enhance={submit} hidden></form>

		<HistoryTable revisions={data.revisions} words={actionWords} {submit} busy={submitting} />
	</EditorFrame>
</ContentEditor>
