<script lang="ts">
	// The worship switches on Switches (they were on /admin/worship): the AI reader (worship.ai),
	// Planning Center and its service types (worship.planning), "Read every file again" and the
	// files on a date with no service (worship.manage). Only the rows a person may use are in the
	// data, so only those are drawn. The actions answer `done` or `problem`; they are shown here
	// because the page's own `message` belongs to the search switches.
	import { enhance } from '$app/forms';
	import { Button, SettingRow, SettingsGroup } from '#lib/components/ui/index.js';
	import PlanningCenterCard from '#lib/components/team/PlanningCenterCard.svelte';
	import WorshipAiCard from '#lib/components/team/WorshipAiCard.svelte';
	import type { WorshipSwitchesData } from '#lib/worship-files.js';
	import WorshipFilesList from './WorshipFilesList.svelte';

	let {
		worship,
		form
	}: {
		worship: WorshipSwitchesData;
		form?: Record<string, unknown> | null;
	} = $props();
	let busy = $state(false);
</script>

<SettingsGroup
	id="worship"
	title="Worship orders"
	help="How the planner's orders of worship are read. The files themselves are on each service's page, under Files."
	pad="body"
>
	{#if typeof form?.done === 'string'}<p class="adm-saved" role="status">{form.done}</p>{/if}
	{#if typeof form?.problem === 'string'}<p class="adm-problem" role="alert">{form.problem}</p>{/if}
	<div class="stack">
		{#if worship.ai}<WorshipAiCard ai={worship.ai} action="?/worshipAi" />{/if}
		{#if worship.pco}<PlanningCenterCard pco={worship.pco} />{/if}
		{#if worship.manage}
			<form
				method="POST"
				action="?/rereadAll"
				use:enhance={() => {
					busy = true;
					return async ({ update }) => {
						await update({ reset: false });
						busy = false;
					};
				}}
			>
				<SettingRow
					label="Read every file again"
					hint="The last five weeks of files, with the usual reader first and the AI reader when it is on."
				>
					<Button type="submit" variant="secondary" size="sm" {busy}>Read them again</Button>
				</SettingRow>
			</form>
		{/if}
	</div>
</SettingsGroup>

{#if worship.manage}
	<SettingsGroup
		id="worship-nodate"
		title="Files on a date with no service"
		help="A file filed under a date that has no service on it, so no service page shows it. Move it to the right date, or archive it."
		state={worship.manage.noService.length ? String(worship.manage.noService.length) : 'None'}
		pad="body"
	>
		{#if worship.manage.noService.length}
			<WorshipFilesList
				files={worship.manage.noService}
				manage
				targets={worship.manage.targets}
				caption="Files on a date with no service"
			/>
		{:else}
			<p class="adm-meta">Every file from the last five weeks is on a date with a service.</p>
		{/if}
	</SettingsGroup>
{/if}
