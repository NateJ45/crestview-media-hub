<script lang="ts">
	// The brand kit (DESIGN.md "Brand kit and galleries"): a reference page for anyone making a
	// graphic. Sections are headed cards with an icon each; from a wide panel an "On this page"
	// list sits beside them, narrower it is one row of chips. Logos are tiles with a Download,
	// colours a grid of swatches whose code is the copy button, fonts are specimens with a link
	// (never a font file), templates a file list. Read only; leaders edit at /admin/content/brand.
	// A colour is always beside its name and code (never colour alone); a do and a don't each
	// carry their word and their own mark.
	import Icon from '#lib/components/Icon.svelte';
	import {
		Button,
		Card,
		Chip,
		ChipRow,
		EmptyState,
		PageAside,
		PageHeader
	} from '#lib/components/ui/index.js';
	import { LOGO_VARIANTS, brandFileHref, fileIdOf, inkOn, type BrandItem } from '#lib/brand.js';
	import { toast } from '#lib/toast.svelte.js';
	import { contextMenu } from '#lib/components/ui/context-menu.svelte.js';

	type Props = { data: import('../../../routes/(team)/my/brand/$types.js').PageData };
	let { data }: Props = $props();

	const variantWord = (v: unknown) => LOGO_VARIANTS.find((x) => x[0] === v)?.[1] ?? 'Logo';
	const isPicture = (mime: string | undefined) => !!mime && mime.startsWith('image/');
	const file = (it: BrandItem) => data.files[fileIdOf(it)];
	const size = (n: number) =>
		n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`;
	/** "logo.svg" reads as "SVG": the kind of file in three or four letters. */
	const kind = (name: string) =>
		(name.includes('.') ? name.split('.').pop()! : 'file').toUpperCase();

	// A leader's way in is one "Edit" link on each card's header, to that list's editor, and the
	// same in each row's menu (DESIGN.md "Brand kit and galleries"). Nobody else sees either.
	const editHref = (key: string) => `/admin/content/brand/${key}`;
	const editLink = (key: string) =>
		data.mayEdit ? { href: editHref(key), label: 'Edit' } : undefined;
	const editItem = (key: string) => ({
		label: 'Edit in the kit',
		icon: 'edit' as const,
		href: editHref(key)
	});

	let copied = $state('');
	let copiedTimer: ReturnType<typeof setTimeout> | undefined;
	async function copy(hex: string) {
		try {
			await navigator.clipboard.writeText(hex);
			copied = hex;
			clearTimeout(copiedTimer);
			copiedTimer = setTimeout(() => (copied = ''), 1600);
			toast.show({ message: `Copied ${hex}`, tone: 'ok' });
		} catch {
			toast.show({ message: `Could not copy. The code is ${hex}.`, tone: 'info' });
		}
	}

	// A logo or template whose file is gone or archived is left out rather than drawn broken.
	const logos = $derived(data.kit.logos.filter((l) => file(l)));
	const templates = $derived(data.kit.templates.filter((t) => file(t) || t.link));
	const dos = $derived(data.kit.examples.filter((e) => e.kind === 'do'));
	const donts = $derived(data.kit.examples.filter((e) => e.kind === 'dont'));

	/** Columns for `n` tiles with at most `max` across, spread so the rows are as even as they
	 *  can be (six colours: three and three, never five and one left alone). */
	const even = (n: number, max: number) => Math.max(1, Math.ceil(n / Math.ceil(n / max)));
	const sections = $derived([
		{ id: 'logos', label: 'Logos', n: logos.length },
		{ id: 'colours', label: 'Colours', n: data.kit.colours.length },
		{ id: 'fonts', label: 'Fonts', n: data.kit.fonts.length },
		{ id: 'templates', label: 'Templates', n: templates.length },
		{ id: 'examples', label: 'Do and don’t', n: data.kit.examples.length },
		{ id: 'voice', label: 'Voice', n: data.kit.voice.length }
	]);

	// Which section the reader is in: the last one whose top has passed the upper third.
	let here = $state('logos');
	function spy(node: HTMLElement) {
		const seen = new Map<string, boolean>();
		const io = new IntersectionObserver(
			(entries) => {
				for (const e of entries) seen.set(e.target.id, e.isIntersecting);
				const first = sections.find((s) => seen.get(s.id));
				if (first) here = first.id;
			},
			{ rootMargin: '-15% 0px -55% 0px' }
		);
		for (const el of node.querySelectorAll<HTMLElement>('[data-section]')) io.observe(el);
		return { destroy: () => io.disconnect() };
	}
</script>

<svelte:head><title>Brand kit</title></svelte:head>

<div class="page-wrap">
	<PageHeader title="Brand kit" lede="Logos, colours, fonts and templates for anything you make." />

	<PageAside compact label="On this page">
		<div class="pa-folded-only index-chips">
			<ChipRow label="On this page" kind="views">
				{#each sections as s (s.id)}
					<Chip label={s.label} href={`#${s.id}`} selected={here === s.id} />
				{/each}
			</ChipRow>
		</div>

		<div class="kit" use:spy>
			<div id="logos" data-section class="sec">
				<Card
					title="Logos"
					sem="brand-logos"
					level={2}
					figure={logos.length || undefined}
					link={editLink('logos')}
				>
					{#if logos.length}
						<ul class="tiles logos">
							{#each logos as l (l.id)}
								{@const f = file(l)}
								<li
									class="logo"
									use:contextMenu={() => ({
										label: String(l.name),
										groups: [
											[
												{
													label: 'Download',
													icon: 'download',
													href: brandFileHref(fileIdOf(l), true)
												}
											],
											[data.mayEdit && editItem('logos')]
										]
									})}
								>
									<div class="stage" data-on={l.variant}>
										{#if isPicture(f.mime)}
											<img src={brandFileHref(fileIdOf(l))} alt="" loading="lazy" />
										{:else}
											<span class="nofig">{f.name}</span>
										{/if}
									</div>
									<div class="cap">
										<div class="words">
											<strong>{l.name}</strong>
											<span class="muted">
												{variantWord(l.variant)} · {kind(f.name)} · {size(f.bytes)}
											</span>
											{#if l.note}<span class="muted">{l.note}</span>{/if}
										</div>
										<Button
											variant="secondary"
											size="sm"
											icon="download"
											href={brandFileHref(fileIdOf(l), true)}
											download={f.name}
											aria-label={`Download ${l.name}`}
										>
											Download
										</Button>
									</div>
								</li>
							{/each}
						</ul>
					{:else}
						<EmptyState title="No logos yet" icon="image" hue="purple" kind="nobody">
							{data.mayEdit
								? 'Add the logo files under More, Edit the kit.'
								: 'A leader adds the church logo files here. Ask one if you need a logo now.'}
						</EmptyState>
					{/if}
				</Card>
			</div>

			<div id="colours" data-section class="sec colours">
				<Card
					title="Colours"
					sem="brand-colours"
					level={2}
					figure={data.kit.colours.length || undefined}
					link={editLink('colours')}
				>
					{#if data.kit.colours.length}
						<ul
							class="tiles swatches"
							style:--c-wide={even(data.kit.colours.length, 6)}
							style:--c-mid={even(data.kit.colours.length, 4)}
						>
							{#each data.kit.colours as c (c.id)}
								{@const hex = String(c.hex)}
								<li
									class="swatch"
									use:contextMenu={() => ({
										label: String(c.name),
										groups: [
											[{ label: `Copy ${hex}`, icon: 'copy', onselect: () => copy(hex) }],
											[data.mayEdit && editItem('colours')]
										]
									})}
								>
									<div
										class="chip"
										style:background={hex}
										style:color={inkOn(hex)}
										aria-hidden="true"
									>
										Aa
									</div>
									<div class="words">
										<strong>{c.name}</strong>
										{#if c.use}<span class="muted">{c.use}</span>{/if}
									</div>
									<button
										type="button"
										class="hex"
										aria-label={`Copy ${hex}`}
										onclick={() => copy(hex)}
									>
										<code>{hex}</code>
										<Icon name={copied === hex ? 'check' : 'copy'} size={16} />
									</button>
								</li>
							{/each}
						</ul>
						<p class="hint">Press a code to copy it.</p>
					{:else}
						<EmptyState title="No colours yet" icon="palette" hue="purple" kind="nobody">
							A leader adds the church colours here.
						</EmptyState>
					{/if}
				</Card>
			</div>

			<div id="fonts" data-section class="sec">
				<Card title="Fonts" sem="brand-fonts" level={2} link={editLink('fonts')}>
					{#if data.kit.fonts.length}
						<ul class="tiles specimens">
							{#each data.kit.fonts as f (f.id)}
								<li
									class="specimen"
									use:contextMenu={() => ({
										label: String(f.name),
										groups: [
											[
												{
													label: 'Get the font',
													icon: 'external',
													href: String(f.url),
													newTab: true
												}
											],
											[data.mayEdit && editItem('fonts')]
										]
									})}
								>
									{#if f.role}<span class="role">{f.role}</span>{/if}
									<p class="face" style:font-family={`"${String(f.name)}", var(--sans)`}>
										{f.name}
									</p>
									<p
										class="sample"
										style:font-family={`"${String(f.name)}", var(--sans)`}
										aria-hidden="true"
									>
										Aa Bb Cc 0123456789
									</p>
									{#if f.note}<p class="muted">{f.note}</p>{/if}
									<Button variant="secondary" size="sm" icon="external" href={String(f.url)}>
										Get the font
									</Button>
								</li>
							{/each}
						</ul>
						<p class="hint">A font shows in its own letters once it is installed on this device.</p>
					{:else}
						<EmptyState title="No fonts yet" icon="type" hue="purple" kind="nobody">
							A leader adds links to the church fonts here.
						</EmptyState>
					{/if}
				</Card>
			</div>

			<div id="templates" data-section class="sec">
				<Card
					title="Templates"
					sem="brand-templates"
					level={2}
					pad="flush"
					link={editLink('templates')}
				>
					{#if templates.length}
						<ul class="files">
							{#each templates as t (t.id)}
								{@const f = file(t)}
								<li
									use:contextMenu={() => ({
										label: String(t.name),
										groups: [
											[
												f
													? {
															label: 'Download',
															icon: 'download',
															href: brandFileHref(fileIdOf(t), true)
														}
													: { label: 'Open', icon: 'external', href: String(t.link), newTab: true }
											],
											[data.mayEdit && editItem('templates')]
										]
									})}
								>
									<span class="ext" aria-hidden="true">{f ? kind(f.name) : 'LINK'}</span>
									<div class="words">
										<strong>{t.name}</strong>
										{#if t.note}<span class="muted">{t.note}</span>{/if}
									</div>
									{#if f}
										<span class="muted bytes">{size(f.bytes)}</span>
										<Button
											variant="secondary"
											size="sm"
											icon="download"
											href={brandFileHref(fileIdOf(t), true)}
											download={f.name}
											aria-label={`Download ${t.name}`}
										>
											Download
										</Button>
									{:else}
										<span class="bytes"></span>
										<Button
											variant="secondary"
											size="sm"
											icon="external"
											href={String(t.link)}
											aria-label={`Open ${t.name}`}
										>
											Open
										</Button>
									{/if}
								</li>
							{/each}
						</ul>
					{:else}
						<div class="pad">
							<EmptyState title="No templates yet" icon="doc" hue="purple" kind="nobody">
								A leader adds starting files here: slides, social posts, a letterhead.
							</EmptyState>
						</div>
					{/if}
				</Card>
			</div>

			<div id="examples" data-section class="sec">
				<Card title="Do and don’t" sem="brand-examples" level={2} link={editLink('examples')}>
					<div class="egs">
						{#each [{ word: 'Do', icon: 'check' as const, items: dos }, { word: 'Don’t', icon: 'close' as const, items: donts }] as col (col.word)}
							<section class="eg" aria-label={col.word}>
								<h3><Icon name={col.icon} size={16} stroke={2.6} /> {col.word}</h3>
								<ul>
									{#each col.items as e (e.id)}
										{@const f = file(e)}
										<li>
											{#if f && isPicture(f.mime)}
												<img
													class="eg-pic"
													src={brandFileHref(fileIdOf(e))}
													alt=""
													loading="lazy"
												/>
											{/if}
											<strong>{e.title}</strong>
											{#if e.text}<p class="muted">{e.text}</p>{/if}
										</li>
									{:else}
										<li class="muted">Nothing here yet.</li>
									{/each}
								</ul>
							</section>
						{/each}
					</div>
				</Card>
			</div>

			<div id="voice" data-section class="sec">
				<Card title="Voice" sem="brand-voice" level={2} link={editLink('voice')}>
					{#if data.kit.voice.length}
						<ul class="voice">
							{#each data.kit.voice as v (v.id)}
								<li>
									<strong>{v.title}</strong>
									{#if v.text}<p class="muted">{v.text}</p>{/if}
								</li>
							{/each}
						</ul>
					{:else}
						<EmptyState title="No voice notes yet" icon="chat" hue="purple" kind="nobody">
							A leader adds a few lines on how the church sounds in writing.
						</EmptyState>
					{/if}
				</Card>
			</div>
		</div>

		{#snippet aside()}
			<nav class="index pa-beside-only" aria-label="On this page">
				<p class="index-h">On this page</p>
				<ul>
					{#each sections as s (s.id)}
						<li>
							<a href={`#${s.id}`} aria-current={here === s.id ? 'location' : undefined}>
								<span>{s.label}</span>
								{#if s.n}<span class="n">{s.n}</span>{/if}
							</a>
						</li>
					{/each}
				</ul>
			</nav>
		{/snippet}
	</PageAside>
</div>

<style>
	/* Hex values and the like: the hub's mono token, never the browser's own monospace. */
	code {
		font-family: var(--mono);
	}
	.kit {
		display: grid;
		gap: var(--gutter);
		min-width: 0;
	}
	/* A jump from the index lands the section under the rail, not behind it. */
	.sec {
		scroll-margin-top: calc(var(--rail-top, 0px) + var(--gutter));
		min-width: 0;
	}
	.index-chips {
		min-width: 0;
	}
	.muted {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
	.hint {
		margin: var(--s-3) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.words {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	.tiles {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
	}

	/* ---------- logos: a tile is a stage and one caption row ---------- */
	.logos {
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
	}
	.logo {
		display: grid;
		grid-template-rows: auto 1fr;
		border-radius: var(--r-lg);
		box-shadow: var(--ring);
		overflow: hidden;
		background: var(--sf);
	}
	.stage {
		display: grid;
		place-items: center;
		aspect-ratio: 16 / 9;
		padding: var(--s-5);
		background: var(--sf2);
	}
	/* A logo made for dark backgrounds is shown on a dark panel, in both themes. */
	.stage[data-on='dark'] {
		background: var(--black);
	}
	.stage img {
		max-width: 100%;
		max-height: 100%;
		min-height: 0;
		object-fit: contain;
	}
	.nofig {
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
	.cap {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-3);
		padding: var(--s-3);
		border-top: var(--ring-w-1) solid var(--ln);
	}

	/* ---------- colours: two across on a phone, as many as fit from there ---------- */
	/* Rows are spread evenly from the count (`even`): two across on a phone, up to four in a
	   middling card, up to six in a wide one. */
	.colours {
		container-type: inline-size;
	}
	.swatches {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	@container (min-width: 30rem) {
		.swatches {
			grid-template-columns: repeat(var(--c-mid, 4), minmax(0, 1fr));
		}
	}
	@container (min-width: 60rem) {
		.swatches {
			grid-template-columns: repeat(var(--c-wide, 6), minmax(0, 1fr));
		}
	}
	.swatch {
		display: grid;
		grid-template-rows: auto 1fr auto;
		gap: var(--s-2);
		padding: var(--s-2);
		border-radius: var(--r-lg);
		box-shadow: var(--ring);
		background: var(--sf);
		min-width: 0;
	}
	.chip {
		display: flex;
		align-items: flex-end;
		min-height: 4.5rem;
		padding: var(--s-2) var(--s-2h);
		border-radius: var(--r-sm);
		box-shadow: var(--ring);
		font-weight: var(--w-semi);
		font-size: var(--t-md);
	}
	.swatch .words {
		padding: 0 var(--s-1);
		align-content: start;
	}
	.hex {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: 0 var(--s-2h);
		border: 0;
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		cursor: pointer;
		transition: background var(--dur-1) var(--ease-out);
	}
	.hex:hover {
		background: var(--hi);
	}
	.hex:focus-visible {
		outline: var(--ring-w-2) solid var(--ring);
		outline-offset: var(--ring-w-2);
	}

	/* ---------- fonts: a specimen each ---------- */
	.specimens {
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
	}
	.specimen {
		display: grid;
		gap: var(--s-1);
		justify-items: start;
		align-content: start;
		padding: var(--s-4);
		border-radius: var(--r-lg);
		box-shadow: var(--ring);
		min-width: 0;
	}
	.role {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.face {
		margin: 0;
		font-size: var(--t-2xl);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		overflow-wrap: anywhere;
	}
	.sample {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-md);
		overflow-wrap: anywhere;
	}
	.specimen :global(.btn) {
		margin-top: var(--s-2);
	}

	/* ---------- templates: a file list ---------- */
	.files {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.files > li {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-phone);
		padding: var(--s-2) var(--card-pad, var(--s-4));
	}
	.files > li + li {
		border-top: var(--ring-w-1) solid var(--ln);
	}
	.ext {
		display: grid;
		place-items: center;
		min-width: var(--s-10);
		height: var(--s-8);
		padding: 0 var(--s-1);
		border-radius: var(--r-xs);
		background: var(--sf2);
		color: var(--ink2);
		font-family: var(--mono);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.bytes {
		display: none;
		font-variant-numeric: tabular-nums;
	}
	.pad {
		padding: var(--s-4);
	}
	@media (min-width: 480px) {
		.bytes {
			display: block;
		}
		.files > li {
			grid-template-columns: auto minmax(0, 1fr) auto auto;
		}
	}

	/* ---------- do and don't ---------- */
	.egs {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		gap: var(--s-4) var(--s-6);
	}
	.eg h3 {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0 0 var(--s-2);
		padding-bottom: var(--s-2);
		border-bottom: var(--ring-w-2) solid var(--ink);
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	.eg ul,
	.voice {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
	}
	.eg li,
	.voice li {
		display: grid;
		/* A taller neighbour in the row must not push this one's words down. */
		align-content: start;
		gap: var(--s-h);
		max-width: 60ch;
	}
	.eg-pic {
		width: 100%;
		max-height: 10rem;
		object-fit: cover;
		border-radius: var(--r-sm);
	}
	.voice {
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		gap: var(--s-4) var(--s-6);
	}

	/* ---------- the index beside the page ---------- */
	.index-h {
		margin: 0 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.index ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.index a {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: 0 var(--s-3);
		border-left: var(--ring-w-2) solid var(--ln);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-decoration: none;
	}
	.index a:hover {
		color: var(--ink);
	}
	.index a[aria-current] {
		border-left-color: var(--acc);
		color: var(--ink);
	}
	.index .n {
		font-variant-numeric: tabular-nums;
		font-weight: var(--w-regular);
	}
	@media (prefers-reduced-motion: reduce) {
		.hex {
			transition: none;
		}
	}
</style>
