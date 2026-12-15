<script lang="ts">
	// The Notes and files tab (docs/SERVICE-PAGE-PLAN.md section 2): a note per team (yours first),
	// then the files, readings, series and playlist, then Creative's shoots, then the prep list.
	// A heading with nothing under it is not drawn, and what a viewer may not see is not in the
	// data. A leader gets Change on their own team's note only (the server checks the team again);
	// someone who manages worship documents gets "Add a file" for this date.
	import { tick } from 'svelte';
	import { serviceName } from '#lib/catalog.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Button, Field } from '#lib/components/ui/index.js';
	import { expand } from '#lib/motion.js';
	import { NEED_STATUSES } from '#lib/prep.js';
	import { filesEmpty, NOTE_MAX, type FilesPart, type TeamNote } from '#lib/service-files.js';
	import { spotMapHref } from '#lib/shot-spots.js';
	import { shortDate } from '#lib/team.js';
	import { kindName, receivedLabel, WORSHIP_KINDS, WORSHIP_SERVICES } from '#lib/worship.js';

	let { files, empty, date }: { files: FilesPart; empty: boolean; date: string } = $props();

	let editing = $state<string | null>(null);
	let saving = $state(false);
	let draft = $state('');
	let adding = $state(false);
	let addBusy = $state(false);

	async function change(n: TeamNote) {
		editing = n.key;
		draft = n.note;
		await tick();
		document.getElementById(`note-${n.key}`)?.focus();
	}
	/** Closes a form and puts focus back on the button that opened it. */
	async function close(key: string) {
		if (key === 'file') adding = false;
		else editing = null;
		await tick();
		document.querySelector<HTMLElement>(`[data-edit="${key}"]`)?.focus();
	}
	async function startAdd() {
		adding = true;
		await tick();
		document.getElementById('add-file')?.focus();
	}

	const docServices = $derived(
		files.docs ? WORSHIP_SERVICES.filter((s) => files.docs!.files[s].length) : []
	);
	const fileKind = (ext: string) =>
		ext === 'pdf'
			? 'PDF, opens in a new tab'
			: ext === 'docx' || ext === 'doc'
				? 'Word file'
				: 'File';
	const needWords = (s: string) => NEED_STATUSES.find((x) => x.key === s)?.label ?? s;
	const anyFiles = $derived(
		docServices.length > 0 || files.readings.length > 0 || files.playlists.length > 0
	);
	const hasFilesBlock = $derived(anyFiles || files.orderCame || !!files.series || files.canAddFile);
</script>

