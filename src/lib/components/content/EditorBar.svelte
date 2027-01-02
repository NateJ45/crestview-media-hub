<script lang="ts">
	// The one action bar for every content editor (DESIGN.md "Editor action bar"). It sits
	// directly under the page header and stays in view. Left: the worded state badge and when it
	// was last saved. Right: More (secondary actions only), Preview, Save draft, Publish. The
	// three main buttons never move or change between states; one that cannot act is dimmed with
	// aria-disabled (still focusable, click does nothing) and ONE visible line beside the buttons says
	// why, which the button also reads aloud. Archived: the Publish slot becomes the way back.
	// State words and what each button can do come from `docState` and `barActions`.
	// `publishMenu` (only the public page editor passes it) adds "Publish on a day" as the first
	// item of More, which hands off to the screen's own Publish later panel. While a plan exists
	// (`planned`) the Publish button says "Publish now instead of <day>" and the badge says
	// "Scheduled". One Publish button, never a split one with a bare chevron.
	import { Badge, Button, Menu } from '#lib/components/ui/index.js';
	import type { BarActions, DocState } from '#lib/editor/doc-state.js';

	type Item = { label: string; href?: string; onselect?: () => void; danger?: boolean };

	let {
		state,
		actions,
		saved = '',
		onSaveDraft,
		onPublish,
		preview,
		publishLabel = 'Publish',
		saveLabel = 'Save draft',
		archived,
		menu = [],
		busy = false,
		publishMenu,
		floating = false,
		single = false
	}: {
		/** From `docState()`: the badge word and tone. */
		state: DocState;
		/** From `barActions()`: what each button can do now, and why not. */
		actions: BarActions;
		/** "Saved 5 minutes ago by Sam". */
		saved?: string;
		onSaveDraft?: () => void;
		onPublish?: () => void;
		/** Where Preview goes: a link, or a handler (opens a sheet or a pane). `switched`: the screen has
		 *  its own Edit / Preview switch below 1024px (PageWorkbench), so the bar draws no second one. */
		preview?: { href?: string; onclick?: () => void; switched?: boolean };
		publishLabel?: string;
		saveLabel?: string;
		/** When archived the Publish slot becomes this ("Bring my words back"). */
		archived?: { label: string; onclick: () => void };
		/** Secondary only: History, Use the built-in, Archive. */
		menu?: Item[];
		/** A save or publish is running: both buttons show a spinner and wait. */
		busy?: boolean;
		/** Splits Publish: "On a day..." runs `onSchedule`; `planned` is the short day of a plan. */
		publishMenu?: { onSchedule: () => void; planned?: string };
		/** Under a plain page header (not the focused editor strip): its own rounded surface. */
		floating?: boolean;
		/** A screen with no draft and no preview (settings that go live when saved): only the one
		 *  button is drawn. A button that can never be pressed is not dimmed, it is left out. */
		single?: boolean;
	} = $props();

	const uid = $props.id();
	const reasonId = `${uid}-why`;

	const showArchived = $derived(state.key === 'archived' && !!archived);

	// A plan only changes the words while the state is not archived or holding unsaved words.
	const planned = $derived(
		publishMenu?.planned && state.key !== 'archived' && state.key !== 'unsaved'
			? publishMenu.planned
			: ''
	);
	const badge = $derived(
		planned
			? { label: 'Scheduled', tone: 'info' as const }
			: { label: state.label, tone: state.tone }
	);
	const mainLabel = $derived(planned ? `Publish now instead of ${planned}` : publishLabel);

	// The one visible reason: Publish first (what people came to do), then Save, then Preview.
	const slots = $derived([
		{ id: 'publish', act: showArchived ? { enabled: true, reason: '' } : actions.publish },
		...(single
			? []
			: [
					{ id: 'save', act: actions.saveDraft },
					...(actions.preview ? [{ id: 'preview', act: actions.preview }] : [])
				])
	]);
	const first = $derived(slots.find((s) => !s.act.enabled));
	const reason = $derived(first?.act.reason ?? '');

	// Publishing on a day is a second way to publish, not a second button: it leads the More menu.
	const items = $derived([
		...(publishMenu && state.key !== 'archived'
			? [
					{
						label: planned ? 'Change the planned day' : 'Publish on a day',
						onselect: publishMenu.onSchedule
					}
				]
			: []),
		...menu
	]);

	/** What a dimmed button reads after its name: the visible line, or its own hidden words. */
	const describe = (id: string, enabled: boolean) =>
		enabled ? undefined : first?.id === id ? reasonId : `${uid}-${id}-why`;

	function guard(enabled: boolean, fn?: () => void) {
		return (e: MouseEvent) => {
			if (!enabled || busy) {
				e.preventDefault();
				return;
			}
			fn?.();
		};
	}
</script>

