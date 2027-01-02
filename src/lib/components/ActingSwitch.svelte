<script lang="ts">
	// A guardian's switcher (docs/GUARDIANS-PLAN.md, docs/DESIGN.md "Looking at a child's hub"):
	// "My hub" and one row per linked child. One switcher, drawn in the account menu, the phone's
	// More sheet and Settings, never a second menu. A plain form POST to /my/acting (a full
	// reload, so the frame, the saved-page owner mark and every count follow the choice). The
	// server re-checks the name against the guardian's own live links.
	import Icon from './Icon.svelte';

	let {
		children,
		acting,
		guardianOnly = false,
		waiting = []
	}: {
		/** Children on no rota yet (child-ready.ts): shown greyed, never a tap that does nothing. */
		waiting?: string[];
		/** The guardian's live linked children (rota names). */
		children: string[];
		/** The child being looked at now, or null for the guardian's own hub. */
		acting: string | null;
		/** No hub of their own: there is no "My hub" row. */
		guardianOnly?: boolean;
	} = $props();
</script>

{#if children.length}
	<ul class="sw" aria-label="Whose hub you are looking at">
		{#if !guardianOnly}
			<li>
				<form method="POST" action="/my/acting">
					<input type="hidden" name="child" value="" />
					<button type="submit" class="row" aria-current={acting ? undefined : 'true'}>
						<Icon name="user" size={20} /><span class="n">My hub</span>
						{#if !acting}<span class="here">Now</span>{/if}
					</button>
				</form>
			</li>
		{/if}
		{#each children as c (c)}
			{@const later = waiting.some((w) => w.toLowerCase() === c.toLowerCase())}
			<li>
				{#if later}
					<div class="row off" aria-disabled="true">
						<Icon name="user" size={20} />
						<span class="n">{c}<small>Not on the schedule yet: a leader adds them</small></span>
					</div>
				{:else}
					<form method="POST" action="/my/acting">
						<input type="hidden" name="child" value={c} />
						<button
							type="submit"
							class="row"
							aria-current={acting?.toLowerCase() === c.toLowerCase() ? 'true' : undefined}
						>
							<Icon name="user" size={20} /><span class="n">{c}</span>
							{#if acting?.toLowerCase() === c.toLowerCase()}<span class="here">Now</span>{/if}
						</button>
					</form>
				{/if}
			</li>
		{/each}
	</ul>
{/if}

<style>
	.sw {
		list-style: none;
		margin: 0;
		padding: 0 0 var(--s-2);
		display: grid;
		gap: var(--s-h);
		border-bottom: 1px solid var(--ln);
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--btn-h-lg);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		text-align: left;
		cursor: pointer;
	}
	.row[aria-current='true'] {
		background: var(--accbg);
	}
	.row:hover {
		background: var(--sf2);
	}
	.row:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.n {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.off {
		cursor: default;
		color: var(--ink2);
	}
	.off:hover {
		background: transparent;
	}
	.off .n {
		display: grid;
		white-space: normal;
	}
	.off small {
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
	}
	.here {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
