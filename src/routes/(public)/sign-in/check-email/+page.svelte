<script lang="ts">
	import PageIntro from '#lib/components/PageIntro.svelte';
	import { coordinatorList } from '#lib/content/involved.js';
</script>

<svelte:head><title>Check your email · Crestview Media Team</title></svelte:head>

<PageIntro
	title="Check your email"
	lede="If that email is on the Media Team rota, a link is on its way."
/>

<div class="page-wrap">
	<div class="acct-grid">
		<section class="acct-card" aria-labelledby="next">
			<h2 id="next">What to do now</h2>
			<ol>
				<li>Open your email on this device.</li>
				<li>Look for "Your Media hub sign-in link".</li>
				<li>Tap the link inside. It works for 20 minutes, once.</li>
			</ol>
			<a class="tap btn-quiet" href="/sign-in">Try a different email</a>
		</section>
		<aside class="acct-card" aria-labelledby="none">
			<h2 id="none">Nothing after ten minutes?</h2>
			<p>
				Check your junk or spam folder. If it is not there, ask a coordinator ({coordinatorList()}).
				They can check which email the rota has for you.
			</p>
		</aside>
	</div>
</div>
