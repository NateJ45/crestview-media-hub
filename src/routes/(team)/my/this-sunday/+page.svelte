<script lang="ts">
	// This Sunday (canvas artboard "This Sunday"): both services, job colours beside the job
	// names, who is learning and who is on standby. The avatars popping in is the one animation.
	import { longDate } from '#lib/team.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const t = $derived(data.team);
	const serving = $derived(t.people.length);
</script>

<svelte:head><title>This Sunday · Crestview Media Team</title></svelte:head>

<section class="t-band">
	<div class="t-band-in">
		<h1>{t.date ? "This Sunday's team" : 'No services coming up'}</h1>
		{#if t.date}
			<p>
				{longDate(t.date)}{t.rows[0]?.note && !t.rows[0].special ? `, ${t.rows[0].note}` : ''}
			</p>
			{#if serving}
				<div class="stack-row">
					<div class="stack" aria-hidden="true">
						{#each t.people.slice(0, 9) as p, i (p.name)}
							<span
								class="dot tone-{p.tone}"
								class:you={p.you}
								style="z-index: {20 - i}; animation-delay: {120 + i * 70}ms"
							>
								{p.name.slice(0, 1)}
							</span>
						{/each}
					</div>
					<span class="count">{serving} {serving === 1 ? 'person' : 'people'} serving</span>
				</div>
			{/if}
		{:else}
			<p>The rota has nothing in the next few weeks.</p>
		{/if}
	</div>
</section>

<div class="page-wrap">
	{#each t.rows as row (row.id)}
		{#if row.special && t.rows.length > 1}
			<h2 class="row-h">{row.note || 'Special service'}</h2>
		{/if}
		<div class="t-grid three">
			{#each row.groups as g (g.title)}
				<section class="t-card" aria-label="{g.title} team">
					<div class="band-h {g.kind}">
						<h2>{g.title}</h2>
						<span>{g.time ? `${g.time} · ` : ''}{g.room}</span>
					</div>
					<ul class="t-list">
						{#each g.members as m (m.role)}
							<li class:me={m.you}>
								<span
									class="avatar tone-{m.needed ? 'none' : m.tone}"
									class:you-av={m.you}
									aria-hidden="true"
								>
									{m.needed ? '?' : m.name.slice(0, 1)}
								</span>
								<span class="t-grow">
									<span class="t-title">
										{m.needed ? 'Someone needed' : m.you ? `You (${m.name})` : m.name}
									</span>
								</span>
								<span class="chip tone-{m.tone}" class:needed={m.needed}>{m.role}</span>
							</li>
						{/each}
					</ul>
				</section>
			{/each}

			{#if row.learning || row.standby || row.away.length}
				<section class="t-card" aria-label="Also this week">
					<ul class="t-list">
						{#if row.learning}
							<li>
								<span class="avatar tone-none" aria-hidden="true">{row.learning.slice(0, 1)}</span>
								<span class="t-grow">
									<span class="t-title">
										{row.learning === data.rota ? `You (${row.learning})` : row.learning}
									</span>
									<span class="t-quiet">Learning alongside the team</span>
								</span>
								<span class="chip tone-none">Learning</span>
							</li>
						{/if}
						{#if row.standby}
							<li>
								<span class="avatar tone-none" aria-hidden="true">{row.standby.slice(0, 1)}</span>
								<span class="t-grow">
									<span class="t-title">
										{row.standby === data.rota ? `You (${row.standby})` : row.standby}
									</span>
									<span class="t-quiet">Ready to step in</span>
								</span>
								<span class="chip tone-none">On standby</span>
							</li>
						{/if}
						{#if row.away.length}
							<li>
								<span class="t-grow">
									<span class="t-title">Away this week</span>
									<span class="t-quiet">{row.away.join(', ')}</span>
								</span>
							</li>
						{/if}
					</ul>
				</section>
			{/if}
		</div>
	{/each}

	<p class="t-foot foot">
		Someone can't come? The coordinators sort it out, and you'll get an email if anything changes
		for you.
	</p>
</div>

<style>
	.stack-row {
		display: flex;
		align-items: center;
		gap: 14px;
		margin-top: 6px;
		flex-wrap: wrap;
	}
	.stack {
		display: flex;
		padding-right: 10px;
	}
	.dot {
		position: relative;
		width: 40px;
		height: 40px;
		margin-right: -10px;
		border-radius: 999px;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 15px;
		font-weight: 700;
		background: var(--csolid);
		color: #ffffff;
		box-shadow: 0 0 0 3px var(--band);
		animation: pop 520ms cubic-bezier(0.22, 1, 0.36, 1) both;
	}
	.dot.tone-none {
		background: #2a4a85;
		color: #e4ebf6;
	}
	.dot.you {
		background: #ffffff;
		color: #032868;
	}
	@keyframes pop {
		0% {
			transform: scale(0.4) translateY(6px);
			opacity: 0;
		}
		65% {
			transform: scale(1.05);
			opacity: 1;
		}
		100% {
			transform: scale(1);
		}
	}
	.count {
		font-size: 17px;
		color: #e4ebf6;
	}
	.row-h {
		font-family: var(--serif);
		font-size: 22px;
		margin: 8px 4px 14px;
	}
	.t-grid + .row-h {
		margin-top: 28px;
	}
	.band-h {
		padding: 14px 18px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
	}
	.band-h h2 {
		font-size: 18px;
		font-weight: 700;
	}
	.band-h span {
		font-size: 15px;
		font-weight: 600;
	}
	.svcC {
		background: var(--svcCbg);
		color: var(--svcC);
	}
	.svcT {
		background: var(--svcTbg);
		color: var(--svcT);
	}
	.me {
		background: var(--youbg);
		margin: 0 -18px;
		padding-left: 18px !important;
		padding-right: 18px !important;
	}
	.me .t-title {
		font-weight: 700;
	}
	.you-av {
		background: var(--band);
		color: #ffffff;
		box-shadow: 0 0 0 2px var(--c);
	}
	.foot {
		margin-top: 20px;
	}
</style>