<div class="files">
	{#if empty && filesEmpty(files)}
		<p class="none">No service on this date.</p>
	{:else}
		{#if files.notes.length}
			<section aria-labelledby="f-notes">
				<h2 id="f-notes">Notes</h2>
				<ul class="rows">
					{#each files.notes as n (n.key)}
						<li>
							<span class="name">{n.label}</span>
							<span class="val" class:unset={!n.note}>{n.note || 'No note yet'}</span>
							{#if n.edit && editing !== n.key}
								<span class="act">
									<Button variant="quiet" size="sm" data-edit={n.key} onclick={() => change(n)}>
										{n.note ? 'Change' : 'Add a note'}<span class="visually-hidden">
											{n.label}
										</span>
									</Button>
								</span>
							{/if}
							{#if n.edit && editing === n.key}
								<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
								<form
									class="edit"
									method="post"
									action="?/note"
									onkeydown={(e) => {
										if (e.key === 'Escape') close(n.key);
									}}
									transition:expand
									use:busyEnhance={{
										busy: (b) => (saving = b),
										toast: true,
										after: (res) => {
											if (res.type === 'success') close(n.key);
										}
									}}
								>
									<input type="hidden" name="team" value={n.edit.team} />
									<input type="hidden" name="serviceId" value={n.edit.serviceId} />
									<input type="hidden" name="version" value={n.edit.version} />
									<Field
										label="Note, {n.label}"
										hideLabel
										id="note-{n.key}"
										name="note"
										type="textarea"
										rows={3}
										maxlength={NOTE_MAX}
										bind:value={draft}
										hint="Up to {NOTE_MAX} characters. Leave it empty to clear the note."
									/>
									<div class="buttons">
										<Button type="submit" size="sm" busy={saving}>Save</Button>
										<Button variant="quiet" size="sm" onclick={() => close(n.key)}>Cancel</Button>
									</div>
								</form>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		{#if hasFilesBlock}
			<section aria-labelledby="f-files">
				<h2 id="f-files">Files</h2>
				{#if files.series}
					<p class="line">
						<strong>{files.series.title}</strong>{files.series.preachers
							? `, preaching: ${files.series.preachers}`
							: ''}
					</p>
				{/if}
				{#if docServices.length}
					{#each docServices as s (s)}
						<h3>{serviceName(s)}</h3>
						<ul class="rows plain">
							{#each files.docs!.files[s] as f (f.id)}
								<li>
									<a
										class="file"
										href="/worship-team/{f.id}{f.ext === 'pdf' ? '' : '?download'}"
										target={f.ext === 'pdf' ? '_blank' : undefined}
										rel={f.ext === 'pdf' ? 'noopener' : undefined}
										download={f.ext === 'pdf' ? undefined : f.fileName}
									>
										<span class="val">{kindName(f.kind)}</span>
										<span class="sub">{fileKind(f.ext)}</span>
									</a>
								</li>
							{/each}
						</ul>
					{/each}
					{#if files.docs?.latest}
						<p class="foot">Received {receivedLabel(files.docs.latest)}.</p>
					{/if}
				{:else if files.orderCame && !files.docs}
					<p class="line">The order of worship has come in. It is on the Order tab.</p>
				{:else if files.docs && files.canAddFile}
					<p class="line quiet">
						The orders of worship are not here yet. They usually come by Wednesday evening.
					</p>
				{/if}
				{#if files.readings.length}
					<h3>Readings</h3>
					<p class="line">{files.readings.join(', ')}</p>
				{/if}
				{#if files.playlists.length}
					<h3>Playlist</h3>
					<ul class="rows plain">
						{#each files.playlists as p (p.service)}
							<li>
								<a class="file" href={p.url} target="_blank" rel="noopener">
									<span class="val">{p.service}</span>
									<span class="sub">Opens in a new tab</span>
								</a>
							</li>
						{/each}
					</ul>
				{/if}
				{#if files.canAddFile}
					{#if !adding}
						<p class="add">
							<Button variant="quiet" size="sm" data-edit="file" onclick={startAdd}>
								Add a file
							</Button>
						</p>
					{:else}
						<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
						<form
							class="edit"
							method="post"
							action="?/addFile"
							onkeydown={(e) => {
								if (e.key === 'Escape') close('file');
							}}
							enctype="multipart/form-data"
							transition:expand
							use:busyEnhance={{
								busy: (b) => (addBusy = b),
								toast: true,
								after: (res) => {
									if (res.type === 'success') close('file');
								}
							}}
						>
							<Field
								id="add-file"
								label="The file"
								hint="A PDF or a Word file, up to 10 MB, for {shortDate(
									date
								)}. The same file name on the same day replaces the one before."
							>
								{#snippet children(a)}
									<input
										class="input"
										type="file"
										name="file"
										accept=".pdf,.docx,.doc"
										required
										{...a}
									/>
								{/snippet}
							</Field>
							<Field
								id="add-service"
								label="Service"
								type="select"
								name="service"
								value=""
								options={[
									{ value: '', label: 'Take it from the file' },
									...WORSHIP_SERVICES.map((s) => ({ value: s, label: serviceName(s) }))
								]}
							/>
							<Field
								id="add-kind"
								label="What it is"
								type="select"
								name="kind"
								value=""
								options={[
									{ value: '', label: 'Take it from the file' },
									...WORSHIP_KINDS.map((k) => ({ value: k, label: kindName(k) }))
								]}
							/>
							<div class="buttons">
								<Button type="submit" size="sm" busy={addBusy}>Add the file</Button>
								<Button variant="quiet" size="sm" onclick={() => close('file')}>Cancel</Button>
							</div>
						</form>
					{/if}
				{/if}
			</section>
		{/if}

		{#if files.shoots}
			<section aria-labelledby="f-creative">
				<h2 id="f-creative">Creative</h2>
				{#each files.shoots as s (s.id)}
					<h3>{s.title}</h3>
					<ul class="rows plain">
						<li>
							<a class="file" href="/my/shoots?open={encodeURIComponent(s.id)}">
								<span class="val">Shot list</span>
								<span class="sub">
									{s.shots.length
										? s.shots.slice(0, 4).join(', ')
										: [s.start, s.place].filter(Boolean).join(', ')}
								</span>
							</a>
						</li>
						{#if s.spots}
							<li>
								<a class="file" href={spotMapHref(s.spots.mapId)}>
									<span class="val">Shot spots</span>
									<span class="sub">{s.spots.names.join(', ')}</span>
								</a>
							</li>
						{/if}
						<li>
							{#if s.albumUrl}
								<a class="file" href={s.albumUrl} target="_blank" rel="noopener">
									<span class="val">Upload here</span>
									<span class="sub">
										{s.uploadBy ? `Upload by ${shortDate(s.uploadBy)}` : 'No upload date set'}
									</span>
								</a>
							{:else}
								<span class="file">
									<span class="val">No upload link yet</span>
									<span class="sub">
										{s.uploadBy ? `Upload by ${shortDate(s.uploadBy)}` : 'No upload date set'}
									</span>
								</span>
							{/if}
						</li>
					</ul>
				{/each}
				<h3>Cards and spots</h3>
				<ul class="rows plain">
					<li>
						<a class="file" href="/my/shoots/card/photo">
							<span class="val">Photo field card</span>
							<span class="sub">Settings and steps to copy</span>
						</a>
					</li>
					<li>
						<a class="file" href="/my/shoots/card/video">
							<span class="val">Video field card</span>
							<span class="sub">Settings and steps to copy</span>
						</a>
					</li>
					<li>
						<a class="file" href="/my/shoots/spots">
							<span class="val">Shot spot maps</span>
							<span class="sub">Where to stand in each room</span>
						</a>
					</li>
					{#if !files.shoots.length}
						<li>
							<a class="file" href="/my/shoots">
								<span class="val">Uploading</span>
								<span class="sub">
									No shoot is set for this day, so there is no upload link or date here.
								</span>
							</a>
						</li>
					{/if}
				</ul>
			</section>
		{/if}

		{#if files.prep?.length}
			<section aria-labelledby="f-prep">
				<h2 id="f-prep">Sunday prep</h2>
				<ul class="rows">
					{#each files.prep as n (n.id)}
						<li>
							<span class="name">{n.service || 'Sunday'}</span>
							<span class="val">{n.what}</span>
							<span class="sub">{n.from ? `${n.from}, ` : ''}{needWords(n.status)}</span>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		{#if filesEmpty(files)}
			<p class="none">Nothing here yet for this date.</p>
		{/if}
	{/if}
</div>

<style>
	.files {
		display: grid;
		gap: var(--s-6);
		min-width: 0;
	}
	.none,
	.line,
	.foot {
		margin: 0;
		color: var(--ink2);
	}
	.line {
		padding: var(--s-2) var(--s-3);
	}
	.line strong {
		color: var(--ink);
	}
	.quiet,
	.foot {
		font-size: var(--t-sm);
	}
	.foot {
		padding: var(--s-1) var(--s-3);
	}
	h2 {
		margin: 0;
		padding-bottom: var(--s-2);
		border-bottom: 1px solid var(--ln);
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		letter-spacing: var(--track-head);
	}
	h3 {
		margin: var(--s-4) 0 0;
		padding-inline: var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.rows {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.rows > li {
		display: grid;
		grid-template-columns: minmax(6.25rem, 0.8fr) minmax(0, 1.2fr) minmax(0, 1fr);
		align-items: center;
		gap: var(--s-1) var(--s-3);
		min-height: var(--row-table);
		padding: var(--s-1) var(--s-3);
		border-top: 1px solid var(--ln);
	}
	.rows > li:first-child {
		border-top: 0;
	}
	.rows.plain > li {
		display: block;
		padding: 0;
	}
	.file {
		display: grid;
		/* The same first column as the note and prep rows, so every section lines up. */
		grid-template-columns: minmax(6.25rem, 0.8fr) minmax(0, 2.2fr);
		align-items: center;
		gap: var(--s-1) var(--s-3);
		min-height: var(--row-table);
		padding: var(--s-1) var(--s-3);
		color: inherit;
		text-decoration: none;
	}
	/* A row that opens something reads as a link (accent, regular); a value stays bold. */
	a.file .val {
		color: var(--acc);
		font-weight: var(--w-regular);
	}
	a.file:hover .val {
		text-decoration: underline;
	}
	.name {
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: break-word;
	}
	.val {
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
	.val.unset {
		color: var(--ink3);
		font-weight: var(--w-regular);
	}
	.sub {
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: break-word;
	}
	/* A quiet button's own padding is --s-4: pull it out so its words meet the row's edges. */
	.act {
		justify-self: end;
		margin-inline: calc(var(--s-4) * -1);
	}
	.edit {
		grid-column: 1 / -1;
		display: grid;
		gap: var(--s-2);
		padding: var(--s-2) var(--s-3);
	}
	.add {
		margin: 0 0 0 calc(var(--s-3) - var(--s-4));
		padding-block: var(--s-2);
	}
	.buttons {
		display: flex;
		gap: var(--s-2);
	}
	@media (max-width: 639.98px) {
		.rows > li,
		.file {
			grid-template-columns: minmax(0, 1fr) auto;
		}
		.name,
		.sub,
		.val {
			grid-column: 1 / -1;
		}
		.act {
			grid-column: 1 / -1;
			justify-self: start;
		}
	}
</style>
