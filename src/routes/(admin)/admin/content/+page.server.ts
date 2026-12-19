// Website and words: the rows come from the layout (the registry's own, shared with the editors'
// pane) and from `wordsLoad`, which adds the public pages, jobs, social lists and brand lists as rows
// of their own, each under its old page's capability (#lib/server/website-words-route.ts).
import { wordsLoad } from '#lib/server/website-words-route.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => wordsLoad(event);
