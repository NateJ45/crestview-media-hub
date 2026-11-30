<script lang="ts">
	// "What happens when someone signs up": the real steps of the Try a Sunday form, read-only,
	// in a Sheet from the enquiries page. It names no address and no person. `emailOn` is
	// whether the Sheet is connected, which is what sends the coordinators' email (with no
	// Sheet, as on a local copy, the enquiry is stored and nothing is emailed).
	import { Badge, Sheet } from '#lib/components/ui/index.js';

	let { open = $bindable(false), emailOn }: { open?: boolean; emailOn: boolean } = $props();
</script>

<Sheet bind:open side="right" title="What happens when someone signs up">
	<ol class="steps">
		<li>
			<strong>They fill in the Try a Sunday form.</strong> A name, how to reach them and what interests
			them. A hidden field, a limit per sender and a daily cap turn bots away, and none of those stores
			anything.
		</li>
		<li>
			<strong>The hub stores it.</strong> It appears in New on the board. The visitor sees a thank you
			page straight away and never waits for anything else.
		</li>
		<li>
			<strong>The coordinators are emailed, in the background.</strong> The rota Sheet's script
			sends it to the coordinators' own addresses. Only a newly stored enquiry can cause an email.
			If it cannot be sent the card says "Email not sent" and it is not retried.
			<span class="state">
				<Badge tone={emailOn ? 'ok' : 'neutral'} dot>
					{emailOn ? 'Email step: switched on' : 'Email step: not switched on here'}
				</Badge>
			</span>
		</li>
		<li>
			<strong>A coordinator follows up.</strong> They read the card, get in touch and move it across the
			board. Moving a card emails nobody and nothing is ever deleted.
		</li>
	</ol>
	{#if !emailOn}
		<p class="note">
			No Sheet is connected to this copy of the hub, so enquiries are stored and shown but nobody is
			emailed.
		</p>
	{/if}
</Sheet>

<style>
	.steps {
		margin: 0;
		padding-left: var(--s-5);
		display: grid;
		gap: var(--s-4);
	}
	.state {
		display: block;
		margin-top: var(--s-2);
	}
	.note {
		margin: var(--s-4) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
