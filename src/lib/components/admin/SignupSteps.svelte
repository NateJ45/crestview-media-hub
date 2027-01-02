<script lang="ts">
	// "What happens when someone signs up": the real steps of the form on the website, read-only, in a
	// Sheet from the sign-ups page. It names no address and no person. `emailOn` is whether the hub has
	// a mail sender (docs/REFERENCE.md "Hub mail"); with none, as on a local copy, the sign-up is kept
	// and nothing is emailed.
	import { Badge, Sheet } from '#lib/components/ui/index.js';

	let { open = $bindable(false), emailOn }: { open?: boolean; emailOn: boolean } = $props();
</script>

<Sheet bind:open side="right" title="What happens when someone signs up">
	<ol class="steps">
		<li>
			<strong>They fill in the form on the website.</strong> A name, how to reach them, and what they
			would like to do. Bots are turned away before anything is kept.
		</li>
		<li>
			<strong>They show up here right away.</strong> Under "Waiting for an answer", with how long they
			have waited. They see a thank you page.
		</li>
		<li>
			<strong>The leaders of that team get an email.</strong> If it does not go, the person's row
			here says so, and the hub tries again.
			<span class="state">
				<Badge tone={emailOn ? 'ok' : 'neutral'} dot>
					{emailOn ? 'Emails are on' : 'Emails are off on this copy of the hub'}
				</Badge>
			</span>
		</li>
		<li>
			<strong>A leader answers.</strong> Reply opens your own email or messages with a note started. Only
			you can send it. Press "I sent it" here, so the other leaders know.
		</li>
		<li>
			<strong>A leader adds them to the team.</strong> "Add to the team" opens the form with their answers
			filled in. Once you save it, their sign-up says Joined.
		</li>
	</ol>
	<p class="note">Changing where somebody is emails nobody, and nothing is ever deleted.</p>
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
