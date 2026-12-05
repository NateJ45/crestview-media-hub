<script lang="ts">
	// "Suggest a change" on the booth map: a short note about a box, a line or the map as a whole.
	// It becomes a Feedback item that names the map and the part, so leaders see it in Feedback and
	// on the map editor. It never changes the map; nothing is emailed or pushed.
	import { enhance } from '$app/forms';
	import { Button, Field, Sheet } from '#lib/components/ui/index.js';
	import { boxName, cableWords, type MapLine, type ViewBox } from '#lib/gear-map.js';
	import { MESSAGE_MAX } from '#lib/feedback.js';
	import { toast } from '#lib/toast.svelte.js';

	let {
		open = $bindable(false),
		boxes,
		lines,
		part = $bindable(''),
		problem = null
	}: {
		open?: boolean;
		boxes: ViewBox[];
		lines: MapLine[];
		/** The box or line the note is about; empty is the map as a whole. */
		part?: string;
		problem?: string | null;
	} = $props();

	let message = $state('');
	let busy = $state(false);
	const byId = $derived(new Map(boxes.map((b) => [b.id, b])));
	const nm = (id: string) => {
		const b = byId.get(id);
		return b ? boxName(b) : 'a box';
	};
	const options = $derived([
		{ value: '', label: 'The map as a whole' },
		...boxes.map((b) => ({ value: b.id, label: `Box: ${boxName(b)}` })),
		...lines.map((l) => ({
			value: l.id,
			label: `Cable: ${cableWords(l, nm(l.from), nm(l.to))}`
		}))
	]);
</script>

<Sheet
	bind:open
	title="Suggest a change"
	subtitle="A leader decides. The map does not change until they save it."
	side="right"
>
	<form
		method="post"
		action="?/suggest"
		use:enhance={() => {
			busy = true;
			return async ({ result, update }) => {
				busy = false;
				if (result.type === 'success') {
					toast.show?.({ tone: 'ok', message: 'Thank you. A leader will see it.' });
					message = '';
					open = false;
				}
				await update({ reset: false, invalidateAll: false });
			};
		}}
	>
		<Field label="What is it about?" id="suggest-part" type="select" {options} bind:value={part} />
		<Field
			label="What should change?"
			id="suggest-message"
			name="message"
			type="textarea"
			rows={4}
			maxlength={MESSAGE_MAX}
			placeholder="For example: this cable moved to input 4"
			bind:value={message}
			error={problem ?? undefined}
		/>
		<input type="hidden" name="part" value={part} />
		<Button type="submit" size="lg" full disabled={!message.trim() || busy}>Send suggestion</Button>
	</form>
</Sheet>
