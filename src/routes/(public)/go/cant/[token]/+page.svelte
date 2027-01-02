<script lang="ts">
	// "I can't make it" from an email link: the Sunday, an optional note, and one button that
	// does it. Nothing happens until that button is pressed.
	import { serviceOn } from '#lib/service-words.js';
	import CoverPicker from '#lib/components/CoverPicker.svelte';
	import GoNotice from '#lib/components/go/GoNotice.svelte';
	import GoPage from '#lib/components/go/GoPage.svelte';
	import NoteFold from '#lib/components/team/NoteFold.svelte';
	import SundayEcho from '#lib/components/team/SundayEcho.svelte';
	import { ActionBar, Field } from '#lib/components/ui/index.js';
	import { dayDate, longDate, namesAreMany, withAmPm } from '#lib/team.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const sent = $derived(!!form && 'sent' in form);
	const problem = $derived(form && 'message' in form ? String(form.message) : null);
	const current = $derived(form && 'current' in form ? (form.current as string | null) : null);
	const typed = $derived(form && 'note' in form ? String(form.note ?? '') : '');
	const asked = $derived(form && 'asked' in form ? String(form.asked ?? '') : '');
	const who = $derived(data.state === 'ok' ? data.coordinators : '');
	let agreed = $state<Record<string, string>>({});
	let sending = $state(false);
</script>

<svelte:head><title>Can't make it · Crestview Media &amp; Worship</title></svelte:head>

{#if sent}
	<GoPage
		viewer={data.viewer}
		done
		answered
		title="Thanks for telling us"
		lede="{who || 'The leaders'} {who && !namesAreMany(who)
			? 'has'
			: 'have'} it, with who could cover. {asked} Your job that day now shows as needed."
	/>
{:else if data.state !== 'ok'}
	<GoNotice
		kind={data.state}
		current={data.state === 'gone' ? data.words : null}
		viewer={data.viewer}
	/>
{:else}
	{@const c = data.card}
	<GoPage
		viewer={data.viewer}
		title="Can't make {dayDate(c.date)}?"
		full={longDate(c.date)}
		lede="That's fine. We'll find someone to cover."
	>
		<!-- The same compact row the hub's own sheet shows. -->
		<SundayEcho
			date={c.date}
			service={c.special && c.note
				? c.note
				: c.jobs
						.map((j) => `${serviceOn(j.service, c)}${j.time ? `, ${withAmPm(j.time)}` : ''}`)
						.filter((v, i, a) => a.indexOf(v) === i)
						.join('; ')}
			jobs={c.jobs}
		/>

		{#if problem}
			<div class="note-bad" role="alert">
				<p>{problem}</p>
				{#if current}<p>{current}</p>{/if}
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
						<textarea class="input" name="note" rows="4" maxlength="500" {...a}>{typed}</textarea>
					{/snippet}
				</Field>
			</NoteFold>
		</form>
		<!-- Docked by the thumb on a phone, a plain row from 1024px. The button belongs to
		     the form by id, so it sends without scripts too. -->
		<ActionBar
			desktop="inline"
			note="The leaders get an email with this."
			primary={{ label: 'Tell the leaders', type: 'submit', form: 'go-cant-form', busy: sending }}
			secondary={data.backHref ? { label: 'Keep my Sunday', href: data.backHref } : undefined}
		/>
	</GoPage>
{/if}

<style>
	.form {
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
	}
</style>
