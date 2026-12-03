<script lang="ts">
	// "I can't make it" from an email link: the Sunday, an optional note, and one button that
	// does it. Nothing happens until that button is pressed.
	import CoverPicker from '#lib/components/CoverPicker.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import GoNotice from '#lib/components/go/GoNotice.svelte';
	import GoPage from '#lib/components/go/GoPage.svelte';
	import { Badge, Button, Card, Field } from '#lib/components/ui/index.js';
	import { longDate, withAmPm } from '#lib/team.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const sent = $derived(!!form && 'sent' in form);
	const problem = $derived(form && 'message' in form ? String(form.message) : null);
	const current = $derived(form && 'current' in form ? (form.current as string | null) : null);
	const typed = $derived(form && 'note' in form ? String(form.note ?? '') : '');
	const suggested = $derived(!!form && 'suggested' in form && !!form.suggested);
	let agreed = $state<Record<string, string>>({});
	let sending = $state(false);
</script>

<svelte:head><title>Can't make it · Crestview Media Team</title></svelte:head>

{#if sent}
	{@const coords = data.state === 'ok' ? data.coordinators : ''}
	<GoPage viewer={data.viewer}>
		<Card pad="lg" label="Thanks for telling us">
			<div class="lead">
				<span class="tick" aria-hidden="true"><Icon name="check" size={44} stroke={2.6} /></span>
				<h1>Thanks for telling us</h1>
				<p class="sub">
					{coords || 'The leaders'}
					{coords.includes(' and ') ? 'have' : 'has'} it, with who could cover{suggested
						? ' and who said yes'
						: ''}. Your job that day now shows as needed.
				</p>
			</div>
		</Card>
	</GoPage>
{:else if data.state === 'expired'}
	<GoPage viewer={data.viewer} prompt={false}>
		<GoNotice
			title="This link has run out"
			body="Email links only work for a few days, and for one thing each. Sign in and it's all there."
		/>
	</GoPage>
{:else if data.state === 'gone'}
	<GoPage viewer={data.viewer}>
		<GoNotice
			title="That Sunday has changed"
			body="Here is what the rota says now."
			current={data.words}
		/>
	</GoPage>
{:else}
	{@const c = data.card}
	<GoPage viewer={data.viewer}>
		<Card pad="lg" label="Can't make it">
			<div class="lead">
				<h1>Can't make {longDate(c.date)}?</h1>
				<p class="sub">That's fine. We'll find someone to cover.</p>

				<dl class="box">
					<div>
						<dt>Your job</dt>
						<dd class="jobs">
							{#each c.jobs as j (j.slot)}<Badge tone={j.tone}>{j.role}</Badge>{/each}
						</dd>
					</div>
					{#if c.jobs[0]}
						<div>
							<dt>Service</dt>
							<dd>
								{c.special && c.note ? c.note : c.jobs[0].service}{c.jobs[0].time
									? `, ${withAmPm(c.jobs[0].time)}`
									: ''}
							</dd>
						</div>
					{/if}
				</dl>

				{#if problem}
					<div class="bad" role="alert">
						<p>{problem}</p>
						{#if current}<p class="now">{current}</p>{/if}
					</div>
				{/if}

				<form
					method="POST"
					class="form"
					use:busyEnhance={{ busy: (b) => (sending = b), reset: false }}
				>
					<CoverPicker id="go-cant" jobs={c.jobs} cover={data.cover} bind:agreed />
					<Field
						label="Anything we should know? (optional)"
						id="go-cant-note"
						hint="For example: I could do the 9:00 instead"
					>
						{#snippet children(a)}
							<textarea class="input" name="note" rows="3" maxlength="500" {...a}>{typed}</textarea>
						{/snippet}
					</Field>
					<Button type="submit" size="lg" full busy={sending}>
						Tell the leaders I can't make it
					</Button>
				</form>
				{#if data.backHref}
					<Button variant="quiet" full href={data.backHref}>Go back, I'll be there</Button>
				{/if}
			</div>
		</Card>
	</GoPage>
{/if}

<style>
	.lead,
	.form {
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
	}
	h1 {
		font-family: var(--serif);
		font-size: var(--t-2xl);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
	}
	.sub {
		font-size: var(--t-md);
		color: var(--ink2);
	}
	.bad {
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--badbg);
		color: var(--bad);
		font-weight: var(--w-semi);
	}
	.now {
		margin-top: var(--s-1h);
		font-weight: var(--w-regular);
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
		gap: var(--s-2);
		justify-content: flex-end;
	}
	textarea {
		resize: vertical;
		min-height: 110px;
	}
</style>
