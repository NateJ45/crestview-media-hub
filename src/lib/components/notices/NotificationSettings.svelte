<script lang="ts">
	// Notification settings (DESIGN.md "Personal settings"): a row per kind of notice and a column
	// per way of being told that is switched on for the hub ("In the hub", "This phone"). A switch
	// saves on the press: the whole grid posts, so the action reads every box as before
	// (hub:/push:/email:<group>). A way that is not on yet draws no column; its stored wish rides
	// along hidden, so nothing a person chose earlier is lost. Sits bare in a `SettingsGroup`.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Button, Switch } from '../ui/index.js';
	import { groupCanPush, GROUPS, type NoticeGroup, type NoticePrefs } from '#lib/notices.js';

	// `hide`: rows that are not this person's (flow audit 2026-12-11: cover asks off the AV rota).
	// Their saved choices still post as hidden fields, so saving the others never resets them.
	let {
		prefs,
		pushOn = false,
		hide = []
	}: { prefs: NoticePrefs; pushOn?: boolean; hide?: readonly NoticeGroup[] } = $props();
	const groups = $derived(GROUPS.filter((g) => !hide.includes(g.id)));
	const kept = $derived(GROUPS.filter((g) => hide.includes(g.id)));
	let form = $state<HTMLFormElement>();
	// A press while the last one is still saving is never lost: the grid posts again when it lands.
	let saving = false;
	let again = false;
	function send() {
		if (saving) again = true;
		else form?.requestSubmit();
	}
	function busy(on: boolean) {
		saving = on;
		if (!on && again) {
			again = false;
			form?.requestSubmit();
		}
	}
	let js = $state(false);
	$effect(() => {
		js = true;
	});
	const COLS = $derived([
		{ key: 'hub', label: 'In the hub', live: true },
		{ key: 'push', label: 'This phone', live: pushOn }
	] as const);
	const shown = $derived(COLS.filter((c) => c.live));
</script>

<form
	method="POST"
	action="?/notices"
	bind:this={form}
	use:busyEnhance={{ busy, toast: true, reset: false }}
>
	{#each kept as g (g.id)}
		{#each ['hub', 'email', 'push'] as const as k (k)}
			{#if prefs[g.id][k]}<input type="hidden" name="{k}:{g.id}" value="on" />{/if}
		{/each}
	{/each}
	<table class:one={shown.length === 1}>
		<caption class="visually-hidden">How you are told about each kind of notice</caption>
		<thead>
			<tr>
				<th scope="col"><span class="visually-hidden">Kind of notice</span></th>
				{#each shown as c (c.key)}
					<th scope="col">{c.label}</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each groups as g (g.id)}
				<tr>
					<th scope="row">
						<span class="name">{g.label}</span>
						<span class="hint">{g.hint}</span>
						{#if prefs[g.id].email}<input type="hidden" name="email:{g.id}" value="on" />{/if}
						{#if !pushOn && prefs[g.id].push && groupCanPush(g.id)}
							<input type="hidden" name="push:{g.id}" value="on" />
						{/if}
					</th>
					{#each shown as c (c.key)}
						<td>
							{#if c.key === 'push' && !groupCanPush(g.id)}
								<span class="none">Never sent</span>
							{:else}
								<Switch
									box
									word={shown.length === 1}
									name="{c.key}:{g.id}"
									checked={prefs[g.id][c.key]}
									label="{g.label}, {c.label.toLowerCase()}"
									onchange={send}
								/>
							{/if}
						</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
	{#if !js}
		<div class="nojs"><Button type="submit" variant="secondary">Save</Button></div>
	{/if}
</form>

<style>
	table {
		width: 100%;
		border-collapse: collapse;
	}
	thead th {
		padding: var(--s-3) var(--s-1) 0;
		color: var(--ink3);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		text-align: center;
		vertical-align: bottom;
	}
	/* One way only: the heading would repeat the group's own help, so it is read aloud only. */
	.one thead {
		position: absolute;
		clip-path: inset(50%);
	}
	tbody th {
		padding: var(--s-4) var(--s-3) var(--s-4) var(--card-pad);
		text-align: left;
	}
	.name {
		display: block;
		font-size: var(--t-base);
		font-weight: var(--w-regular);
		line-height: var(--lh-snug);
		color: var(--ink);
	}
	.hint {
		display: block;
		margin-top: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
		line-height: var(--lh-body);
	}
	tbody tr + tr > * {
		border-top: 1px solid var(--ln);
	}
	td {
		width: 1%;
		padding: 0 var(--s-2);
		text-align: center;
		white-space: nowrap;
	}
	td:last-child,
	thead th:last-child {
		padding-right: var(--card-pad);
	}
	.none {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.nojs {
		padding: var(--s-3) var(--card-pad);
		border-top: 1px solid var(--ln);
	}
</style>
