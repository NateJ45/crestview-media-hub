<script lang="ts">
	// The Files section of the service page: the orders of worship and other files, readings, series
	// and playlist, then the prep list. A heading with nothing under it is not drawn, and what a
	// viewer may not see is not in the data. "Add a file" is the section's own button (`AddFile`).
	import { serviceName } from '#lib/catalog.js';
	import { NEED_STATUSES } from '#lib/prep.js';
	import { filesEmpty, type FilesPart } from '#lib/service-files.js';
	import { kindName, receivedLabel, WORSHIP_SERVICES } from '#lib/worship.js';

	let { files }: { files: FilesPart } = $props();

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
	const hasFilesBlock = $derived(
		(!!files.docs && files.canAddFile) || anyFiles || files.orderCame || !!files.series
	);
</script>

<div class="files">
	{#if hasFilesBlock}
		<div>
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

	{#if files.prep?.length}
		<section aria-labelledby="f-prep">
			<h3 id="f-prep">Sunday prep</h3>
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
</div>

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
