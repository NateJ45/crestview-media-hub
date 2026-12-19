<script lang="ts">
	// The fields of a shoot, for the two places a leader adds or changes one: the shoot board's sheet
	// (/admin/shoots) and the service page's panel. Only the fields: each place has its own form,
	// action and buttons. Pictures are due three days after the shoot until someone sets the day
	// themselves, and "Start from a template" fills the fields once (nothing is linked afterwards).
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import { editLinkFor } from '#lib/content-registry.js';
	import { Chip, ChipRow, Field } from '#lib/components/ui/index.js';
	import type { ShootTemplate } from '#lib/shoot-templates.js';
	import { KIND_WORDS, MAX_NEEDS, addDays, type ShootKind } from '#lib/shoots.js';
	import { SITUATIONS, cleanSituations, type SituationKey } from '#lib/shot-list.js';
	import ShotListEditor from './ShotListEditor.svelte';
	import type { ShootValues } from './shoot-values.js';

	let {
		values = $bindable(),
		isNew,
		templates,
		idPrefix = 'shoot-',
		tight = false
	}: {
		values: ShootValues;
		isNew: boolean;
		templates?: ShootTemplate[];
		idPrefix?: string;
		/** In a side panel: the day takes a line of its own. */
		tight?: boolean;
	} = $props();

	// Leaders who may change the templates get a quiet link to their editor.
	const editTemplates = $derived(editLinkFor('shoot-templates', page.data.myRoles ?? []));

	let uploadTouched = untrack(() => !isNew);
	let template = $state('');
	$effect(() => {
		if (values.date && !uploadTouched) values.uploadBy = addDays(values.date, 3);
	});
	$effect(() => {
		const t = template && templates?.find((x) => x.id === template);
		if (!t) return;
		untrack(() => {
			values.title = t.name;
			values.kind = t.kind;
			values.brief = t.brief;
			values.situations = [...t.situations];
			template = '';
		});
	});
	const toggleSituation = (k: SituationKey) =>
		(values.situations = values.situations.includes(k)
			? values.situations.filter((x) => x !== k)
			: cleanSituations([...values.situations, k]));
	const kinds = (Object.keys(KIND_WORDS) as ShootKind[]).map((k) => ({
		value: k,
		label: KIND_WORDS[k]
	}));
</script>

{#if isNew && templates?.length}
	<Field
		label="Start from a template"
		id="{idPrefix}template"
		type="select"
		optional
		options={[
			{ value: '', label: 'Pick one (or start empty)' },
			...templates.map((t) => ({ value: t.id, label: t.name }))
		]}
		bind:value={template}
		hint="Fills the title, photo or video, the shot list and the tricky bits. You can change all of it."
	/>
	{#if editTemplates}
		<div class="edit-row"><EditThis href={editTemplates} label="Edit the templates" /></div>
	{/if}
{/if}
<Field
	label="What is it?"
	id="{idPrefix}title"
	name="title"
	bind:value={values.title}
	placeholder="Like: Advent concert"
/>
<div class="times" class:tight>
	<Field label="Day" id="{idPrefix}date" name="date" type="date" bind:value={values.date} />
	<Field label="Starts" id="{idPrefix}start" name="start" type="time" bind:value={values.start} />
	<Field
		label="Ends"
		id="{idPrefix}end"
		name="endTime"
		type="time"
		optional
		bind:value={values.endTime}
	/>
</div>
<Field
	label="Where"
	id="{idPrefix}place"
	name="place"
	bind:value={values.place}
	placeholder="Like: Sanctuary"
/>
<div class="pair">
	<Field
		label="Photo, video or both"
		id="{idPrefix}kind"
		name="kind"
		type="select"
		options={kinds}
		bind:value={values.kind}
	/>
	<Field
		label="People needed"
		id="{idPrefix}needs"
		name="needs"
		type="number"
		min="1"
		max={MAX_NEEDS}
		bind:value={values.needs}
	/>
</div>
<div class="tricky" role="group" aria-labelledby="{idPrefix}tricky">
	<span class="lbl" id="{idPrefix}tricky">Tricky bits</span>
	<ChipRow label="Tricky bits" wrap>
		{#each SITUATIONS as sit (sit.key)}
			<Chip
				label={sit.label}
				selected={values.situations.includes(sit.key)}
				onclick={() => toggleSituation(sit.key)}
			/>
		{/each}
	</ChipRow>
	<input type="hidden" name="situations" value={values.situations.join(',')} />
	<p class="hint">The field card has a how-to for each one, and the shoot sheet links to it.</p>
</div>
<ShotListEditor bind:value={values.brief} name="brief" id="{idPrefix}brief" label="Shot list" />
<Field
	label="Pictures up by"
	id="{idPrefix}upload"
	name="uploadBy"
	type="date"
	optional
	bind:value={values.uploadBy}
	onchange={() => (uploadTouched = true)}
	hint="Suggested: three days after the shoot."
/>
<Field
	label="Album link"
	id="{idPrefix}album"
	name="albumUrl"
	type="url"
	optional
	bind:value={values.albumUrl}
	hint="Where the pictures go. A volunteer can add it when they say they uploaded."
/>

<style>
	.edit-row {
		display: flex;
		justify-content: flex-end;
	}
	/* The day and its two times share a row; on a phone the day takes the first line. */
	.times {
		display: grid;
		grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 1fr);
		gap: var(--s-3);
		align-items: start;
	}
	.tricky {
		display: grid;
		gap: var(--s-2);
	}
	.tricky .lbl {
		font-weight: var(--w-semi);
	}
	.tricky .hint {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.times.tight {
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
	}
	.times.tight > :global(:first-child) {
		grid-column: 1 / -1;
	}
	@media (max-width: 479.98px) {
		.times {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		}
		.times > :global(:first-child) {
			grid-column: 1 / -1;
		}
	}
	/* Two short fields side by side, their boxes on one line (neither carries a hint). */
	.pair {
		display: grid;
		/* The kind's longest choice ("Photo and video") needs more room than a small number. */
		grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		gap: var(--s-3);
		align-items: start;
	}
</style>
