<script lang="ts">
	// The emails view of /admin/emails: the three future "slim" emails (a Show menu) for a chosen
	// person, built from the real rota copy. Nothing is sent. "Change the words" is the page's one
	// action. Picking a person is a plain GET form (the Show button), so it works without
	// JavaScript. Below 640px the full preview (a dozen screens of email) folds behind "Show the
	// preview" (flow audit 2026-12-11, package 3).
	import { goto } from '$app/navigation';
	import { AutoGrid, Button, Card, Field, ListRow, PhoneFold } from '#lib/components/ui/index.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import ContentList from '#lib/components/content/ContentList.svelte';
	import EmailPreview from '#lib/components/content/EmailPreview.svelte';
	import type { EmailsView } from '#lib/emails-views.js';
	import { longDate } from '#lib/team.js';
	import ShowMenu from './ShowMenu.svelte';
	import type { PreviewsData } from './types.js';

	let {
		data,
		form
	}: {
		data: PreviewsData;
		form?: { extra?: string; share?: string; test?: string } | null;
	} = $props();
	let saving = $state(false);
	const saveBusy = (v: boolean) => (saving = v);
	let invite = $state({ on: true, heading: '', line: '', button: '' });
	$effect.pre(() => {
		invite = { ...data.share };
	});
	let testing = $state(false);
	const testBusy = (v: boolean) => (testing = v);

	const kinds = [
		{ value: 'wednesday', label: 'Wednesday' },
		{ value: 'friday', label: 'Friday reminder' },
		{ value: 'monthly', label: 'Monthly update' }
	];
	let kind = $state('wednesday');
	$effect.pre(() => {
		kind = data.kind;
	});
	let person = $state('');
	$effect.pre(() => {
		person = data.person;
	});
	const status = $derived(
		data.date
			? `Previews only, nothing is sent. Using ${longDate(data.date)}.`
			: 'Previews only, nothing is sent.'
	);
	const views = $derived(data.views as readonly EmailsView[]);
</script>

<ContentList
	{status}
	views={kinds}
	bind:view={kind}
	onview={(k) => goto(`/admin/emails?person=${encodeURIComponent(data.person)}&email=${k}`)}
	viewLegend="Which email"
>
	{#snippet primary()}
		<Button href="/admin/emails/{data.kind}?person={encodeURIComponent(data.person)}" icon="edit">
			Change the words
		</Button>
	{/snippet}
	{#snippet start()}
		<form
			method="GET"
			action="/admin/emails"
			style="display: flex; gap: var(--s-3); align-items: flex-end"
		>
			<Field
				type="select"
				label="Preview for"
				id="em-person"
				name="person"
				bind:value={person}
				options={data.people.map((p) => ({ value: p, label: p }))}
			/>
			<Button type="submit" name="email" value={data.kind} variant="secondary">Show</Button>
		</form>
	{/snippet}
	{#snippet before()}
		<div class="cluster"><ShowMenu view="emails" {views} /></div>
		{#if data.mayManage}
			<!-- Every email the hub sends, a card to each group: its own controls open from its row. -->
			<AutoGrid min="18rem" gap="var(--gutter)" align="start">
				{#each [...new Set(data.emails.map((e) => e.group))] as group (group)}
					<Card title={group} label="{group} emails">
						<ul class="ui-list">
							{#each data.emails.filter((e) => e.group === group) as e (e.key)}
								<ListRow href="/admin/emails/{e.key}" title={e.label} meta={e.state} />
							{/each}
						</ul>
					</Card>
				{/each}
			</AutoGrid>
			<Card title="Month summary: extra addresses" label="Extra addresses">
				<p class="measure">
					Anyone here gets the month ahead on the 1st, with no names. One address a line.
				</p>
				<form method="POST" action="?/extra" class="stack" use:busyEnhance>
					<Field
						type="textarea"
						label="Addresses"
						id="extra-a"
						name="addresses"
						value={data.extra.join('\n')}
					/>
					<div class="cluster">
						<Button type="submit" variant="secondary">Save</Button>
						{#if form?.extra}<p role="status">{form.extra}</p>{/if}
					</div>
				</form>
			</Card>
			<Card title="Invite a friend" label="Invite block">
				<p class="measure">
					Sits at the foot of team emails with a link to Try a Sunday. Never in sign-in, enquiry or
					leaders' alerts.
				</p>
				<form method="POST" action="?/share" class="stack" use:busyEnhance={{ busy: saveBusy }}>
					<label class="cluster">
						<input type="checkbox" name="on" value="1" bind:checked={invite.on} />
						Show it in team emails
					</label>
					<Field label="Heading" id="inv-h" name="heading" bind:value={invite.heading} />
					<Field type="textarea" label="Line" id="inv-l" name="line" bind:value={invite.line} />
					<Field label="Button words" id="inv-b" name="button" bind:value={invite.button} />
					<div class="cluster">
						<Button type="submit" variant="secondary" busy={saving}>Save</Button>
						{#if form?.share}<p role="status">{form.share}</p>{/if}
					</div>
				</form>
			</Card>
		{/if}
		{#if data.linkNote}<p class="measure" role="note">{data.linkNote}</p>{/if}
		<!-- Every hub email with placeholder words, to the signed-in leader's own address only. -->
		<form method="POST" action="?/test" class="cluster" use:busyEnhance={{ busy: testBusy }}>
			<Button type="submit" variant="quiet" icon="mail" busy={testing}>
				Send me a test of each email
			</Button>
			{#if form?.test}<p class="measure" role="status">{form.test}</p>{/if}
		</form>
	{/snippet}
	{#snippet grid()}
		{#if !data.date || !data.person}
			<Card label="No Sunday to preview">
				<p>There is no upcoming Sunday in the rota copy yet.</p>
			</Card>
		{:else if data.noEmail}
			<Card label="No email"><p>{data.noEmail}</p></Card>
		{:else if data.preview}
			<PhoneFold id="em-preview" show="Show the preview" hide="Hide the preview">
				<Card title="What {data.person} would see" label="Email preview">
					<EmailPreview
						subject={data.preview.subject}
						preheader={data.preview.preheader}
						html={data.preview.html}
						text={data.preview.text}
						frameTitle="The {data.kind} email as {data.person} would see it"
					/>
				</Card>
			</PhoneFold>
		{/if}
	{/snippet}
</ContentList>
