<script lang="ts">
	// The frame's To-dos and Chat side panels (DESIGN.md "The right rail"), drawn once in AppShell.
	// The shared Sheet: from 1024px it slides in at the right over the page, on a phone it fills the
	// screen. Escape or Close shuts it and focus goes back to the button. Each has its full page in
	// the footer. The bodies are fetched when a panel is first opened, so the frame stays small.
	import { afterNavigate, invalidate } from '$app/navigation';
	import { Button, Sheet, Skeleton, Streamed } from '../ui/index.js';
	import { roomHref, type PanelRoom } from '#lib/chat-ui.js';
	import { framePanels } from '#lib/frame-panels.svelte.js';

	let room = $state<PanelRoom | null>(null);
	// Each body's code, fetched on the first opening; "Try again" asks for it once more.
	const todosBody = () => import('./TodosPanel.svelte');
	const chatBody = () => import('./ChatPanel.svelte');
	let todos = $state.raw<ReturnType<typeof todosBody> | null>(null);
	let chat = $state.raw<ReturnType<typeof chatBody> | null>(null);
	$effect(() => {
		if (framePanels.open === 'todos') todos ??= todosBody();
		if (framePanels.open === 'chat') chat ??= chatBody();
	});
	let read = false;
	$effect(() => {
		if (room) read = true;
	});

	afterNavigate(() => (framePanels.open = null));

	// A conversation read in the panel: the frame's unread number catches up once it is shut.
	$effect(() => {
		if (framePanels.open === 'chat') return;
		room = null;
		if (!read) return;
		read = false;
		void invalidate('hub:notices');
	});
</script>

{#snippet todosFoot()}
	<Button href="/my/todos" variant="secondary" iconEnd="chevron">Open all to-dos</Button>
{/snippet}
{#snippet chatFoot()}
	<Button href={room ? roomHref(room.id) : '/my/chat'} variant="secondary" iconEnd="chevron">
		Open in Chat
	</Button>
{/snippet}
{#snippet late()}<Skeleton variant="rows" lines={5} delay={0} label="Opening" />{/snippet}

<Sheet
	bind:open={() => framePanels.open === 'todos', (v) => (framePanels.open = v ? 'todos' : null)}
	title="To-dos"
	side="right"
	size="full"
	veil="light"
	footer={todosFoot}
>
	{#if framePanels.open === 'todos' && todos}
		<Streamed
			value={todos}
			words="This did not open. Check your connection."
			retry={() => (todos = todosBody())}
			outline={late}
		>
			{#snippet children(m)}<m.default />{/snippet}
		</Streamed>
	{/if}
</Sheet>

<Sheet
	bind:open={() => framePanels.open === 'chat', (v) => (framePanels.open = v ? 'chat' : null)}
	title={room?.label ?? 'Chat'}
	side="right"
	size="full"
	veil="light"
	footer={chatFoot}
>
	{#if framePanels.open === 'chat' && chat}
		<Streamed
			value={chat}
			words="This did not open. Check your connection."
			retry={() => (chat = chatBody())}
			outline={late}
		>
			{#snippet children(m)}<m.default bind:room />{/snippet}
		</Streamed>
	{/if}
</Sheet>
