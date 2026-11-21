<script lang="ts">
	import { onMount } from 'svelte';
	import { teamHref } from '#lib/team-hint.js';
	import logo from '#lib/assets/crestview-logo-ondark.svg';

	// Signed in: straight to the team area. Read after load, since public pages are prerendered.
	let team = $state('/team');
	onMount(() => (team = teamHref(document.cookie)));
</script>

<header class="head">
	<a href="/" class="brand">
		<img src={logo} alt="Crestview Presbyterian Church" width="133" height="32" />
		<span class="team">Media Team</span>
	</a>
	<a href={team} class="tap pill">For the team</a>
</header>

<style>
	.head {
		height: 64px;
		padding: 0 12px 0 18px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		border-bottom: 1px solid rgba(255, 255, 255, 0.14);
	}
	.brand {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 2px;
		color: #ffffff;
		text-decoration: none;
		min-height: 44px;
	}
	.brand img {
		display: block;
		height: 30px;
		width: auto;
	}
	.team {
		font-size: 15px;
		font-weight: 600;
		line-height: 1.1;
		color: #c7d4ea;
		padding-left: 2px;
	}
	.pill {
		min-height: 44px;
		padding: 0 16px;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.16);
		color: #ffffff;
		font-size: 16px;
		font-weight: 600;
		display: flex;
		align-items: center;
		text-decoration: none;
		white-space: nowrap;
		flex-shrink: 0;
	}
	a:focus-visible {
		outline-color: #ffffff;
	}
</style>
