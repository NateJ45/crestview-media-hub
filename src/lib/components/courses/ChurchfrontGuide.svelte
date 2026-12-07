<script lang="ts">
	// Churchfront for volunteers: what it is, why it helps, how to join Crestview's account and
	// how to use it with our courses, with the picks that match our jobs in the rail.
	import { Badge, Button, Card } from '#lib/components/ui/index.js';
	import { page } from '$app/state';
	import { coordinatorList } from '#lib/content/involved.js';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import { editLinkFor } from '#lib/content-registry.js';
	import { CHURCHFRONT } from '#lib/content/churchfront.js';
	import { linksOf } from '#lib/training-links-page.js';
	import type { ChurchfrontPick } from '#lib/training-links.js';

	// `picks` and `picksOnly` are for the links editor's preview: the draft picks, drawn by this
	// same markup, without the explanation beside them.
	let { picks, picksOnly = false }: { picks?: ChurchfrontPick[]; picksOnly?: boolean } = $props();

	const picksEdit = $derived(editLinkFor('links', page.data.myRoles));
</script>

<div class="col-rail">
	{#if !picksOnly}<div class="stack">
			<Card title="What it is" level={2}>
				<div class="prose">
					<p>
						Churchfront makes training for church tech teams: short video courses on sound, cameras,
						live streaming, lighting and networking, taught by people who run Sundays at their own
						churches. Many courses end with a quiz.
					</p>
					<p>
						Crestview has a team account. Joining it is free for you, and it keeps your Churchfront
						courses with the rest of our team rather than on your own.
					</p>
				</div>
			</Card>

			<Card title="Why it's worth your time" level={2}>
				<ul class="points">
					<li>
						<strong>You see it done.</strong> Our courses explain our booth in words and pictures; a two-minute
						video of someone setting gain or cutting between cameras fills in the rest.
					</li>
					<li>
						<strong>It's the why behind our steps.</strong> Our checklists say what to do on a Sunday.
						Churchfront explains why, which is what helps when something goes wrong.
					</li>
					<li>
						<strong>Small pieces.</strong> Most lessons are under five minutes, so one fits on a phone
						while you wait for something.
					</li>
					<li>
						<strong>Room to grow.</strong> Once you are happy on your job, there are deeper courses on
						mixing a band, multi-camera streaming and lighting.
					</li>
				</ul>
			</Card>

			<Card title="How to join" level={2}>
				<ol class="steps">
					<li>
						<strong>Look for the invite email from Churchfront.</strong> It is called an invite to join
						Crestview Presbyterian Church. Check your spam folder if it is not in your inbox.
					</li>
					<li>
						<strong>Open the link and create your login.</strong> Use the same email the invite came to.
						The link works once and runs out after 7 days.
					</li>
					<li>
						<strong>You land in Crestview's account.</strong> That's it. Don't sign up as a new church:
						that makes a second, empty account with none of us in it.
					</li>
				</ol>
				<p class="aside">No invite, or it ran out? Ask Nathan and he will send a fresh one.</p>
			</Card>

			<Card title="How to use it with our courses" level={2}>
				<ol class="steps">
					<li>
						<strong>Start here, in our courses.</strong> Each lesson is about our own gear and Sundays.
						Where a Churchfront video helps, the lesson has a "Watch on Churchfront" link.
					</li>
					<li>
						<strong>Watch, then come back.</strong> The link opens Churchfront in a new tab. Sign in once
						and it remembers you.
					</li>
					<li>
						<strong>Tick the lesson here.</strong> Churchfront keeps its own progress, but the hub only
						knows what you mark done in our courses, and our final exam is the one that counts.
					</li>
					<li>
						<strong>Explore when you like.</strong> Open Learn on Churchfront to browse everything. The
						picks on this page are the ones that match our jobs.
					</li>
				</ol>
				<div class="actions">
					<Button href={CHURCHFRONT.home} iconEnd="external">Open Churchfront</Button>
					<Button href="/my/learn/library?kind=course" variant="secondary">See our courses</Button>
				</div>
			</Card>
		</div>{/if}

	<aside class="rail" aria-labelledby="picks-h">
		<Card title="Good places to start" titleId="picks-h" level={2} pad="flush">
			<ul class="picks" role="list">
				{#each picks ?? linksOf(page.data).churchfront as p (p.href)}
					<li>
						<a href={p.href} target="_blank" rel="noopener">
							<span class="pick-title">{p.title}</span>
							<span class="pick-fits"><Badge>{p.fits}</Badge></span>
							<span class="pick-why">{p.why}</span>
							<span class="visually-hidden">(opens Churchfront in a new tab)</span>
						</a>
					</li>
				{/each}
			</ul>
			{#if picksEdit}<p>
					<EditThis href={picksEdit} label="Edit these picks" />
				</p>{/if}
		</Card>
		{#if !picksOnly}<Card tone="tint" title="Good to know" level={2}>
				<ul class="points small">
					<li>It works on a phone. Headphones help with the sound lessons.</li>
					<li>
						Churchfront is a separate company with its own login. The hub never sees your
						Churchfront password.
					</li>
					<li>
						Questions about using it at Crestview go to {coordinatorList(page.data.coordinators)}.
					</li>
				</ul>
			</Card>{/if}
	</aside>
</div>

<style>
	.prose p {
		margin: 0 0 var(--s-3);
		max-width: 62ch;
	}
	.prose p:last-child {
		margin-bottom: 0;
	}
	.points,
	.steps {
		margin: 0;
		padding-left: var(--s-5);
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		max-width: 62ch;
	}
	.points.small {
		font-size: var(--t-sm);
		gap: var(--s-2);
	}
	.aside {
		margin: var(--s-4) 0 0;
		color: var(--ink2);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
		margin-top: var(--s-4);
	}
	.picks {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.picks li + li {
		border-top: 1px solid var(--ln);
	}
	.picks a {
		display: grid;
		gap: var(--s-1);
		padding: var(--s-3) var(--card-pad);
		min-height: 48px;
		color: var(--ink);
		text-decoration: none;
		transition: background-color var(--dur-1) var(--press);
	}
	.picks a:hover,
	.picks a:focus-visible {
		background: var(--sf2);
	}
	.pick-title {
		font-weight: var(--w-semi);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.pick-why {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
