<script lang="ts">
	// "I'll be there" from an email link: the thanks (or the big yes button when a robot fetched the
	// link), the job, and a quiet "Change answer".
	import { serviceName } from '#lib/catalog.js';
	import GoFacts from '#lib/components/go/GoFacts.svelte';
	import GoNotice from '#lib/components/go/GoNotice.svelte';
	import GoPage from '#lib/components/go/GoPage.svelte';
	import { ActionBar, Button } from '#lib/components/ui/index.js';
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

{#if data.state !== 'ok'}
	<GoNotice kind={data.state} current={data.state === 'gone' ? data.words : null} viewer={data.viewer} />
{:else if data.refused}
	<GoNotice title="We couldn't save that" body={data.refused} viewer={data.viewer} />
{:else}
	{@const c = data.card}
	{@const job = c.jobs[0]}
	<GoPage
		viewer={data.viewer}
		done={data.confirmed}
		answered={!!form}
		title={data.confirmed ? `Thanks, ${data.name}` : `Will you be there on ${dayDate(c.date)}?`}
		full={data.confirmed ? undefined : longDate(c.date)}
		lede={data.confirmed
			? `You've said you'll be there on ${longDate(c.date)}. The leaders can see this. Nothing is sent.`
			: `${undone ? "No problem, that's taken back. " : ''}One tap lets the leaders know.`}
	>
		{#if problem}<p class="note-bad" role="alert">{problem}</p>{/if}

		<GoFacts
			jobs={c.jobs}
			rows={job
				? [
						[
							'Service',
							`${c.special && c.note ? c.note : serviceName(job.service, c.date)}${job.time ? `, ${withAmPm(job.time)}` : ''}`
						],
						...(job.arrive ? [['Arrive', withAmPm(job.arrive)] as const] : [])
					]
				: []}
		/>

		{#if data.confirmed}
			<form method="POST" action="?/unconfirm" use:busyEnhance={{ busy }}>
				<Button type="submit" variant="quiet" busy={saving}>Change answer</Button>
			</form>
		{:else}
			<form id="go-yes" method="POST" action="?/confirm" use:busyEnhance={{ busy }}></form>
		{/if}

		<!-- One docked bar: the yes before it is given, then the two ways on. From 1024px it is
		     a plain row under the facts. -->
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
