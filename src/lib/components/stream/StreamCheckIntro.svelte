<script lang="ts">
	// The stream trainer's Check yourself: a pointer to the Practice drill "Stream check", which
	// keeps its results and small capped XP in the usual place. Opt in, never a nudge.
	import { Button } from '../ui/index.js';
	import { drillById } from '#lib/practice/drills.js';

	const drill = drillById('stream-check')!;
</script>

<section class="check" aria-labelledby="sc-h">
	<h2 id="sc-h">Check yourself</h2>
	<p>{drill.how} It covers both set-ups. Play it whenever you like; nobody is asked to.</p>
	<p class="small">
		It is one of the Practice drills, so a round counts toward your own XP like the others, up to
		three rounds a week. Only you see your score.
	</p>
	<Button href="/my/learn/practice/stream-check" iconEnd="arrow-right">
		Start the stream check
	</Button>
</section>

<style>
	.check {
		display: grid;
		gap: var(--s-3);
		justify-items: start;
		max-width: 44rem;
		padding: var(--s-4) var(--s-5, 24px);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
	}
	.check h2,
	.check p {
		margin: 0;
	}
	.small {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
