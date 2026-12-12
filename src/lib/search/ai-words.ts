// The four AI switches and the words an admin reads before turning one on. Shared with the
// Setup card, so it holds no server code.
export const AI_FEATURES = ['ocr', 'meaning', 'ask', 'web'] as const;
export type AiFeature = (typeof AI_FEATURES)[number];

export const AI_WORDS: Record<AiFeature, { title: string; says: string; needs: string }> = {
	ocr: {
		title: 'Read words out of pictures and scans',
		says: 'Sends each uploaded picture or scan to Anthropic (Claude) to copy out its words. It may cost money.',
		needs: 'the Claude key'
	},
	meaning: {
		title: 'Search by meaning',
		says: 'Sends the text of guides, checklists and cards, and each search, to Cloudflare Workers AI. It may cost money.',
		needs: 'the Cloudflare AI connection'
	},
	ask: {
		title: 'Ask the hub',
		says: 'Sends the question and the guide passages that match it (plus, for a follow-up, the earlier questions and answers) to Anthropic (Claude), which writes the answer. It may cost money.',
		needs: 'the Claude key'
	},
	web: {
		title: 'Let answers search the web',
		says: 'On by default. The question goes to Anthropic, which searches the web for general explanations and links the pages it used. Nothing else from the hub is sent to the web. Each search costs a little. It only works while Ask the hub is on.',
		needs: 'Ask the hub switched on'
	}
};

export interface AiState {
	feature: AiFeature;
	/** An admin turned it on. */
	wanted: boolean;
	/** The binding or key it needs exists. */
	ready: boolean;
	/** Working now: wanted and ready. */
	on: boolean;
}
