// Label maps that name the rota jobs. Each entry is read from the job catalogue at use time, so a
// job a leader renames shows its new name everywhere the map is used.
import { jobName } from './catalog.js';

/**
 * A label map whose job names follow the catalogue. Each value is the word as code writes it
 * (`ProPresenter`); anything that is not a job ("Not sure yet") comes back unchanged. `builtIn`
 * gives this map's own wording for a job while it keeps its built-in name ("Photos").
 */
export function liveJobNames<K extends string>(
	words: Record<K, string>,
	builtIn: Partial<Record<K, string>> = {}
): Record<K, string> {
	const out = {} as Record<K, string>;
	for (const [key, word] of Object.entries(words) as [K, string][])
		Object.defineProperty(out, key, {
			enumerable: true,
			get: () => {
				const name = jobName(word);
				return (name === word && builtIn[key]) || name;
			}
		});
	return out;
}
