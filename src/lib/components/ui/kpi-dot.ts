/**
 * The one dot rule for `KpiStrip` and `StatTile` (DESIGN.md "KPI strip"): a dot beside a
 * figure's label means "worth a look" and is always amber. Only `warn` and `bad` draw it.
 * `ok`, `neutral`, `info` and `sky` draw nothing: a figure that is fine needs no colour, and
 * green and red are kept for `StatusLamp` and `TrainingChip`. The label carries the meaning.
 */
export type KpiTone = 'neutral' | 'ok' | 'info' | 'sky' | 'warn' | 'bad';

export function kpiDot(tone: KpiTone | undefined): string | null {
	return tone === 'warn' || tone === 'bad' ? 'var(--warn)' : null;
}
