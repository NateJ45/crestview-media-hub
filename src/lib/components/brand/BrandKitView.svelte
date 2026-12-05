<script lang="ts">
	// The brand kit: one page of sections for anyone making a graphic. Logos (light, dark, mark),
	// colours with a copy button, fonts as links, templates, do and don't, a short voice note.
	// Read only; leaders edit it at /admin/content/brand. A colour is always beside its name and
	// hex (never colour alone); a do and a don't each carry their word.
	import { AutoGrid, Button, Card, EmptyState, PageHeader } from '#lib/components/ui/index.js';
	import { LOGO_VARIANTS, brandFileHref, fileIdOf, inkOn, type BrandItem } from '#lib/brand.js';
	import { toast } from '#lib/toast.svelte.js';

	type Props = { data: import('../../../routes/(team)/my/brand/$types.js').PageData };
	let { data }: Props = $props();

	const variantWord = (v: unknown) => LOGO_VARIANTS.find((x) => x[0] === v)?.[1] ?? 'Logo';
	const isPicture = (mime: string | undefined) => !!mime && mime.startsWith('image/');
	const file = (it: BrandItem) => data.files[fileIdOf(it)];
	const size = (n: number) =>
		n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`;

	async function copy(hex: string) {
		try {
			await navigator.clipboard.writeText(hex);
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
</script>

<svelte:head><title>Brand kit</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Brand kit"
		lede="Logos, colours, fonts and templates for anything you make."
		menu={data.mayEdit
			? [{ label: 'Edit the kit', href: '/admin/content/brand/logos' }]
			: undefined}
	/>

	<div class="kit">
		<Card title="Logos" sem="brand" level={2}>
			{#if logos.length}
				<AutoGrid min="14rem">
					{#each logos as l (l.id)}
						{@const f = file(l)}
						<figure class="logo" data-on={l.variant}>
							<div class="stage" data-on={l.variant}>
								{#if isPicture(f.mime)}
									<img src={brandFileHref(fileIdOf(l))} alt={String(l.name)} loading="lazy" />
								{:else}
									<span class="nofig">{f.name}</span>
								{/if}
							</div>
							<figcaption>
								<strong>{l.name}</strong>
								<span>{variantWord(l.variant)}</span>
								{#if l.note}<span>{l.note}</span>{/if}
								<Button
									variant="secondary"
									size="sm"
									href={brandFileHref(fileIdOf(l), true)}
									download={f.name}
								>
									Download · {size(f.bytes)}
								</Button>
							</figcaption>
						</figure>
					{/each}
				</AutoGrid>
			{:else}
				<EmptyState title="No logos yet">A leader adds the church logo files here.</EmptyState>
			{/if}
		</Card>

		<Card title="Colours" sem="brand" level={2} figure={data.kit.colours.length}>
			<AutoGrid min="12rem">
				{#each data.kit.colours as c (c.id)}
					<div class="swatch">
						<div class="chip" style:background={String(c.hex)} style:color={inkOn(String(c.hex))}>
							<span>{c.name}</span>
						</div>
						<div class="meta">
							<code>{c.hex}</code>
							{#if c.use}<span>{c.use}</span>{/if}
							<Button variant="secondary" size="sm" onclick={() => copy(String(c.hex))}>
								Copy {c.hex}
							</Button>
						</div>
					</div>
				{/each}
			</AutoGrid>
		</Card>

		<Card title="Fonts" sem="brand" level={2}>
			<ul class="plain">
				{#each data.kit.fonts as f (f.id)}
					<li>
						<div>
							<strong>{f.name}</strong>
							{#if f.role}<span class="muted"> · {f.role}</span>{/if}
							{#if f.note}<p class="muted">{f.note}</p>{/if}
						</div>
						<Button variant="secondary" size="sm" href={String(f.url)}>Get the font</Button>
					</li>
				{/each}
			</ul>
		</Card>

		<Card title="Templates" sem="brand" level={2}>
			{#if templates.length}
				<ul class="plain">
					{#each templates as t (t.id)}
						{@const f = file(t)}
						<li>
							<div>
								<strong>{t.name}</strong>
								{#if t.note}<p class="muted">{t.note}</p>{/if}
							</div>
							{#if f}
								<Button
									variant="secondary"
									size="sm"
									href={brandFileHref(fileIdOf(t), true)}
									download={f.name}
								>
									Download · {size(f.bytes)}
								</Button>
							{:else}
								<Button variant="secondary" size="sm" href={String(t.link)}>
									Open the template
								</Button>
							{/if}
						</li>
					{/each}
				</ul>
			{:else}
				<EmptyState title="No templates yet">A leader adds starting files here.</EmptyState>
			{/if}
		</Card>

		<Card title="Do and don’t" sem="brand" level={2}>
			<AutoGrid min="16rem">
				{#each [{ word: 'Do', items: dos }, { word: 'Don’t', items: donts }] as col (col.word)}
					<section class="eg" aria-label={col.word}>
						<h3>{col.word}</h3>
						<ul class="plain">
							{#each col.items as e (e.id)}
								{@const f = file(e)}
								<li class="stack">
									{#if f && isPicture(f.mime)}
										<img class="eg-pic" src={brandFileHref(fileIdOf(e))} alt="" loading="lazy" />
									{/if}
									<strong>{e.title}</strong>
									{#if e.text}<p class="muted">{e.text}</p>{/if}
								</li>
							{/each}
						</ul>
					</section>
				{/each}
			</AutoGrid>
		</Card>

		<Card title="Voice" sem="brand" level={2}>
			<ul class="plain">
				{#each data.kit.voice as v (v.id)}
					<li class="stack">
						<strong>{v.title}</strong>
						{#if v.text}<p class="muted">{v.text}</p>{/if}
					</li>
				{/each}
			</ul>
		</Card>
	</div>
</div>

<style>
	/* Hex values and the like: the hub's mono token, never the browser's own monospace. */
	code {
		font-family: var(--mono);
	}
	.kit {
		display: grid;
		gap: var(--gutter);
	}
	.plain {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
	}
	.plain > li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-4);
		min-height: 44px;
	}
	.plain > li.stack {
		display: grid;
		gap: var(--s-1);
		justify-content: stretch;
	}
	.muted {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.logo {
		margin: 0;
		display: grid;
		gap: var(--s-3);
	}
	.stage {
		display: grid;
		place-items: center;
		min-height: 9rem;
		padding: var(--s-4);
		border-radius: var(--r-lg);
		box-shadow: var(--ring);
		background: var(--sf);
	}
	/* A logo made for dark backgrounds is shown on a dark panel, in both themes. */
	.stage[data-on='dark'] {
		background: var(--black);
	}
	.stage img {
		max-width: 100%;
		max-height: 8rem;
		object-fit: contain;
	}
	.nofig {
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
	figcaption {
		display: grid;
		gap: var(--s-1);
		justify-items: start;
		font-size: var(--t-sm);
	}
	figcaption span {
		color: var(--ink2);
	}
	.swatch {
		display: grid;
		grid-template-rows: auto 1fr;
		gap: var(--s-2);
	}
	.chip {
		display: flex;
		align-items: flex-end;
		min-height: 5.5rem;
		padding: var(--s-3);
		border-radius: var(--r-lg);
		box-shadow: var(--ring);
		font-weight: var(--w-semi);
	}
	.meta {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-1);
		font-size: var(--t-sm);
	}
	.meta > :last-child {
		margin-top: auto;
	}
	.meta span {
		color: var(--ink2);
	}
	.eg h3 {
		margin: 0 0 var(--s-2);
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	.eg-pic {
		width: 100%;
		max-height: 10rem;
		object-fit: cover;
		border-radius: var(--r-sm);
	}
</style>
