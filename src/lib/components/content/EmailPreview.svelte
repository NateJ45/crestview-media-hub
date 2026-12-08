<script lang="ts">
	import { Segmented } from '#lib/components/ui/index.js';
	// One email as a mail app would draw it: the subject and preview text, the HTML in a
	// sandboxed frame (no scripts), then the plain-text version. Nothing here sends anything.
	// On a phone the frame is as tall as the email (measured on load; `allow-same-origin` only
	// lets this page read the height, scripts stay off), never a blank 720px box.
	let {
		subject,
		preheader,
		html,
		text,
		frameTitle,
		dim = false
	}: {
		subject: string;
		preheader?: string;
		html: string;
		text?: string;
		frameTitle: string;
		/** Faded while a new draw is on its way. */
		dim?: boolean;
	} = $props();

	// The email's own dark rules, forced on or off, so both can be seen whatever this device uses.
	let mode = $state('light');
	const shown = $derived(
		html.replaceAll(
			'@media (prefers-color-scheme:dark)',
			mode === 'dark' ? '@media all' : '@media not all'
		)
	);
	const group = $props.id();

	let fitted = $state<number | null>(null);
	function fit(e: Event) {
		const frame = e.currentTarget as HTMLIFrameElement;
		if (!window.matchMedia('(max-width: 639px)').matches) {
			fitted = null;
			return;
		}
		const h = frame.contentDocument?.documentElement.scrollHeight;
		fitted = h ? h : null;
	}
</script>

<dl class="meta">
	<dt>Subject</dt>
	<dd>{subject}</dd>
	{#if preheader}
		<dt>Preview text</dt>
		<dd>{preheader}</dd>
	{/if}
</dl>
<div class="mode">
	<Segmented
		name="{group}-mode"
		legend="Light or dark"
		bind:value={mode}
		options={[
			{ value: 'light', label: 'Light' },
			{ value: 'dark', label: 'Dark' }
		]}
	/>
</div>
<iframe
	class="frame"
	class:dim
	class:fitted={fitted !== null}
	style:height={fitted !== null ? `${fitted}px` : undefined}
	title={frameTitle}
	sandbox="allow-same-origin"
	srcdoc={shown}
	onload={fit}
></iframe>
{#if text}
	<h3>Plain text version</h3>
	<pre class="plain">{text}</pre>
{/if}

<style>
	.meta {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: var(--s-1) var(--s-4);
		margin: 0 0 var(--s-4);
	}
	.meta dt {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.meta dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.mode {
		display: flex;
		justify-content: center;
		margin-bottom: var(--s-3);
	}
	.frame {
		display: block;
		width: 100%;
		max-width: 640px;
		height: 720px;
		margin: 0 auto;
		border: 1px solid var(--ln2);
		border-radius: var(--r-sm);
		background: var(--white);
		transition: opacity var(--dur-2) var(--ease-out);
	}
	.fitted {
		max-height: none;
	}
	.dim {
		opacity: 0.5;
	}
	@media (prefers-reduced-motion: reduce) {
		.frame {
			transition: none;
		}
	}
	h3 {
		margin: var(--s-6) 0 var(--s-2);
		font-size: var(--t-md);
	}
	.plain {
		margin: 0;
		padding: var(--s-4);
		background: var(--sf2);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		font: inherit;
		font-size: var(--t-sm);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
</style>
