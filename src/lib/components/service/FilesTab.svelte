<script lang="ts">
	// The Files section of the service page: the orders of worship and other files, readings, series
	// and playlist, then the prep list. A heading with nothing under it is not drawn, and what a
	// viewer may not see is not in the data. "Add a file" is the section's own button (`AddFile`).
	import OrderWatch from '#lib/components/admin/OrderWatch.svelte';
	import { Button, Menu } from '#lib/components/ui/index.js';
	import { contextMenu } from '#lib/components/ui/context-menu.svelte.js';
	import { busyEnhance, postAction } from '#lib/forms/enhance.js';
	import { dayWords, dueWords, NEED_STATUSES } from '#lib/prep.js';
	import { type FilesNeed, type FilesPart } from '#lib/service-files.js';
	import { toast } from '#lib/toast.svelte.js';
	import { filesByService, kindName, receivedLabel } from '#lib/worship.js';
	import { fileDetail, type ListFile } from '#lib/worship-files.js';
	import { fileMenu } from './file-post.js';
	import LatePart from './LatePart.svelte';
	import { dayPanels } from './late-parts.js';
	import { servicePanel } from './service-panel.svelte.js';

	let {
		files,
		date,
		only
	}: {
		files: FilesPart;
		date: string;
		/** The files, or the Sunday prep list: two sections of the column, one view on a phone. */
		only: 'files' | 'prep';
	} = $props();

	// A manager's view of each file (how it was read, who looked) by id, and the archived ones.
	const meta = $derived(new Map((files.manage?.files ?? []).map((f) => [f.id, f])));
	const archived = $derived((files.manage?.files ?? []).filter((f) => f.status === 'archived'));
	const menuOf = (f: ListFile) => [[{ label: 'Move', onselect: () => move(f) }, ...fileMenu(f)]];

	$effect(() => {
		if (files.manage || files.prepEdit) dayPanels.soon();
	});
	let moving = $state<ListFile | null>(null);
	let editing = $state<FilesNeed | null>(null);
	function move(f: ListFile) {
		moving = f;
		servicePanel.show({ title: 'Move this file', subtitle: f.fileName, body: moveBody });
	}
	/** Opens the form for a new need, or for `n`. */
	function editNeed(n: FilesNeed | null) {
		editing = n;
		servicePanel.show({
			title: n ? 'Change what we need' : 'Add what we need',
			subtitle: dayWords(date),
			body: needBody
		});
	}
	const USUAL = 4;
	const removed = (n: FilesNeed) => async () => {
		try {
			await postAction(`?/prepArchive&id=${n.id}`, {});
			toast.show({
				message: `Removed ${n.what}.`,
				undo: () => postAction(`?/prepRestore&id=${n.id}`, {})
			});
		} catch (e) {
			toast.show({ message: e instanceof Error ? e.message : 'That did not work.', tone: 'error' });
		}
	};

	/** The usual two by name, then each special or added service's own. */
	const docServices = $derived(files.docs ? filesByService(files.docs) : []);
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
	const hasFilesBlock = $derived(
		(!!files.docs && files.canAddFile) || anyFiles || files.orderCame || !!files.series
	);
</script>

