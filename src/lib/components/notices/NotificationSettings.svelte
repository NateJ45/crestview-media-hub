<script lang="ts">
	// Notification settings: one grid, a row per kind of notice and a column per way of being told
	// ("In the hub", "This phone", "Email"). Hub and email are stored; push and email are not
	// switched on yet, said once under the grid. Presentation only: the three checkboxes keep the
	// names the form action reads (hub:/push:/email:<group>).
	import { busyEnhance } from '#lib/forms/enhance.js';
	import Icon from '../Icon.svelte';
	import { Button } from '../ui/index.js';
	import { groupCanPush, GROUPS, type NoticePrefs } from '#lib/notices.js';

	let { prefs, pushOn = false }: { prefs: NoticePrefs; pushOn?: boolean } = $props();
	let busy = $state(false);
	// The columns, in order: the checkbox name prefix and the words above it.
	const COLS = [
		{ key: 'hub', label: 'In the hub' },
		{ key: 'push', label: 'This phone' },
		{ key: 'email', label: 'Email' }
	] as const;
</script>

<form
	method="POST"
	action="?/notices"
	use:busyEnhance={{ busy: (b) => (busy = b), toast: true, reset: false }}
>
	<div class="scroll">
		<table>
			<caption class="visually-hidden">How you are told about each kind of notice</caption>
			<thead>
				<tr>
					<th scope="col"><span class="visually-hidden">Kind of notice</span></th>
					{#each COLS as c (c.key)}
						<th scope="col">{c.label}</th>
					{/each}
				</tr>
			</thead>
			<tbody>
				{#each GROUPS as g (g.id)}
					<tr>
						<th scope="row">
							{g.label}
							<span class="hint">{g.hint}</span>
						</th>
						{#each COLS as c (c.key)}
							<td>
								{#if c.key === 'push' && !groupCanPush(g.id)}
									<span class="none">None</span>
								{:else}
									<label class="sw">
										<input
											type="checkbox"
											name="{c.key}:{g.id}"
											checked={prefs[g.id][c.key]}
											aria-label="{g.label}, {c.label.toLowerCase()}"
										/>
										<span class="track" aria-hidden="true">
											<span class="knob">
												<Icon name="check" size={12} stroke={3} />
											</span>
										</span>
									</label>
								{/if}
							</td>
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>

	<details class="why">
		<summary>
			<span>
				{pushOn ? 'Emails are not on yet.' : 'Phone notices and emails are not on yet.'}
			</span>
			<span class="q">Why?</span>
		</summary>
		<p>
			Anything that needs an answer always shows in the hub. {pushOn
				? 'Your Email choices are'
				: 'Your "This phone" and Email choices are'} saved for when {pushOn
				? 'emails are'
				: 'they are'} switched on. "None" means nothing of that kind is ever pushed.
		</p>
	</details>

	<Button type="submit" variant="secondary" {busy}>Save notification settings</Button>
</form>

<style>
	form {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-3);
	}
	/* A last resort: if a column ever got too wide the grid scrolls inside, never the page. */
	.scroll {
		width: 100%;
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
	}
	thead th {
		padding: 0 var(--s-1) var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		text-align: center;
		vertical-align: bottom;
	}
	tbody th {
		padding-right: var(--s-2);
		font-weight: var(--w-semi);
		text-align: left;
	}
	/* The one-line meaning under the kind: 14px, quieter, never clipped (it wraps). */
	.hint {
		display: block;
		color: var(--ink3);
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
		line-height: var(--lh-snug);
	}
	tbody tr + tr > * {
		border-top: 1px solid var(--ln);
	}
	td {
		padding: 0;
		text-align: center;
	}
	.none {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* A switch: the whole cell is the touch target (44px; the page's coarse token), the knob
	   carries a tick when on so colour is never the only cue. */
	.sw {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: var(--tap);
		min-height: var(--tap);
		cursor: pointer;
	}
	.sw input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	.track {
		width: 46px;
		height: 26px;
		padding: var(--s-1);
		border-radius: var(--r-pill);
		background: var(--sf2);
		box-shadow: var(--ring-2);
		transition: background-color var(--dur-2) var(--ease-out);
	}
	.knob {
		display: grid;
		place-items: center;
		width: 20px;
		height: 20px;
		border-radius: 50%;
		background: var(--ink2);
		color: var(--sf);
		transition: transform var(--dur-2) var(--ease-out);
	}
	.knob :global(svg) {
		opacity: 0;
	}
	input:checked + .track {
		background: var(--accbg);
		box-shadow: var(--ring-acc);
	}
	input:checked + .track .knob {
		transform: translateX(20px);
		background: var(--acc);
	}
	input:checked + .track .knob :global(svg) {
		opacity: 1;
	}
	input:focus-visible + .track {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.why {
		width: 100%;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.why summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--tap);
		cursor: pointer;
	}
	.q {
		color: var(--acc);
		font-weight: var(--w-bold);
		text-decoration: underline;
	}
	.why summary:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.why p {
		max-width: 62ch;
		margin: 0 0 var(--s-2);
	}
	@media (prefers-reduced-motion: reduce) {
		.track,
		.knob {
			transition: none;
		}
	}
</style>