{#snippet publishButton()}
	<Button
		busy={busy && actions.publish.enabled}
		aria-disabled={actions.publish.enabled ? undefined : 'true'}
		aria-describedby={describe('publish', actions.publish.enabled)}
		onclick={guard(actions.publish.enabled, onPublish)}
	>
		{mainLabel}
	</Button>
{/snippet}

<div
	class="bar"
	class:floating
	class:switched={preview?.switched}
	class:few={preview?.switched || !actions.preview}
	data-tour="editor-bar"
	data-state={state.key}
>
	<div class="row">
		<div class="left">
			<Badge tone={badge.tone}>{badge.label}</Badge>
			{#if saved}<span class="saved" title={saved}>{saved}</span>{/if}
		</div>
		<p class="why" id={reasonId}>{reason}</p>
		{#if items.length}<div class="more"><Menu {items} label="More" /></div>{/if}
		<div class="acts">
			{#if !single}
				{#if actions.preview}
					<span class="slot look" data-off={!actions.preview.enabled || undefined}>
						{#if preview?.href && actions.preview.enabled}
							<Button variant="quiet" href={preview.href}>Preview</Button>
						{:else}
							<Button
								variant="quiet"
								aria-disabled={actions.preview.enabled ? undefined : 'true'}
								aria-describedby={describe('preview', actions.preview.enabled)}
								onclick={guard(actions.preview.enabled, preview?.onclick)}
							>
								Preview
							</Button>
						{/if}
					</span>
				{/if}
				<span class="slot" data-off={!actions.saveDraft.enabled || undefined}>
					<Button
						variant="secondary"
						busy={busy && actions.saveDraft.enabled}
						aria-disabled={actions.saveDraft.enabled ? undefined : 'true'}
						aria-describedby={describe('save', actions.saveDraft.enabled)}
						onclick={guard(actions.saveDraft.enabled, onSaveDraft)}
					>
						{saveLabel}
					</Button>
				</span>
			{/if}
			<span class="slot" data-off={(!showArchived && !actions.publish.enabled) || undefined}>
				{#if showArchived && archived}
					<Button {busy} onclick={guard(true, archived.onclick)}>{archived.label}</Button>
				{:else}
					{@render publishButton()}
				{/if}
			</span>
		</div>
	</div>
	{#each slots as s (s.id)}
		{#if !s.act.enabled && first?.id !== s.id}
			<span class="visually-hidden" id="{uid}-{s.id}-why">{s.act.reason}</span>
		{/if}
	{/each}
	<p class="visually-hidden" aria-live="polite">{badge.label}</p>
</div>

<style>
	.bar {
		position: sticky;
		top: var(--rail-top, 0px);
		z-index: var(--z-sticky);
		padding: var(--s-2) var(--bar-pad, var(--gutter));
		background: var(--sf);
		border-bottom: 1px solid var(--ln);
	}
	/* Under a plain page header the bar is its own surface, like the cards below it, and it
	   keeps a little air above when it sticks. */
	.bar.floating {
		top: calc(var(--rail-top, 0px) + var(--s-2));
		padding: var(--s-2) var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		box-shadow: var(--ctl-drop);
	}
	/* The strip runs edge to edge; with a measure from ContentEditor (`--bar-m`) its contents
	   line up with the centred form under it. */
	.bar > :global(*) {
		max-width: var(--bar-m, none);
		margin-inline: auto;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
	}
	/* A small basis: in a narrow column (an editor beside a list pane) the saved line gives way
	   first, so the buttons stay on the bar's one row. */
	.left {
		flex: 1 1 6rem;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.left :global(.badge) {
		white-space: normal;
		flex-shrink: 0;
		max-width: 100%;
	}
	.saved {
		min-width: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.more {
		display: flex;
	}
	/* If they do wrap, they wrap to the right edge, where they always are. */
	.acts {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin-left: auto;
	}
	/* A button that cannot act now: dimmed, still focusable, the click does nothing. */
	.slot[data-off] :global(.btn) {
		opacity: 0.5;
		cursor: not-allowed;
		box-shadow: none;
		transform: none;
	}
	.slot[data-off] :global(.secondary) {
		box-shadow: var(--btn2-ring);
	}
	.slot[data-off] :global(.btn:hover) {
		background: var(--sf);
	}
	.slot[data-off] :global(.quiet:hover) {
		background: transparent;
	}
	.slot[data-off] :global(.primary:hover) {
		background: var(--btn);
	}
	.slot :global(.btn:focus-visible) {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	/* The one line of why sits on the bar's own row, right before the buttons it explains, so
	   the bar is one line tall and nothing under it moves when the reason comes and goes. */
	.why {
		margin: 0;
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
		color: var(--ink2);
		text-align: right;
	}
	.why:empty {
		display: none;
	}
	@media (max-width: 1023.98px) {
		.switched .look {
			display: none;
		}
	}
	@media (max-width: 639.98px) {
		.left {
			flex: 1 1 0;
		}
		/* Phones: the reason takes its own line under the buttons, always the same height. */
		.why {
			order: 3;
			flex: 1 1 100%;
			min-height: calc(var(--t-sm) * var(--lh-snug));
			text-align: left;
		}
		.why:empty {
			display: block;
		}
		/* Whole buttons wrap onto a second row in Large text; a label never wraps inside one. */
		.acts {
			flex: 1 1 100%;
			display: flex;
			flex-wrap: wrap;
		}
		.acts > .slot {
			flex: 1 1 auto;
		}
		.slot :global(.btn) {
			white-space: nowrap;
		}
		/* The saved time wraps rather than being cut. */
		.saved {
			white-space: normal;
			overflow: visible;
		}
		.slot {
			display: flex;
			min-width: 0;
		}
		.slot :global(.btn) {
			flex: 1 1 auto;
			min-width: 0;
			padding-inline: var(--s-2);
		}
		/* One button fewer: More joins Save and Publish, and the words have a line of their own. */
		.few .left {
			flex: 1 1 100%;
		}
		.few .acts {
			flex: 1 1 0;
		}
	}
</style>
