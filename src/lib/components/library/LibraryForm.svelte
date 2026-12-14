<script lang="ts">
	// Add or edit one library document. `quick` is the phone path: a photo or file, what it is,
	// which room, save; everything else folds under "More details". The server checks it all
	// again (src/lib/server/library-form.ts).
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
	import { Button, Card, Field, IconButton } from '#lib/components/ui/index.js';
	import { GEAR_JOB_WORDS } from '#lib/gear.js';
	import {
		LIBRARY_JOBS,
		LIBRARY_KINDS,
		LIBRARY_KIND_WORDS,
		LIBRARY_LIMITS,
		LIBRARY_STATUSES,
		LIBRARY_STATUS_WORDS,
		LIBRARY_VISIBILITIES,
		LIBRARY_VISIBILITY_WORDS,
		sizeWords,
		type LibraryItem,
		type LibraryProblems
	} from '#lib/library.js';
	import { placeNames } from '#lib/catalog.js';

	let {
		item = null,
		quick = false,
		gear,
		guides,
		others,
		onsaved
	}: {
		/** null = a new document. */
		item?: LibraryItem | null;
		quick?: boolean;
		gear: { id: string; name: string; room: string }[];
		guides: { slug: string; title: string }[];
		/** Documents that could replace this one. */
		others: { id: string; title: string }[];
		onsaved: (saved: { id: string; title: string; searchable: boolean }) => void;
	} = $props();

	const start = () => ({
		title: item?.title ?? '',
		kind: (item?.kind ?? (quick ? 'procedure' : 'manual')) as string,
		room: item?.room ?? '',
		jobs: [...(item?.jobs ?? [])] as string[],
		dated: item?.dated ?? '',
		source: item?.source ?? '',
		summary: item?.summary ?? '',
		link: item?.link ?? '',
		model: item?.model ?? '',
		status: (item?.status ?? 'current') as string,
		supersededBy: item?.supersededBy ?? '',
		visibility: (item?.visibility ?? 'team') as string,
		gear: [...(item?.gear ?? [])],
		guides: [...(item?.guides ?? [])],
		body: item?.bodyFrom === 'typed' ? item.body : ''
	});

	let v = $state(start());
	let problems = $state<LibraryProblems>({});
	let busy = $state(false);
	let chosen = $state('');
	let tooBig = $state(false);
	let addGear = $state('');
	let addGuide = $state('');
	let fileInput = $state<HTMLInputElement>();
	let photoInput = $state<HTMLInputElement>();

	function pick(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		// Only one of the two pickers holds a file.
		const other = input === fileInput ? photoInput : fileInput;
		if (file && other) other.value = '';
		chosen = file ? `${file.name} (${sizeWords(file.size)})` : '';
		tooBig = !!file && file.size > LIBRARY_LIMITS.fileBytes;
	}

	const words = <K extends string>(list: readonly K[], map: Record<K, string>) =>
		list.map((k) => ({ value: k as string, label: map[k] }));
	const gearName = (id: string) => gear.find((g) => g.id === id)?.name ?? id;
	const guideName = (slug: string) => guides.find((g) => g.slug === slug)?.title ?? slug;
	const toggleJob = (j: string) =>
		(v.jobs = v.jobs.includes(j) ? v.jobs.filter((x) => x !== j) : [...v.jobs, j]);

	// Beside the basics (from 1280px) the rest has the room: it is open and needs no fold. Below
	// that it folds, and opens when something inside it needs fixing.
	let wide = $state(false);
	onMount(() => {
		const m = matchMedia('(min-width: 1280px)');
		wide = m.matches;
		const on = () => (wide = m.matches);
		m.addEventListener('change', on);
		return () => m.removeEventListener('change', on);
	});
	const folded = $derived(
		Object.keys(problems).some((k) => !['file', 'kind', 'room', 'title'].includes(k))
	);
</script>

<form
	method="post"
	action="?/save"
	enctype="multipart/form-data"
	novalidate
	use:enhance={({ formElement, cancel }) => {
		if (tooBig) {
			problems = { file: 'That file is too big. Save a smaller copy.' };
			cancel();
			return;
		}
		busy = true;
		return async ({ result, update }) => {
			busy = false;
			if (result.type === 'failure') {
				problems = (result.data?.problems ?? {}) as LibraryProblems;
				return;
			}
			if (result.type !== 'success') return update();
			problems = {};
			const saved = result.data as { id: string; title: string; searchable: boolean };
			if (!item) {
				// Ready for the next page: keep the kind and room.
				const { kind, room, visibility } = v;
				v = { ...start(), kind, room, visibility };
				formElement.reset();
				chosen = '';
			} else await update({ reset: false });
			onsaved(saved);
		};
	}}
