<script lang="ts">
	// The page editor's preview: the saved copy inside the public layout, as tall as the room it
	// is given. One slim toolbar (Phone or Desktop, reload, open in a tab), and when there are
	// unsaved words ONE line that says the preview is behind and offers "Save and preview".
	import { Button, IconButton, Segmented } from '#lib/components/ui/index.js';
	import PreviewFrame from '../PreviewFrame.svelte';

	let {
		src,
		title,
		device = $bindable('desktop'),
		dirty = false,
		busy = false,
		never = false,
		onsave,
		onreload
	}: {
		/** The preview address (a `#section-id` on the end scrolls the frame to that section). */
		src: string;
		title: string;
		device?: string;
		/** Words on screen that the saved copy does not hold yet. */
		dirty?: boolean;
		busy?: boolean;
		/** Nothing has been saved yet: the frame shows the page as it is built in. */
		never?: boolean;
		onsave: () => void;
		onreload: () => void;
	} = $props();

	// Button types its extras as a button's; these two belong to its link form.
	const newTab = { target: '_blank', rel: 'noopener' };
</script>

<section class="ps" aria-label="Preview">
	<header>
		<Segmented
			options={[
				{ value: 'phone', label: 'Phone' },
				{ value: 'desktop', label: 'Desktop' }
			]}
			bind:value={device}
			name="pe-device"
			legend="Preview size"
		/>
		<p class="say" aria-live="polite">
			{#if dirty}
				Your changes are not in this preview yet.
			{:else if never}
				The page as visitors see it today.
			{:else}
				The saved copy, as visitors would see it once published.
			{/if}
		</p>
		<div class="acts">
			{#if dirty}
				<Button type="button" variant="secondary" size="sm" disabled={busy} onclick={onsave}>
					Save and preview
				</Button>
			{/if}
			<IconButton icon="sync" label="Reload the preview" onclick={onreload} />
			<Button variant="quiet" size="sm" href={src.split('#')[0]} {...newTab} iconEnd="external">
				Open
			</Button>
		</div>
	</header>
	<div class="room">
		<PreviewFrame {src} {title} device={device === 'phone' ? 'phone' : 'desktop'} fill />
	</div>
</section>

<style>
	.ps {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
		min-height: 0;
		height: 100%;
		border-radius: var(--r-lg);
		background: var(--card);
		box-shadow: var(--ring);
		overflow: hidden;
	}
	header {
		display: flex;
		flex: none;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		padding: var(--s-2) var(--s-3);
		border-bottom: 1px solid var(--ln);
	}
	.say {
		flex: 1 1 12rem;
		min-width: 0;
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	.acts {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		margin-left: auto;
	}
	.room {
		display: flex;
		flex: 1;
		min-height: 0;
		padding: var(--s-3);
		background: var(--sf2);
	}
</style>
