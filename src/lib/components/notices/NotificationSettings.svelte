<script lang="ts">
	// Notification settings, per group: show it in the hub (things that need an answer always
	// show) and "Also email me", which is only stored: emails are not switched on.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Button } from '../ui/index.js';
	import { groupCanPush, GROUPS, type NoticePrefs } from '#lib/notices.js';
	import { NOT_ON_WORDS } from '#lib/push-rules.js';

	let { prefs, pushOn = false }: { prefs: NoticePrefs; pushOn?: boolean } = $props();
	let busy = $state(false);
</script>

<form
	method="POST"
	action="?/notices"
	use:busyEnhance={{ busy: (b) => (busy = b), toast: true, reset: false }}
>
	<p class="lede">
		Anything that needs an answer always shows in the hub. Emails are not switched on yet: "Also
		email me" only saves your choice for later.
		{#if !pushOn}{NOT_ON_WORDS} "Push to this phone" is saved for when they are.{/if}
	</p>
	<div class="grid">
		{#each GROUPS as g (g.id)}
			<fieldset>
				<legend>{g.label}</legend>
				<label>
					<input type="checkbox" name="hub:{g.id}" checked={prefs[g.id].hub} />
					<span>Show in the hub</span>
				</label>
				{#if groupCanPush(g.id)}
					<label>
						<input type="checkbox" name="push:{g.id}" checked={prefs[g.id].push} />
						<span>Push to this phone</span>
					</label>
				{:else}
					<p class="none">Nothing here is pushed.</p>
				{/if}
				<label>
					<input type="checkbox" name="email:{g.id}" checked={prefs[g.id].email} />
					<span>Also email me</span>
				</label>
			</fieldset>
		{/each}
	</div>
	<Button type="submit" variant="secondary" {busy}>Save notification settings</Button>
</form>

<style>
	form {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-3);
	}
	.lede {
		max-width: 62ch;
		color: var(--ink2);
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
		gap: var(--s-3);
		width: 100%;
	}
	fieldset {
		min-width: 0;
		margin: 0;
		padding: var(--s-2) var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
	}
	legend {
		font-weight: 700;
		padding: 0 var(--s-1);
	}
	/* Same height as a switch row, so the cards' rows line up. */
	.none {
		display: flex;
		align-items: center;
		min-height: var(--btn-h);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	label {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		cursor: pointer;
	}
	input {
		width: 20px;
		height: 20px;
		accent-color: var(--acc);
	}
	input:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
</style>
