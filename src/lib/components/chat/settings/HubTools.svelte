<script lang="ts">
	import { jobName } from '#lib/catalog.js';
	// Chat settings, Hub lines and tools (build C, DESIGN.md "Hub lines and tools"): leaders switch
	// each kind of Hub line on or off, make an incoming webhook for a room (its link is shown ONCE,
	// the hub keeps only a salted hash), revoke one, and add or archive a workflow (a trigger and an
	// action, run by the pull). Every action is checked again on the server (`chat.oversee`).
	import { enhance } from '$app/forms';
	import {
		LINE_KINDS,
		JOB_ROOMS,
		WEEKDAYS,
		WORKFLOW_ACTIONS,
		WORKFLOW_TRIGGERS
	} from '#lib/chat-hub.js';
	import { clock } from '#lib/chat-ui.js';
	import Button from '../../ui/Button.svelte';
	import Field from '../../ui/Field.svelte';
	import SettingRow from '../../ui/SettingRow.svelte';
	import SettingsGroup from '../../ui/SettingsGroup.svelte';
	import Switch from '../../ui/Switch.svelte';

	type Tools = {
		on: boolean;
		kinds: { kind: string; label: string; on: boolean }[];
		hooks: {
			id: string;
			room: string;
			roomLabel: string;
			label: string;
			lastAt: string | null;
			uses: number;
		}[];
		workflows: { id: string; room: string; roomLabel: string; words: string }[];
		rooms: { id: string; label: string }[];
	};
	let {
		tools,
		form = null
	}: {
		tools: Tools;
		form?: { form?: string; problem?: string; done?: string; hookUrl?: string } | null;
	} = $props();

	const says = $derived(form?.form === 'hub' ? form : null);
	const roomOptions = $derived(tools.rooms.map((r) => ({ value: r.id, label: `#${r.label}` })));
	let hookRoom = $state('');
	let hookLabel = $state('');
	let wfRoom = $state('');
	let trigger = $state<string>('weekly');
	let action = $state<string>('post');
	let day = $state('0');
	let time = $state('08:00');
	let team = $state('av');
	let lineKind = $state<string>('worship-order');
	let words = $state('');
	let job = $state('camera');
	const when = $derived(
		trigger === 'weekly' ? `${day}@${time}` : trigger === 'team-join' ? team : lineKind
	);
	const fullUrl = $derived(
		says?.hookUrl && typeof location !== 'undefined'
			? `${location.origin}${says.hookUrl}`
			: (says?.hookUrl ?? '')
	);
	let copied = $state(false);
	async function copy() {
		await navigator.clipboard?.writeText(fullUrl).catch(() => {});
		copied = true;
		setTimeout(() => (copied = false), 2000);
	}
</script>

