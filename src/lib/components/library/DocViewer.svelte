<script lang="ts">
	// The stored file. A PDF (or text) opens in the browser's own viewer inside the page from
	// 700px; on a phone browsers will not draw one in a frame, so it is a button. A picture
	// shows with a zoom switch. Anything else is a download.
	import { Button } from '#lib/components/ui/index.js';
	import { isImage, isPdf, libraryFileHref, sizeWords, type LibraryFile } from '#lib/library.js';

	let {
		id,
		file,
		title,
		page = null,
		docked = false
	}: {
		id: string;
		file: LibraryFile;
		title: string;
		page?: number | null;
		/** The page docks "Open the file" in its action bar: no second button here. */
		docked?: boolean;
	} = $props();

	let zoomed = $state(false);
	const framed = $derived(isPdf(file.type) || file.type === 'text/plain');
	const href = $derived(libraryFileHref(id, page));
	const facts = $derived(
		[
			file.name,
			sizeWords(file.size),
			file.pages ? `${file.pages} ${file.pages === 1 ? 'page' : 'pages'}` : ''
		]
			.filter(Boolean)
			.join(' · ')
	);
</script>

<div class="viewer">
	<div class="bar">
		<span class="facts">{facts}</span>
		<span class="acts">
			{#if isImage(file.type)}
				<Button
					type="button"
					variant="secondary"
					size="sm"
					icon="search"
					aria-pressed={zoomed}
					onclick={() => (zoomed = !zoomed)}
				>
					{zoomed ? 'Fit to screen' : 'Zoom in'}
				</Button>
			{/if}
			{#if framed || isImage(file.type)}
				<Button {href} variant="secondary" size="sm">Full screen</Button>
			{/if}
			<Button href="{libraryFileHref(id)}?download" variant="secondary" size="sm" download={true}>
				Download
			</Button>
		</span>
	</div>

	{#if framed}
		<iframe class="frame" src={href} title="{title}, the file"></iframe>
		{#if !docked}
			<p class="phone">
				<Button {href} full>Open the file</Button>
			</p>
		{/if}
	{:else if isImage(file.type)}
		<!-- A scroll area so a zoomed picture can be panned with the keyboard too. -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div
			class="pic"
			class:zoomed
			tabindex="0"
			role="group"
			aria-label="Picture: scroll to look around"
		>
			<img src={libraryFileHref(id)} alt={title} />
		</div>
	{:else}
		<p class="other">This kind of file cannot be shown here. Download it to open it.</p>
	{/if}
</div>

<style>
	.viewer {
		display: flex;
		flex-direction: column;
		min-width: 0;
		height: 100%;
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		padding: var(--s-3) var(--card-pad);
		border-bottom: 1px solid var(--ln);
	}
	.facts {
		min-width: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
		overflow-wrap: anywhere;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.frame {
		flex: 1;
		width: 100%;
		min-height: max(30rem, 72vh);
		border: 0;
		background: var(--sf2);
	}
	.phone {
		display: none;
		margin: 0;
		padding: var(--card-pad);
	}
	@media (max-width: 719.98px) {
		.frame {
			display: none;
		}
		.phone {
			display: block;
		}
	}
	.pic {
		overflow: auto;
		max-height: 78vh;
		background: var(--sf2);
	}
	.pic img {
		display: block;
		width: 100%;
		max-height: 78vh;
		object-fit: contain;
	}
	.pic.zoomed img {
		width: 220%;
		max-width: none;
		max-height: none;
	}
	.pic:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.other {
		margin: 0;
		padding: var(--card-pad);
	}
</style>
