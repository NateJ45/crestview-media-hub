<script lang="ts">
	// Hub settings: the three Google Form links and the "Being checked" marks, in one plain
	// form. A setting has no draft: Save publishes at once, so there is one button and the
	// "What did you change?" sheet. Earlier versions can be brought back from the history.
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Button, Field, FormLayout, Hidden, SectionHeader } from '#lib/components/ui/index.js';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import EditorFrame from '#lib/components/content/EditorFrame.svelte';
	import HistoryTable from '#lib/components/content/HistoryTable.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import SaveSheet from '#lib/editor/SaveSheet.svelte';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import type { HubSettings } from '#lib/hub-settings.js';
	import { fmtAgo, lastSaved } from '../../format.js';
	import type { PageProps } from './$types';

	type FormShape = {
		message?: string;
		stale?: boolean;
		problems?: { field: string; message: string }[];
		updatedAt?: string;
		restored?: boolean;
		values?: HubSettings & { note: string };
	} | null;

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);
	const problem = (field: string) => f?.problems?.find((p) => p.field === field)?.message ?? null;

	const snap = (s: HubSettings) => ({
		join: s.joinFormUrl,
		training: s.trainingFormUrl,
		problem: s.problemFormUrl,
		desk: s.checked.desk,
		slides: s.checked.slides,
		stream: s.checked.stream,
		order: s.checked.order
	});
	const first = untrack(() => snap(data.settings));
	let saved = $state(first);
	const start = untrack(() => (form as FormShape)?.values);
	let join = $state(start?.joinFormUrl ?? first.join);
	let training = $state(start?.trainingFormUrl ?? first.training);
	let problemUrl = $state(start?.problemFormUrl ?? first.problem);
	let desk = $state(start?.checked.desk ?? first.desk);
	let slides = $state(start?.checked.slides ?? first.slides);
	let stream = $state(start?.checked.stream ?? first.stream);
	let order = $state(start?.checked.order ?? first.order);
	let note = $state('');
	let base = $state(untrack(() => data.doc?.updatedAt ?? ''));
	let saveOpen = $state(false);
	let submitting = $state(false);

	const dirty = $derived(
		join !== saved.join ||
			training !== saved.training ||
			problemUrl !== saved.problem ||
			desk !== saved.desk ||
			slides !== saved.slides ||
			stream !== saved.stream ||
			order !== saved.order
	);
	const guard = useUnsavedGuard(() => dirty);

	const statusLine = $derived(
		dirty
			? 'You have changes that are not saved.'
			: data.doc
				? `${lastSaved(data.doc.updatedAt)}.`
				: 'Using the built-in settings until you save.'
	);
	const frameState = $derived({
		label: data.doc ? 'Live' : 'Built-in settings',
		tone: data.doc ? ('ok' as const) : ('neutral' as const)
	});
	const menu = $derived(data.revisions.length ? [{ label: 'History', href: '#history' }] : []);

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
					const s = snap(data.settings);
					join = s.join;
					training = s.training;
					problemUrl = s.problem;
					desk = s.desk;
					slides = s.slides;
					stream = s.stream;
					order = s.order;
				}
				saved = { join, training, problem: problemUrl, desk, slides, stream, order };
				base = d?.updatedAt ?? data.doc?.updatedAt ?? base;
				await update({ reset: false, invalidateAll: false });
			} else {
				await update({ reset: false });
				// A problem with the note keeps the sheet open; a problem beside a field closes it.
				saveOpen = result.type === 'failure' && !!problem('note');
			}
		};
	};

	const actionWords: Record<string, string> = {
		create: 'Started',
		save: 'Saved',
		publish: 'Went live',
		restore: 'Brought back an older version'
	};
</script>

<svelte:window onbeforeunload={guard.onUnload} />

{#snippet primary()}
	{#if dirty || !data.doc}
		<Button type="button" onclick={() => (saveOpen = true)} disabled={submitting}>Save</Button>
	{/if}
{/snippet}

<ContentEditor
	title="Hub settings"
	back={{ href: '/admin/content', label: 'All content' }}
	status={statusLine}
	{primary}
	{menu}
>
	<EditorFrame
		state={frameState}
		saved={data.doc ? lastSaved(data.doc.updatedAt) : ''}
		by={data.doc?.updatedBy ?? ''}
		published={data.doc?.published
			? { by: data.doc.published.by, when: fmtAgo(data.doc.published.at) }
			: null}
		visibility="Everyone who uses the hub sees these. Saving makes the change live straight away: there is no draft."
		label="About these settings"
	>
		{#if f?.message}<Notice bad={!!f.problems?.length || f.stale}>{f.message}</Notice>{/if}

		<form method="POST" action="?/save" use:enhance={submit}>
			<Hidden fields={{ baseUpdatedAt: base }} />

			<FormLayout
				wide
				lede="Where the Google Forms are, and which pages still say they are being checked. Both change what volunteers see the moment you save."
			>
				<Field
					type="url"
					label="Join the team form"
					id="hs-join"
					name="joinFormUrl"
					bind:value={join}
					error={problem('joinFormUrl')}
					hint={'Where "Fill in the join form" and "Copy join link" go.'}
				/>
				<Field
					type="url"
					label="What can you do? (training) form"
					id="hs-training"
					name="trainingFormUrl"
					bind:value={training}
					error={problem('trainingFormUrl')}
					hint="The form people use to say what they are trained to do, when the in-app one is off."
				/>
				<Field
					type="url"
					label="Something went wrong on Sunday form"
					id="hs-problem"
					name="problemFormUrl"
					bind:value={problemUrl}
					error={problem('problemFormUrl')}
					hint={'Where "Something\'s wrong?" goes, when the in-app one is off.'}
				/>

				<div class="stack" role="group" aria-labelledby="hs-marks">
					<SectionHeader
						level={3}
						id="hs-marks"
						title="Checked at the booth"
						lede={'Tick one once a coordinator has checked its words against the real booth. The "Being checked" label goes away.'}
					/>
					<Field
						type="checkbox"
						label="Sound desk trainer"
						id="hs-desk"
						name="checked_desk"
						bind:checked={desk}
						hint="The desk's controls and what they do."
					/>
					<Field
						type="checkbox"
						label="Slides trainer"
						id="hs-slides"
						name="checked_slides"
						bind:checked={slides}
						hint="The slides screen and the steps for a Sunday."
					/>
					<Field
						type="checkbox"
						label="Stream trainer"
						id="hs-stream"
						name="checked_stream"
						bind:checked={stream}
						hint="The stream screen and what to watch for."
					/>
					<Field
						type="checkbox"
						label="The usual order of service"
						id="hs-order"
						name="checked_order"
						bind:checked={order}
						hint="How each service usually runs, with what each job does."
					/>
				</div>
			</FormLayout>

			<SaveSheet
				bind:open={saveOpen}
				bind:note
				{submitting}
				error={problem('note')}
				id="hs-note"
				submitLabel="Save"
			/>
		</form>

		<HistoryTable revisions={data.revisions} words={actionWords} {submit} busy={submitting} />
	</EditorFrame>
</ContentEditor>