{#if !tools.on}
	<p class="note">
		Rooms that make themselves are off. Turn them on in Links and checks, under Chat, and the Hub
		starts posting the lines below.
	</p>
{/if}

{#if says?.problem}<p class="say problem" role="alert">{says.problem}</p>{/if}
{#if says?.done && !says.hookUrl}<p class="say" role="status">{says.done}</p>{/if}

<SettingsGroup
	title="What the Hub posts"
	help="Calm lines in the room whose readers can already see that thing. Never pushed to phones and never naming anyone who did not choose to be."
	state="{tools.kinds.filter((k) => k.on).length} of {tools.kinds.length} on"
>
	{#each tools.kinds as k (k.kind)}
		<SettingRow label={k.label} inline>
			<form method="POST" action="?/lineKind" use:enhance>
				<input type="hidden" name="kind" value={k.kind} />
				<Switch checked={k.on} label={k.label} name="on" onValue="1" offValue="0" />
			</form>
		</SettingRow>
	{/each}
</SettingsGroup>

<SettingsGroup
	id="webhooks"
	title="Incoming webhooks"
	help="A private link that lets a service such as Zapier, Make or Planning Center post plain lines into one room. Anyone with the link can post, so keep it safe and revoke it if it leaks."
	state={tools.hooks.length ? `${tools.hooks.length} live` : 'None'}
	pad="body"
>
	{#if says?.hookUrl}
		<div class="once" role="status">
			<p>
				<strong>Copy this link now.</strong> It is shown once; the hub keeps only a scrambled copy.
			</p>
			<code class="url">{fullUrl}</code>
			<p class="hint">
				Send a POST with JSON such as <code>{'{"text": "The stream is up"}'}</code>. Up to 30 lines
				an hour.
			</p>
			<Button variant="secondary" onclick={copy}>{copied ? 'Copied' : 'Copy the link'}</Button>
		</div>
	{/if}
	{#if tools.hooks.length}
		<ul class="list">
			{#each tools.hooks as h (h.id)}
				<li>
					<span class="what">
						<span class="nm">{h.label}</span>
						<span class="meta">
							#{h.roomLabel} · {h.uses}
							{h.uses === 1 ? 'line' : 'lines'}{h.lastAt ? ` · last ${clock(h.lastAt)}` : ''}
						</span>
					</span>
					<form method="POST" action="?/hookRevoke" use:enhance>
						<input type="hidden" name="id" value={h.id} />
						<Button type="submit" variant="secondary" size="sm">Revoke</Button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
	<form class="make" method="POST" action="?/hookCreate" use:enhance>
		<Field
			label="Room"
			id="hk-room"
			name="room"
			type="select"
			options={roomOptions}
			bind:value={hookRoom}
		/>
		<Field
			label="Name"
			id="hk-label"
			name="label"
			bind:value={hookLabel}
			max={40}
			hint="Shown before each line, like Planning Center."
		/>
		<div class="acts"><Button type="submit">Make a webhook</Button></div>
	</form>
</SettingsGroup>

<SettingsGroup
	id="workflows"
	title="Workflows"
	help="Something that starts it, and something the Hub does. Run by the hub every few minutes. Nothing is emailed."
	state={tools.workflows.length ? `${tools.workflows.length} on` : 'None'}
	pad="body"
>
	{#if tools.workflows.length}
		<ul class="list">
			{#each tools.workflows as w (w.id)}
				<li>
					<span class="what">
						<span class="nm">{w.words}</span>
						<span class="meta">In #{w.roomLabel}</span>
					</span>
					<form method="POST" action="?/workflowArchive" use:enhance>
						<input type="hidden" name="id" value={w.id} />
						<Button type="submit" variant="secondary" size="sm">Archive</Button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
	<form class="make" method="POST" action="?/workflowCreate" use:enhance>
		<Field
			label="Room"
			id="wf-room"
			name="room"
			type="select"
			options={roomOptions}
			bind:value={wfRoom}
		/>
		<Field
			label="Starts when"
			id="wf-trigger"
			name="trigger"
			type="select"
			options={WORKFLOW_TRIGGERS.map((t) => ({ value: t.key, label: t.label }))}
			bind:value={trigger}
		/>
		{#if trigger === 'weekly'}
			<div class="pair">
				<Field
					label="Day"
					id="wf-day"
					type="select"
					options={WEEKDAYS.map((d, i) => ({ value: String(i), label: d }))}
					bind:value={day}
				/>
				<Field label="Time" id="wf-time" type="time" bind:value={time} />
			</div>
		{:else if trigger === 'team-join'}
			<Field
				label="Team"
				id="wf-team"
				type="select"
				options={[
					{ value: 'av', label: 'AV' },
					{ value: 'creative', label: 'Creative' },
					{ value: 'worship', label: 'Worship' }
				]}
				bind:value={team}
			/>
		{:else}
			<Field
				label="Kind of line"
				id="wf-kind"
				type="select"
				options={LINE_KINDS.filter((k) => k.kind !== 'workflow').map((k) => ({
					value: k.kind,
					label: k.label
				}))}
				bind:value={lineKind}
			/>
		{/if}
		<input type="hidden" name="when" value={when} />
		<Field
			label="Then"
			id="wf-action"
			name="action"
			type="select"
			options={WORKFLOW_ACTIONS.map((a) => ({ value: a.key, label: a.label }))}
			bind:value={action}
		/>
		{#if action === 'checklist'}
			<Field
				label="Job"
				id="wf-job"
				name="words"
				type="select"
				options={JOB_ROOMS.map((j) => ({ value: j.key, label: jobName(j.job) }))}
				bind:value={job}
			/>
		{:else}
			<Field label="Words to post" id="wf-words" name="words" bind:value={words} max={280} />
		{/if}
		<div class="acts"><Button type="submit">Save the workflow</Button></div>
	</form>
</SettingsGroup>

<style>
	.note,
	.hint {
		margin: 0 0 var(--s-3);
		max-width: var(--measure-form);
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
	.say {
		margin: 0 0 var(--s-3);
		color: var(--ink);
		font-size: var(--t-sm);
	}
	.problem {
		font-weight: var(--w-semi);
	}
	.once {
		display: grid;
		gap: var(--s-2);
		margin-bottom: var(--s-4);
		padding: var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf2);
	}
	.once p {
		margin: 0;
		font-size: var(--t-sm);
	}
	.url {
		overflow-wrap: anywhere;
		font-size: var(--t-sm);
	}
	.list {
		display: grid;
		gap: var(--s-2);
		margin: 0 0 var(--s-4);
		padding: 0;
		list-style: none;
	}
	.list li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--row-list);
		border-bottom: 1px solid var(--ln);
	}
	.what {
		display: grid;
		min-width: 0;
	}
	.nm {
		color: var(--ink);
		font-size: var(--t-base);
		overflow-wrap: anywhere;
	}
	.meta {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.make {
		display: grid;
		gap: var(--s-3);
		max-width: var(--measure-form);
	}
	.pair {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
		gap: var(--s-3);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
</style>
