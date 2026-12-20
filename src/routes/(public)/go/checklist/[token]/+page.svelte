<script lang="ts">
	// The checklist from an email link. Each step is its own form, so ticking works without
	// scripts; with scripts a tick shows at once (DESIGN.md "Saves that show at once") and goes
	// back with an error toast if the hub refuses it.
	import { serviceOn } from '#lib/service-words.js';
	import { serviceName, jobName } from '#lib/catalog.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Overlay } from '#lib/forms/overlay.svelte.js';
	import Icon from '#lib/components/Icon.svelte';
	import GoNotice from '#lib/components/go/GoNotice.svelte';
	import GoPage from '#lib/components/go/GoPage.svelte';
	import { Badge, Card, SegMeter } from '#lib/components/ui/index.js';
	import { longDate, withAmPm } from '#lib/team.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const ticks = new Overlay<boolean>();
	const problem = $derived(form && 'message' in form ? String(form.message) : null);
</script>

<svelte:head><title>My checklist · Crestview Media &amp; Worship</title></svelte:head>

{#if data.state === 'expired'}
	<GoPage viewer={data.viewer} prompt={false}>
		<GoNotice
			title="This link has run out"
			body="Email links only work for a few days, and for one thing each. Sign in and it's all there."
		/>
	</GoPage>
{:else if data.state === 'gone'}
	<GoPage viewer={data.viewer} prompt={false}>
		<GoNotice
			title="That Sunday has changed"
			body="Here is what the rota says now."
			current={data.words}
		/>
	</GoPage>
{:else}
	{@const c = data.checklist}
	{@const card = c.card!}
	{@const total = c.lists.reduce((n, l) => n + l.steps.length, 0)}
	{@const done = c.lists.reduce(
		(n, l) => n + l.steps.filter((s) => ticks.shown(s.key, s.done)).length,
		0
	)}
	{@const job = card.jobs[0]}
	<GoPage viewer={data.viewer}>
		<header class="head">
			<h1>Your checklist, {data.name}</h1>
			<p class="meta">
				<Badge>{longDate(card.date)}</Badge>
				{#if job?.time}<Badge>{withAmPm(job.time)}</Badge>{/if}
				{#if job?.arrive}<Badge tone="info">Arrive {withAmPm(job.arrive)}</Badge>{/if}
			</p>
			{#if total}<SegMeter
					value={done}
					max={total}
					label="Steps done"
					tone={c.lists.length === 1 ? c.lists[0].tone : undefined}
				/>{/if}
			{#if problem}<p class="note" role="status">
					That tick did not save. Try again in a moment.
				</p>{/if}
		</header>

		{#each c.lists as l (l.role + l.service)}
			<Card
				pad="flush"
				job={l.tone}
				label="{jobName(l.role)} checklist, {serviceOn(l.service, card)}"
			>
				<h2 class="list-h">
					<Badge tone={l.tone}>{jobName(l.role)}</Badge>
					<span>{serviceOn(l.service, card)}</span>
				</h2>
				<ul class="steps">
					{#each l.steps as s (s.key)}
						{@const on = ticks.shown(s.key, s.done)}
						<li>
							<form method="POST" action="?/tick" use:busyEnhance={ticks.enhance(s.key, !on)}>
								<input type="hidden" name="step" value={s.key} />
								<input type="hidden" name="ticked" value={on ? '0' : '1'} />
								<button class="step" type="submit" aria-pressed={on}>
									<span class="box" class:on aria-hidden="true">
										{#if on}<Icon name="check" size={24} stroke={3} />{/if}
									</span>
									<span class="txt" class:struck={on}>{s.text}</span>
								</button>
							</form>
						</li>
					{/each}
				</ul>
			</Card>
		{:else}
			<Card pad="lg" label="No checklist">
				<p class="meta">
					The leaders haven't added steps for this job yet. Ask them if you're not sure what to do.
				</p>
			</Card>
		{/each}

		{#if total > 0 && done === total}
			<p class="ready" role="status">You're ready for Sunday, {data.name}.</p>
		{/if}
	</GoPage>
{/if}

<style>
	.head {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	h1 {
		font-family: var(--sans);
		font-size: var(--t-2xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		color: var(--ink2);
	}
	.note {
		margin: 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--skybg);
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.list-h {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		padding: var(--s-5) var(--s-5) var(--s-3);
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		border-bottom: 1px solid var(--ln);
	}
	.list-h span {
		color: var(--ink2);
		font-weight: var(--w-semi);
	}
	.steps {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.steps li + li {
		border-top: 1px solid var(--ln);
	}
	.step {
		width: 100%;
		min-height: 68px;
		display: flex;
		align-items: center;
		gap: var(--s-4);
		padding: var(--s-3) var(--s-5);
		border: 0;
		background: none;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
		line-height: var(--lh-body);
		text-align: left;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
	}
	.step:active {
		background: var(--sf2);
	}
	@media (hover: hover) {
		.step:hover {
			background: var(--sf2);
		}
	}
	.step:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.box {
		flex-shrink: 0;
		width: 36px;
		height: 36px;
		border-radius: var(--r-sm);
		display: flex;
		align-items: center;
		justify-content: center;
		box-shadow: inset 0 0 0 2.5px var(--ink3); /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
		background: var(--sf);
		color: var(--sf);
		transition:
			background-color var(--dur-2) var(--ease-out),
			box-shadow var(--dur-2) var(--ease-out);
	}
	.box.on {
		background: var(--ok);
		box-shadow: none;
	}
	.struck {
		color: var(--ink2);
		text-decoration: line-through;
		text-decoration-thickness: 2px;
		text-decoration-color: var(--ink3);
	}
	.ready {
		padding: var(--s-5);
		border-radius: var(--r-lg);
		background: var(--okbg);
		font-family: var(--sans);
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
	}
</style>
