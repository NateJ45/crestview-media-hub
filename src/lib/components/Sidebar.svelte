<script lang="ts">
	import { onMount } from 'svelte';
	import { teamHref } from '#lib/team-hint.js';
	// Wide-screen navigation, dashboard style (modelled on the studio-status
	// app): brand, grouped links, and a "this Sunday" status card at the foot.
	import { page } from '$app/state';
	import { navItems, thisSunday } from '#lib/content/hub.js';
	import Icon from './Icon.svelte';
	import logo from '#lib/assets/crestview-logo-ondark.svg';

	const isCurrent = (href: string) =>
		href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href);

	// Signed in: straight to the team area. Read after load, since public pages are prerendered.
	let team = $state('/team');
	onMount(() => (team = teamHref(document.cookie)));
</script>

<aside class="side">
	<a href="/" class="brand">
		<img src={logo} alt="Crestview Presbyterian Church" width="200" height="48" />
		<span class="team">Media Team</span>
	</a>

	<nav aria-label="Hub" class="groups">
		<div class="group">
			<p class="group-label" id="g-explore">Explore</p>
			<ul aria-labelledby="g-explore">
				{#each navItems as item (item.href)}
					<li>
						<a
							href={item.href}
							class="link"
							class:on={isCurrent(item.href)}
							aria-current={isCurrent(item.href) ? 'page' : undefined}
						>
							<Icon name={item.icon} />{item.label}
						</a>
					</li>
				{/each}
			</ul>
		</div>
		<div class="group">
			<p class="group-label" id="g-team">Team</p>
			<ul aria-labelledby="g-team">
				<li>
					<a
						href={team}
						class="link"
						class:on={isCurrent(team)}
						aria-current={isCurrent(team) ? 'page' : undefined}
					>
						<Icon name="team" />For the team
					</a>
				</li>
				{#if page.data.role === 'coordinator' || page.data.role === 'admin'}
					<li>
						<a
							href="/admin"
							class="link"
							class:on={isCurrent('/admin')}
							aria-current={isCurrent('/admin') ? 'page' : undefined}
						>
							<Icon name="jobs" />Admin
						</a>
					</li>
				{/if}
			</ul>
		</div>
	</nav>

	<a href="/" class="status">
		<span class="status-title">This Sunday</span>
		<span class="status-date">{thisSunday.date.split(',')[0]}</span>
		{#each thisSunday.services as s (s.name)}
			<span class="status-row">
				<span class="dot" class:trad={s.name === 'Traditional'} aria-hidden="true"></span>
				{s.name}
				<span class="status-time">{s.time}</span>
			</span>
		{/each}
	</a>
</aside>

<style>
	.side {
		position: sticky;
		top: 0;
		height: 100dvh;
		overflow-y: auto;
		background: var(--band);
		color: #ffffff;
		display: flex;
		flex-direction: column;
		padding: 18px 12px 16px;
		gap: clamp(12px, 3vh, 32px);
	}
	.brand {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 6px 12px;
		color: #ffffff;
		text-decoration: none;
	}
	.brand img {
		display: block;
		width: 100%;
		max-width: 200px;
		height: auto;
	}
	.team {
		font-size: 16px;
		font-weight: 600;
		color: #c7d4ea;
		padding-left: 2px;
	}
	.groups {
		display: flex;
		flex-direction: column;
		gap: clamp(8px, 2.6vh, 28px);
	}
	.group-label {
		padding: 0 12px 6px;
		font-size: 15px;
		font-weight: 600;
		color: #a9bad3;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.link {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 48px;
		padding: 0 12px;
		border-radius: 12px;
		color: #e4ebf6;
		font-size: 17px;
		font-weight: 600;
		text-decoration: none;
		transition: background-color 160ms var(--press);
	}
	.link:hover {
		background: rgba(255, 255, 255, 0.08);
	}
	.link.on {
		background: rgba(255, 255, 255, 0.16);
		color: #ffffff;
		font-weight: 700;
	}
	.status {
		margin-top: auto;
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 14px;
		border-radius: 14px;
		background: rgba(255, 255, 255, 0.08);
		color: #ffffff;
		text-decoration: none;
	}
	.status-title {
		font-size: 15px;
		font-weight: 600;
		color: #a9bad3;
	}
	.status-date {
		font-family: var(--serif);
		font-size: 17px;
		font-weight: 700;
	}
	.status-row {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 16px;
	}
	.status-time {
		margin-left: auto;
		color: #c7d4ea;
	}
	.dot {
		width: 10px;
		height: 10px;
		border-radius: 999px;
		background: #9fd3f7;
	}
	.dot.trad {
		background: #ffffff;
		box-shadow: 0 0 0 2px #6e8bc0;
	}
	a:focus-visible {
		outline-color: #ffffff;
	}
</style>
