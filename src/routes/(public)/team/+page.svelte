<script lang="ts">
	import PageIntro from '#lib/components/PageIntro.svelte';
	import PillLink from '#lib/components/PillLink.svelte';
</script>

<svelte:head><title>For the team · Crestview Media Team</title></svelte:head>

<PageIntro title="For the team" lede="Your Sundays, your checklist and swaps, all in one place." />

<div class="page-wrap">
	<div class="acct-grid">
		<section class="acct-card" aria-labelledby="in">
			<h2 id="in">On the rota?</h2>
			<p>Sign in with the email the rota emails go to. No password needed.</p>
			<PillLink href="/sign-in">Sign in</PillLink>
		</section>
		<aside class="acct-card" aria-labelledby="new">
			<h2 id="new">Not on the team yet?</h2>
			<p>Have a look at the jobs and how to join. Nobody is thrown in at the deep end.</p>
			<a class="tap btn-quiet" href="/get-involved">How to get involved</a>
		</aside>
	</div>
</div>