<div class="files">
	{#if only === 'files' && files.manage?.alerts.length}<OrderWatch
			alerts={files.manage.alerts}
		/>{/if}
	{#if only === 'files' && hasFilesBlock}
		<div>
			{#if files.series}
				<p class="line">
					<strong>{files.series.title}</strong>{files.series.preachers
						? `, preaching: ${files.series.preachers}`
						: ''}
				</p>
			{/if}
			{#if docServices.length}
				{#each docServices as s (s.key)}
					<h3>{s.title}</h3>
					<ul class="rows plain">
						{#each s.files as f (f.id)}
							{@const m = meta.get(f.id)}
							<li
								class:manage={!!m}
								use:contextMenu={() => (m ? { label: f.fileName, groups: menuOf(m) } : null)}
							>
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
								{#if m}
									<span class="acts">
										<Button variant="quiet" size="sm" onclick={() => move(m)}>
											Move<span class="visually-hidden"> {f.fileName}</span>
										</Button>
										<Menu label="More actions for {f.fileName}" icon="more" items={fileMenu(m)} />
									</span>
									<p class="detail">{fileDetail(m)}</p>
								{/if}
							</li>
						{/each}
					</ul>
				{/each}
				{#if files.docs?.latest}
					<p class="foot">Received {receivedLabel(files.docs.latest)}.</p>
				{/if}
			{:else if files.orderCame && !files.docs}
				<p class="line">The order of worship has come in. It is under Order.</p>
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
		</div>
	{/if}

	{#if only === 'files' && archived.length}
		<details class="arch">
			<summary>Archived files ({archived.length})</summary>
			<ul class="rows plain">
				{#each archived as f (f.id)}
					<li class="manage" use:contextMenu={() => ({ label: f.fileName, groups: menuOf(f) })}>
						<span class="file">
							<span class="val">{f.fileName}</span>
							<span class="sub">{kindName(f.kind)}</span>
						</span>
						<span class="acts">
							<Button variant="quiet" size="sm" onclick={() => move(f)}>
								Move<span class="visually-hidden"> {f.fileName}</span>
							</Button>
							<Menu label="More actions for {f.fileName}" icon="more" items={fileMenu(f)} />
						</span>
						<p class="detail">{fileDetail(f)}</p>
					</li>
				{/each}
			</ul>
		</details>
	{/if}

	{#if only === 'prep' && files.prep && !files.prepEdit}
		<section aria-labelledby="f-prep">
			<h3 id="f-prep" class="alone">Sunday prep</h3>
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

	{#if only === 'prep' && files.prepEdit && files.prep}
		<section aria-labelledby="f-prep">
			<div class="phead">
				<h3 id="f-prep" class="alone">Sunday prep</h3>
				<span class="pacts">
					{#if files.prep.length < USUAL}
						<form
							method="post"
							action="?/prepUsual"
							use:busyEnhance={{
								toast: true,
								success: 'Added the usual list.'
							}}
						>
							<input type="hidden" name="sunday" value={date} />
							<Button type="submit" variant="quiet" size="sm">Add the usual four</Button>
						</form>
					{/if}
					<Button variant="secondary" size="sm" icon="plus" onclick={() => editNeed(null)}>
						Add what we need
					</Button>
				</span>
			</div>
			{#if files.prep.length}
				<ul class="rows needs">
					{#each files.prep as n (n.id)}
						<li class="need" class:muted={n.status === 'not-needed'}>
							<span class="val">{n.what}</span>
							<span class="sub">
								{n.from ? `From ${n.from}` : 'From anyone'}{n.service ? `, ${n.service}` : ''}, due
								{dueWords(n.dueAt)}
							</span>
							<span class="seg" role="group" aria-label="Status of {n.what}">
								{#each NEED_STATUSES as st (st.key)}
									<form
										method="post"
										action="?/prepStatus&id={n.id}&to={st.key}"
										use:busyEnhance={{ toast: true }}
									>
										<button
											type="submit"
											class="pick"
											aria-pressed={n.status === st.key}
											aria-label="{st.label}: {n.what}"
										>
											{st.label}
										</button>
									</form>
								{/each}
							</span>
							<span class="acts">
								<Button variant="quiet" size="sm" onclick={() => editNeed(n)}>
									Change<span class="visually-hidden"> {n.what}</span>
								</Button>
								<Button variant="quiet" size="sm" onclick={removed(n)}>
									Remove<span class="visually-hidden"> {n.what}</span>
								</Button>
							</span>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="line quiet">Nothing asked for yet for this date.</p>
			{/if}
		</section>
	{/if}

	{#if only === 'files' && (files.links.usualOrder || files.links.loop)}
		<p class="also">
			{#if files.links.usualOrder}
				<Button variant="quiet" size="sm" href="/admin/content/order">Usual order</Button>
			{/if}
			{#if files.links.loop}
				<Button variant="quiet" size="sm" href="/admin/prep/loop">Announcement slides</Button>
			{/if}
		</p>
	{/if}

	{#if only === 'files' && !hasFilesBlock && !archived.length}
		<p class="none">Nothing here yet for this date.</p>
	{/if}
</div>

{#snippet moveBody()}
	<LatePart late={dayPanels}>
		{#snippet children(m)}
			{#if moving && files.manage}
				{#key moving.id}
					<m.MoveFile
						file={moving}
						targets={files.manage.targets}
						ondone={() => servicePanel.close()}
					/>
				{/key}
			{/if}
		{/snippet}
	</LatePart>
{/snippet}
{#snippet needBody()}
	<LatePart late={dayPanels}>
		{#snippet children(m)}
			{#key editing?.id ?? 'new'}
				<m.PrepNeedForm
					{date}
					need={editing}
					services={files.prepServices}
					ondone={() => servicePanel.close()}
				/>
			{/key}
		{/snippet}
	</LatePart>
{/snippet}

<style>
	.files {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	.none,
	.line,
	.foot {
		margin: 0;
		color: var(--ink2);
	}
	.line {
		padding: var(--s-2) 0;
	}
	.line strong {
		color: var(--ink);
	}
	.quiet,
	.foot {
		font-size: var(--t-sm);
	}
	.foot {
		padding: var(--s-1) 0;
	}
	h3 {
		margin: var(--s-3) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	@media (min-width: 1024px) {
		.alone {
			display: none;
		}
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
		padding: var(--s-1) 0;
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
		padding: var(--s-1) 0;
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
	/* A manager's row: the file, its Move and More, then how it was read under it. */
	.rows.plain > li.manage {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		column-gap: var(--s-2);
	}
	.acts {
		display: inline-flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--s-1);
	}
	.detail {
		grid-column: 1 / -1;
		margin: 0;
		padding-bottom: var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.arch summary {
		min-height: var(--btn-h);
		display: flex;
		align-items: center;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.phead {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
	}
	.pacts {
		display: inline-flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	/* The thing, who it is from, then its status with Change and Remove: wraps in the narrow column. */
	.rows.needs > li.need {
		display: flex;
		flex-wrap: wrap;
		padding-block: var(--s-2);
	}
	.need.muted .val,
	.need.muted .sub {
		opacity: 0.7;
	}
	.need .val,
	.need .sub {
		flex: 1 0 100%;
	}
	.need .acts {
		margin-left: auto;
	}
	.seg {
		display: inline-flex;
		border: 1px solid var(--edge);
		border-radius: var(--r-sm);
		overflow: hidden;
	}
	.seg form {
		margin: 0;
	}
	.pick {
		min-height: var(--btn-h);
		padding-inline: var(--s-3);
		font: inherit;
		font-size: var(--t-sm);
		background: var(--sf);
		color: var(--ink2);
		border: 0;
		border-left: 1px solid var(--edge);
		cursor: pointer;
		white-space: nowrap;
	}
	.seg form:first-child .pick {
		border-left: 0;
	}
	.pick:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.pick[aria-pressed='true'] {
		background: var(--skybg);
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.also {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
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
	.sub {
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: break-word;
	}
	/* The section's own width decides, in the column and on a phone alike. */
	@container (max-width: 30rem) {
		.rows > li,
		.file {
			grid-template-columns: minmax(0, 1fr) auto;
		}
		.name,
		.sub,
		.val {
			grid-column: 1 / -1;
		}
	}
</style>
