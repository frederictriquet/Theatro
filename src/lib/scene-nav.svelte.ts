// Navigation de scènes partagée — Rédaction + Conducteur
export function createSceneNav<
	A extends { id: string; position: number },
	S extends { id: string; actId: string; position: number }
>(getActs: () => A[], getScenes: () => S[]) {
	function sorted(acts: A[], scenes: S[]): S[] {
		const actPos = Object.fromEntries(acts.map((a) => [a.id, a.position]));
		return [...scenes].sort((a, b) => {
			const d = (actPos[a.actId] ?? 0) - (actPos[b.actId] ?? 0);
			return d !== 0 ? d : a.position - b.position;
		});
	}

	let orderedScenes = $derived.by(() => sorted(getActs(), getScenes()));
	let currentSceneId = $state<string | null>(sorted(getActs(), getScenes())[0]?.id ?? null);
	let currentScene = $derived(getScenes().find((s) => s.id === currentSceneId) ?? null);
	let currentAct = $derived(
		currentScene ? getActs().find((a) => a.id === currentScene!.actId) ?? null : null
	);
	let currentIdx = $derived(orderedScenes.findIndex((s) => s.id === currentSceneId));
	let prevScene = $derived(currentIdx > 0 ? orderedScenes[currentIdx - 1] : null);
	let nextScene = $derived(
		currentIdx < orderedScenes.length - 1 ? orderedScenes[currentIdx + 1] : null
	);

	return {
		get orderedScenes() { return orderedScenes; },
		get currentSceneId() { return currentSceneId; },
		set currentSceneId(v: string | null) { currentSceneId = v; },
		get currentScene() { return currentScene; },
		get currentAct() { return currentAct; },
		get currentIdx() { return currentIdx; },
		get prevScene() { return prevScene; },
		get nextScene() { return nextScene; },
	};
}
