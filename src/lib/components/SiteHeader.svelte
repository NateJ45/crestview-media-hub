<header class="head">
	<a href="/" class="brand">
		<span class="name">Crestview</span>
		<span class="team">Media Team</span>
	</a>
	<a href="/team" class="tap pill">For the team</a>
</header>

<style>
	.head {
		height: 64px;
		padding: 0 12px 0 18px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		border-bottom: 1px solid rgba(255, 255, 255, 0.14);
		max-width: 640px;
		margin: 0 auto;
	}
	.brand {
		display: flex;
		align-items: baseline;
		gap: 8px;
		color: #ffffff;
		text-decoration: none;
		min-height: 44px;
		align-content: center;
		flex-wrap: wrap;
	}
	.name {
		font-family: var(--serif);
		font-size: 18px;
		font-weight: 700;
	}
	.team {
		font-size: 16px;
		font-weight: 500;
		color: #c7d4ea;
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
