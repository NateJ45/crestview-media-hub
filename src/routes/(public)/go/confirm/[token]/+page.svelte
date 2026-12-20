<script lang="ts">
	// "I'll be there" from an email link. One lead card: the thanks (or the big yes button
	// when a robot fetched the link), the job, and a quiet "Change answer".
	import { serviceName } from '#lib/catalog.js';
	import Icon from '#lib/components/Icon.svelte';
	import GoNotice from '#lib/components/go/GoNotice.svelte';
	import GoPage from '#lib/components/go/GoPage.svelte';
	import { ActionBar, Button, Card, JobCell } from '#lib/components/ui/index.js';
	import { dayDate, longDate, withAmPm } from '#lib/team.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const problem = $derived(form && 'message' in form ? String(form.message) : null);
	const undone = $derived(!!form && 'undone' in form);
	let saving = $state(false);
	const busy = (b: boolean) => (saving = b);
</script>

<svelte:head><title>I'll be there · Crestview Media &amp; Worship</title></svelte:head>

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
{:else if data.refused}
	<GoPage viewer={data.viewer} prompt={false}>
		<GoNotice title="We couldn't save that" body={data.refused} />
	</GoPage>
{:else}
	{@const c = data.card}
	{@const job = c.jobs[0]}
	<GoPage viewer={data.viewer}>
		<Card pad="lg" label="Your Sunday">
			<div class="lead">
				{#if data.confirmed}
					<span class="tick" aria-hidden="true"><Icon name="check" size={44} stroke={2.6} /></span>
					<h1>Thanks, {data.name}</h1>
					<p class="sub">You've said you'll be there on {longDate(c.date)}.</p>
					<p class="seen">The leaders can see this. Nothing is sent.</p>
				{:else}
					<h1>
						Will you be there on {dayDate(c.date)}?<span class="visually-hidden">
							({longDate(c.date)})
						</span>
					</h1>
					<p class="sub">
						{undone ? "No problem, that's taken back. " : ''}One tap lets the leaders know.
					</p>
				{/if}

				{#if problem}<p class="bad" role="alert">{problem}</p>{/if}

				<dl class="box">
					<div>
						<dt>Your job</dt>
						<dd class="jobs">
							{#each c.jobs as j (j.slot)}<JobCell job={j.tone} name={j.role} />{/each}
						</dd>
					</div>
					{#if job}
						<div>
							<dt>Service</dt>
							<dd>
								{c.special && c.note ? c.note : serviceName(job.service, c.date)}{job.time
									? `, ${withAmPm(job.time)}`
									: ''}
							</dd>
						</div>
						{#if job.arrive}
							<div>
								<dt>Arrive</dt>
								<dd>{withAmPm(job.arrive)}</dd>
							</div>
						{/if}
					{/if}
				</dl>

				{#if data.confirmed}
					<form method="POST" action="?/unconfirm" use:busyEnhance={{ busy }}>
						<Button type="submit" variant="quiet" full busy={saving}>Change answer</Button>
					</form>
				{:else}
					<form id="go-yes" method="POST" action="?/confirm" use:busyEnhance={{ busy }}></form>
				{/if}
			</div>
		</Card>

		<!-- One docked bar: the yes before it is given, then the two ways on. From 1024px it is
		     a plain row under the card. -->
		{#if !data.confirmed}
			<ActionBar
				desktop="inline"
				primary={{ label: "Yes, I'll be there", type: 'submit', form: 'go-yes', busy: saving }}
			/>
		{:else if data.links.checklist || data.links.sunday}
			{@const first = data.links.checklist
				? { label: 'Open my checklist', href: data.links.checklist }
				: { label: "See who's on", href: data.links.sunday ?? '' }}
			<ActionBar
				desktop="inline"
				primary={first}
				secondary={data.links.checklist && data.links.sunday
					? { label: "See who's on", href: data.links.sunday }
					: undefined}
			/>
		{/if}
	</GoPage>
{/if}

<style>
	.lead {
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
	}
	h1 {
		font-family: var(--sans);
		font-size: var(--t-2xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.sub {
		font-size: var(--t-md);
		color: var(--ink2);
	}
	.seen {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.bad {
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--badbg);
		color: var(--bad);
		font-weight: var(--w-semi);
	}
	.tick {
		width: 88px;
		height: 88px;
		border-radius: var(--r-pill);
		background: var(--okbg);
		color: var(--ok);
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.box {
		margin: 0;
		border-radius: var(--r-sm);
		background: var(--sf2);
		padding: var(--s-2) var(--s-4);
	}
	.box > div {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--s-1) var(--s-4);
		padding: var(--s-3) 0;
	}
	.box > div + div {
		border-top: 1px solid var(--ln);
	}
	dt {
		color: var(--ink2);
	}
	dd {
		margin: 0;
		font-weight: var(--w-semi);
		text-align: right;
	}
	.jobs {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-3);
		justify-content: flex-end;
	}
	.jobs :global(.jc) {
		inline-size: auto;
	}
</style>
