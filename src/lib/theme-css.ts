// Build-time helper (used by vite.config.ts): app.css writes the dark tokens once, as the
// `:root[data-theme='dark']` rule right after the `theme:dark-source` comment. This adds the
// same body again under the device setting, unless the person chose light, so one set of
// values serves both "Dark" and "System on a dark device". Plain CSS, works in every browser.
const SOURCE =
	/\/\* theme:dark-source[\s\S]*?\*\/\s*:root\[data-theme='dark'\]\s*\{([\s\S]*?)\n\}\n/;

export function expandThemeCss(css: string): string {
	const m = SOURCE.exec(css);
	if (!m) return css;
	const media = `\n@media (prefers-color-scheme: dark) {\n\t:root:not([data-theme='light']) {${m[1]}\n\t}\n}\n`;
	return css.slice(0, m.index + m[0].length) + media + css.slice(m.index + m[0].length);
}
