<script lang="ts">
	// Email previews: the three future "slim" emails for a chosen person, built from the real
	// rota copy. Nothing is sent. The email is shown in a sandboxed iframe (no scripts) so it
	// looks the way a mail app would draw it. Picking a person or an email is a plain GET form
	// and plain links, so it works without JavaScript.
	import { Card, Button } from '#lib/components/ui/index.js';
	import { longDate } from '#lib/team.js';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const kinds = [
		{ key: 'wednesday', label: 'Wednesday' },
		{ key: 'friday', label: 'Friday reminder' },
		{ key: 'monthly', label: 'Monthly update' }
	] as const;
	const href = (kind: string) =>
		`/admin/emails?person=${encodeURIComponent(data.person)}&email=${kind}`;
</script>

<AdminHeader>
	{#snippet actions()}
		<Button
			href="/admin/emails/{data.kind}?person={encodeURIComponent(data.person)}"
			variant="secondary"
			icon="edit"
		>
			Change the words
		</Button>
		<Button href="/admin/emails/history" variant="quiet">Send history</Button>
	{/snippet}
</AdminHeader>

<div class="adm-gap">
	<form class="adm-toolbar bar" method="GET" action="/admin/emails">
		<input type="hidden" name="email" value={data.kind} />
		<label class="who">
			<span>Preview for</span>
			<select name="person" class="input" onchange={(e) => e.currentTarget.form?.requestSubmit()}>
				{#each data.people as p (p)}
					<option value={p} selected={p === data.person}>{p}</option>
				{/each}
			</select>
		</label>
		<Button type="submit" variant="secondary" size="md">Show</Button>
		{#if data.date}
			<span class="adm-meta">Using {longDate(data.date)}</span>
		{/if}
	</form>

	<nav class="adm-toggle kinds" aria-label="Which email">
		{#each kinds as k (k.key)}
			<a href={href(k.key)} aria-current={data.kind === k.key ? 'page' : undefined}>{k.label}</a>
		{/each}
	</nav>

	{#if data.linkNote}
		<p class="adm-meta note" role="note">{data.linkNote}</p>
	{/if}

	{#if !data.date || !data.person}
		<Card label="No Sunday to preview">
			<p class="calm">There is no upcoming Sunday in the rota copy yet.</p>
		</Card>
	{:else if data.noEmail}
		<Card label="No email">
			<p class="calm">{data.noEmail}</p>
		</Card>
	{:else if data.preview}
		<Card title="What {data.person} would see" label="Email preview">
			<dl class="meta">
				<dt>Subject</dt>
				<dd>{data.preview.subject}</dd>
				<dt>Preview text</dt>
				<dd>{data.preview.preheader}</dd>
			</dl>
			<iframe
				class="frame"
				title="The {data.kind} email as {data.person} would see it"
				sandbox=""
				srcdoc={data.preview.html}
			></iframe>
			<h3 class="plain-h">Plain text version</h3>
			<pre class="plain">{data.preview.text}</pre>
		</Card>
	{/if}
</div>

<style>
	.who {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		font-weight: 600;
	}
	.who select {
		min-height: 52px;
		min-width: 0;
	}
	.kinds {
		align-self: flex-start;
		max-width: 100%;
	}
	.kinds a {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 44px;
		padding: 0 var(--s-4);
		border-radius: var(--r-md);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: 600;
		text-decoration: none;
		text-align: center;
		line-height: 1.2;
	}
	.kinds a[aria-current='page'] {
		background: var(--sf);
		color: var(--acc);
		font-weight: 700;
		box-shadow: var(--e-1);
	}
	@media (max-width: 639px) {
		.kinds {
			align-self: stretch;
			display: grid;
			grid-auto-flow: row;
		}
	}
	.note,
	.calm {
		margin: 0;
	}
	.meta {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: var(--s-1) var(--s-4);
		margin: 0 0 var(--s-4);
	}
	.meta dt {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.meta dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.frame {
		display: block;
		width: 100%;
		max-width: 640px;
		height: 720px;
		margin: 0 auto;
		border: 1px solid var(--ln2);
		border-radius: var(--r-md);
		background: #ffffff;
	}
	.plain-h {
		margin: var(--s-6) 0 var(--s-2);
		font-size: var(--t-md);
	}
	.plain {
		margin: 0;
		padding: var(--s-4);
		background: var(--sf2);
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		font: inherit;
		font-size: var(--t-sm);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
</style>
