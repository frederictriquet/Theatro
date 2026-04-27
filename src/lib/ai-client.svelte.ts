// Caller IA partagé — [SPEC-8]
import type { AiResult } from '$lib/types';

export function createAiCaller(projectId: string) {
	let aiLoading = $state<string | null>(null);
	let aiResult = $state<AiResult | null>(null);
	let aiError = $state<string | null>(null);

	async function callAi(action: string, context: Record<string, string> = {}) {
		aiLoading = action;
		aiResult = null;
		aiError = null;
		try {
			const res = await fetch(`/${projectId}/ia`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ action, context }),
				signal: AbortSignal.timeout(30_000),
			});
			if (!res.ok) { aiError = await res.text(); return; }
			const json = await res.json();
			aiResult = json.result;
		} catch (e) {
			aiError = e instanceof Error ? e.message : 'Erreur réseau';
		} finally {
			aiLoading = null;
		}
	}

	return {
		get aiLoading() { return aiLoading; },
		get aiResult() { return aiResult; },
		get aiError() { return aiError; },
		callAi,
	};
}
