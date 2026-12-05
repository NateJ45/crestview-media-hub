<script lang="ts">
	// Academy home: the way into Churchfront, until the person says they have joined (first_run
	// step `churchfront`, the same store as Get set up). Works without scripts.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Button, Card } from '#lib/components/ui/index.js';

	let busy = $state(false);
</script>

<Card sem="find-video" title="Join Churchfront, our video training library" level={2}>
	<div class="cf">
		<p>
			Crestview has a Churchfront account with dozens of short videos on sound, cameras and
			streaming. Look for your invite email from Churchfront, then use it alongside our courses
			here.
		</p>
		<div class="actions">
			<Button href="/my/learn/library?kind=churchfront" variant="secondary" iconEnd="arrow-right">
				How to join and use it
			</Button>
			<form
				method="POST"
				action="/my/get-set-up?/step"
				use:busyEnhance={{ busy: (b) => (busy = b), reset: false }}
			>
				<input type="hidden" name="step" value="churchfront" />
				<input type="hidden" name="next" value="/my/learn" />
				<Button type="submit" variant="quiet" {busy}>I've joined, hide this</Button>
			</form>
		</div>
	</div>
</Card>

<style>
	.cf {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3) var(--s-6);
	}
	.cf p {
		margin: 0;
		flex: 1 1 28rem;
		max-width: 62ch;
		color: var(--ink2);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	/* Phone: three lines of the invitation; the page behind the button has the rest. */
	@media (max-width: 719.98px) {
		.cf p {
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 3;
			line-clamp: 3;
			overflow: hidden;
		}
	}
</style>