>
	<div class="cols" class:quick>
		<Card title={item ? 'File and basics' : 'What is it?'}>
			<div class="stack basics">
				<fieldset>
					<legend>
						{item?.file ? 'Replace the file (the old one is kept)' : 'The file or photo'}
					</legend>
					<div class="pickers">
						<label class="pickbtn">
							<span>Take a photo</span>
							<input
								bind:this={photoInput}
								type="file"
								name="file"
								accept="image/*"
								capture="environment"
								onchange={pick}
							/>
						</label>
						<label class="pickbtn">
							<span>Choose a file</span>
							<input
								bind:this={fileInput}
								type="file"
								name="file"
								accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx,.pptx,.txt"
								onchange={pick}
							/>
						</label>
					</div>
					<p class="hint" role="status">
						{chosen
							? `Chosen: ${chosen}`
							: item?.file
								? `Now: ${item.file.name}`
								: `PDF, picture, Word, Excel, PowerPoint or text, up to ${LIBRARY_LIMITS.fileBytes / 1_000_000} MB.`}
					</p>
					{#if problems.file || tooBig}
						<p class="err" role="alert">{problems.file ?? 'That file is too big.'}</p>
					{/if}
				</fieldset>
				<Field
					label="What kind of thing is it?"
					id="lib-kind"
					name="kind"
					type="select"
					options={words(LIBRARY_KINDS, LIBRARY_KIND_WORDS)}
					error={problems.kind}
					bind:value={v.kind}
				/>
				<fieldset>
					<legend>Room</legend>
					<div class="chips">
						{#each [...new Set(['', ...placeNames(), v.room])] as r (r)}
							<ChoiceChip
								type="radio"
								name="room"
								value={r}
								label={r || 'Neither or both'}
								checked={v.room === r}
								onchange={() => (v.room = r)}
							/>
						{/each}
					</div>
				</fieldset>
				<Field
					label="Title"
					optional={!item}
					id="lib-title"
					name="title"
					maxlength={LIBRARY_LIMITS.title}
					error={problems.title}
					bind:value={v.title}
				/>
				<Field
					label="Who can see it"
					id="lib-visibility"
					name="visibility"
					type="select"
					options={words(LIBRARY_VISIBILITIES, LIBRARY_VISIBILITY_WORDS)}
					error={problems.visibility}
					bind:value={v.visibility}
				/>
				{#if quick}
					<Button type="submit" size="lg" full {busy}>Save to the library</Button>
				{/if}
			</div>
		</Card>

		<details class="more" open={!quick || folded || wide}>
			<summary>More details</summary>
			<div class="moregrid">
				<Card title="Facts">
					<div class="stack">
						<div class="two">
							<Field
								label="Date on it"
								id="lib-dated"
								name="dated"
								placeholder="2026-09-30"
								hint="A day, a month or just a year."
								error={problems.dated}
								bind:value={v.dated}
							/>
							<Field
								label="From"
								id="lib-source"
								name="source"
								maxlength={LIBRARY_LIMITS.source}
								hint="A role or a first name."
								error={problems.source}
								bind:value={v.source}
							/>
							<Field
								label="Status"
								id="lib-status"
								name="status"
								type="select"
								hint="Mark an old one Superseded."
								options={words(LIBRARY_STATUSES, LIBRARY_STATUS_WORDS)}
								error={problems.status}
								bind:value={v.status}
							/>
							{#if v.status === 'superseded'}
								<Field
									label="Replaced by"
									id="lib-next"
									name="supersededBy"
									type="select"
									options={[
										{ value: '', label: 'Nothing in the library' },
										...others.map((o) => ({ value: o.id, label: o.title }))
									]}
									error={problems.supersededBy}
									bind:value={v.supersededBy}
								/>
							{/if}
						</div>
						<Field
							label="Official link"
							optional
							hint="For a manual: the maker's page or PDF."
							placeholder="https://"
							id="lib-link"
							name="link"
							type="url"
							maxlength={LIBRARY_LIMITS.link}
							error={problems.link}
							bind:value={v.link}
						/>
						<Field
							label="Model name"
							optional
							id="lib-model"
							name="model"
							maxlength={LIBRARY_LIMITS.model}
							error={problems.model}
							bind:value={v.model}
						/>
						<Field
							label="Short summary"
							optional
							hint="One or two lines the team sees under the title."
							id="lib-summary"
							name="summary"
							type="textarea"
							rows={3}
							maxlength={LIBRARY_LIMITS.summary}
							error={problems.summary}
							bind:value={v.summary}
						/>
					</div>
				</Card>

				<Card title="Links and words">
					<div class="stack">
						<fieldset>
							<legend>Jobs</legend>
							<div class="chips">
								{#each LIBRARY_JOBS as j (j)}
									<ChoiceChip
										type="checkbox"
										name="jobs"
										value={j}
										label={GEAR_JOB_WORDS[j]}
										checked={v.jobs.includes(j)}
										onchange={() => toggleJob(j)}
									/>
								{/each}
							</div>
						</fieldset>
						<div class="two">
							<Field
								label="Gear it is about"
								id="lib-gear"
								type="select"
								options={[
									{ value: '', label: 'Pick an item to link' },
									...gear
										.filter((g) => !v.gear.includes(g.id))
										.map((g) => ({ value: g.id, label: g.room ? `${g.name} (${g.room})` : g.name }))
								]}
								error={problems.gear}
								bind:value={addGear}
								onchange={() => {
									if (addGear) v.gear = [...v.gear, addGear];
									addGear = '';
								}}
							/>
							<Field
								label="Guides it supports"
								id="lib-guide"
								type="select"
								options={[
									{ value: '', label: 'Pick a guide to link' },
									...guides
										.filter((g) => !v.guides.includes(g.slug))
										.map((g) => ({ value: g.slug, label: g.title }))
								]}
								error={problems.guides}
								bind:value={addGuide}
								onchange={() => {
									if (addGuide) v.guides = [...v.guides, addGuide];
									addGuide = '';
								}}
							/>
						</div>
						{#if v.gear.length || v.guides.length}
							<ul class="linked">
								{#each v.gear as id (id)}
									<li>
										<input type="hidden" name="gear" value={id} />
										<span>Gear: {gearName(id)}</span>
										<IconButton
											icon="close"
											label="Unlink {gearName(id)}"
											onclick={() => (v.gear = v.gear.filter((x) => x !== id))}
										/>
									</li>
								{/each}
								{#each v.guides as slug (slug)}
									<li>
										<input type="hidden" name="guides" value={slug} />
										<span>Guide: {guideName(slug)}</span>
										<IconButton
											icon="close"
											label="Unlink {guideName(slug)}"
											onclick={() => (v.guides = v.guides.filter((x) => x !== slug))}
										/>
									</li>
								{/each}
							</ul>
						{/if}
						<Field
							label="What it says"
							id="lib-body"
							name="body"
							type="textarea"
							rows={8}
							hint={item?.bodyFrom === 'file'
								? 'The words were read from the file. Type here only to replace them.'
								: 'A scan or a photo cannot be searched until its words are typed or pasted here.'}
							error={problems.body}
							bind:value={v.body}
						/>
					</div>
				</Card>
			</div>
		</details>
	</div>
	{#if !quick}
		<div class="save">
			<Button type="submit" size="lg" {busy}>{item ? 'Save changes' : 'Add to the library'}</Button>
		</div>
	{/if}
</form>

<style>
	.cols {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
	}
	@media (min-width: 1280px) {
		.cols.quick {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
			align-items: start;
		}
	}
	.more > summary {
		display: flex;
		align-items: center;
		min-height: var(--btn-h);
		font-weight: var(--w-bold);
		color: var(--acc);
		cursor: pointer;
	}
	.cols:not(.quick) .more > summary {
		display: none;
	}
	@media (min-width: 1280px) {
		.more > summary {
			display: none;
		}
	}
	.moregrid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
		gap: var(--gutter);
	}
	/* The full form is wide: its first card sets the boxes side by side. */
	.cols:not(.quick) .basics {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
		align-items: start;
	}
	.stack {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
	}
	.two {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
		gap: var(--s-4);
		align-items: start;
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}
	legend {
		margin-bottom: var(--s-2);
		padding: 0;
		font-weight: var(--w-bold);
	}
	.chips,
	.pickers {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.pickbtn {
		position: relative;
		display: inline-flex;
		flex: 1 1 9rem;
		align-items: center;
		justify-content: center;
		min-height: var(--btn-h-lg);
		padding: 0 var(--s-4);
		border-radius: var(--r-btn);
		box-shadow: var(--ring-2);
		color: var(--acc);
		font-weight: var(--w-bold);
		cursor: pointer;
	}
	.pickbtn input {
		position: absolute;
		inset: 0;
		width: 100%;
		opacity: 0;
		cursor: pointer;
	}
	.pickbtn:focus-within {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.hint,
	.err {
		margin: var(--s-2) 0 0;
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
	.hint {
		color: var(--ink2);
	}
	.err {
		color: var(--badink);
		font-weight: var(--w-bold);
	}
	.linked {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.linked li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.save {
		margin-top: var(--gutter);
	}
</style>
