<script lang="ts">
	// "I can't make it" from an email link: the Sunday, an optional note, and one button that
	// does it. Nothing happens until that button is pressed.
	import { serviceOn } from '#lib/service-words.js';
	import { serviceName } from '#lib/catalog.js';
	import CoverPicker from '#lib/components/CoverPicker.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import GoNotice from '#lib/components/go/GoNotice.svelte';
	import GoPage from '#lib/components/go/GoPage.svelte';
	import NoteFold from '#lib/components/team/NoteFold.svelte';
	import SundayEcho from '#lib/components/team/SundayEcho.svelte';
	import { ActionBar, Card, Field } from '#lib/components/ui/index.js';
	import { dayDate, longDate, namesAreMany, withAmPm } from '#lib/team.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const sent = $derived(!!form && 'sent' in form);
	const problem = $derived(form && 'message' in form ? String(form.message) : null);
	const current = $derived(form && 'current' in form ? (form.current as string | null) : null);
	const typed = $derived(form && 'note' in form ? String(form.note ?? '') : '');
	const asked = $derived(form && 'asked' in form ? String(form.asked ?? '') : '');
	let agreed = $state<Record<string, string>>({});
	let sending = $state(false);
</script>

<svelte:head><title>Can't make it · Crestview Media &amp; Worship</title></svelte:head>

{#if sent}
	{@const coords = data.state === 'ok' ? data.coordinators : ''}
	<GoPage viewer={data.viewer}>
		<Card pad="lg" label="Thanks for telling us">
			<div class="lead">
				<span class="tick" aria-hidden="true"><Icon name="check" size={44} stroke={2.6} /></span>
				<h1>Thanks for telling us</h1>
				<p class="sub">
					{coords || 'The leaders'}
					{namesAreMany(coords) ? 'have' : 'has'} it, with who could cover. {asked} Your job that day
					now shows as needed.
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
	<GoPage viewer={data.viewer} prompt={false}>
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
				<h1>
					Can't make {dayDate(c.date)}?<span class="visually-hidden"> ({longDate(c.date)})</span>
				</h1>
				<p class="sub">That's fine. We'll find someone to cover.</p>

				<!-- The same compact row the hub's own sheet shows. -->
				<SundayEcho
					date={c.date}
					service={c.special && c.note
						? c.note
						: c.jobs
								.map(
									(j) => `${serviceOn(j.service, c)}${j.time ? `, ${withAmPm(j.time)}` : ''}`
								)
								.filter((v, i, a) => a.indexOf(v) === i)
								.join('; ')}
					jobs={c.jobs}
				/>

				{#if problem}
					<div class="bad" role="alert">
						<p>{problem}</p>
						{#if current}<p class="now">{current}</p>{/if}
					</div>
				{/if}

				<form
					method="POST"
					id="go-cant-form"
					class="form"
					use:busyEnhance={{ busy: (b) => (sending = b), reset: false }}
				>
					<CoverPicker id="go-cant" jobs={c.jobs} cover={data.cover} bind:agreed />
					<NoteFold open={!!typed}>
						<Field
							label="Anything we should know?"
							id="go-cant-note"
							hint="For example: I could do the 9:00 instead"
						>
							{#snippet children(a)}
								<textarea class="input" name="note" rows="3" maxlength="500" {...a}
									>{typed}</textarea
								>
							{/snippet}
						</Field>
					</NoteFold>
				</form>
				<!-- Docked by the thumb on a phone, a plain row from 1024px. The button belongs to
				     the form by id, so it sends without scripts too. -->
				<ActionBar
					desktop="inline"
					note="The leaders get an email with this."
					primary={{
						label: 'Tell the leaders',
						type: 'submit',
						form: 'go-cant-form',
						busy: sending
					}}
					secondary={data.backHref ? { label: 'Keep my Sunday', href: data.backHref } : undefined}
				/>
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
		font-family: var(--sans);
		font-size: var(--t-2xl);
		font-weight: var(--w-bold);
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
	textarea {
		resize: vertical;
		min-height: 110px;
	}
</style>
