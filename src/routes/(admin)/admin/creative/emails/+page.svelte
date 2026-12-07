<script lang="ts">
	// Creative email previews: the shoot-week email as one person would get it, then each leader
	// alert that is true now. Nothing is sent. Picking a person is a plain GET form.
	import EmailPreview from '#lib/components/content/EmailPreview.svelte';
	import { Button, Card, Field } from '#lib/components/ui/index.js';
	import { longDate } from '#lib/team.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let person = $state('');
	$effect.pre(() => {
		person = data.person;
	});
</script>

<AdminHeader>
	{#snippet meta()}
		<span class="adm-meta">
			<!-- The lede (admin-nav.ts) already says nothing is sent from here. -->
			{data.on ? 'Creative emails are on.' : 'Creative emails are off.'}
		</span>
	{/snippet}
</AdminHeader>

<Card title="Shoot week" label="Shoot-week email preview">
	{#if !data.shoots}
		<p>No shoot in the week from {longDate(data.from)}, so no email would go.</p>
	{:else if !data.person}
		<p>Nobody on the Creative team could get it yet.</p>
	{:else}
		<form
			method="GET"
			action="/admin/creative/emails"
			style="display: flex; flex-wrap: wrap; gap: var(--s-3); align-items: flex-end"
		>
			<Field
				type="select"
				label="Preview for"
				id="cm-person"
				name="person"
				bind:value={person}
				options={data.people.map((p) => ({ value: p, label: p }))}
			/>
			<Button type="submit" variant="secondary">Show</Button>
		</form>
		{#if data.preview}
			<EmailPreview
				subject={data.preview.subject}
				preheader=""
				html={data.preview.html}
				text={data.preview.text}
				frameTitle="The shoot-week email as {data.person} would see it"
			/>
		{/if}
	{/if}
</Card>

<Card title="Leader alerts" label="Leader alert previews">
	{#each data.alerts as a (a.key)}
		<EmailPreview
			subject={a.subject}
			preheader=""
			html={a.html}
			text={a.text}
			frameTitle={a.subject}
		/>
	{:else}
		<p>Nothing needs an alert just now.</p>
	{/each}
</Card>
