<script lang="ts">
	// Rédaction — [SPEC-6]
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';

	let { data } = $props();

	// ── Navigation de scènes ───────────────────────────────────────
	// Scènes triées par position d'acte puis position de scène
	let orderedScenes = $derived.by(() => {
		const actPos = Object.fromEntries(data.acts.map((a) => [a.id, a.position]));
		return [...data.scenes].sort((a, b) => {
			const d = (actPos[a.actId] ?? 0) - (actPos[b.actId] ?? 0);
			return d !== 0 ? d : a.position - b.position;
		});
	});

	// Valeur initiale calculée hors contexte réactif (évite state_referenced_locally)
	const _initialSceneId = (() => {
		const actPos = Object.fromEntries(data.acts.map((a) => [a.id, a.position]));
		return [...data.scenes].sort((a, b) => {
			const d = (actPos[a.actId] ?? 0) - (actPos[b.actId] ?? 0);
			return d !== 0 ? d : a.position - b.position;
		})[0]?.id ?? null;
	})();

	let currentSceneId = $state<string | null>(_initialSceneId);
	let currentScene = $derived(data.scenes.find((s) => s.id === currentSceneId) ?? null);
	let currentAct = $derived(
		currentScene ? data.acts.find((a) => a.id === currentScene!.actId) ?? null : null
	);
	let currentIdx = $derived(orderedScenes.findIndex((s) => s.id === currentSceneId));
	let prevScene = $derived(currentIdx > 0 ? orderedScenes[currentIdx - 1] : null);
	let nextScene = $derived(
		currentIdx < orderedScenes.length - 1 ? orderedScenes[currentIdx + 1] : null
	);

	// ── Blocs de script ────────────────────────────────────────────
	// IDs ordonnés localement (pour drag & drop sans re-render)
	let localBlockOrder = $state<string[]>([]);

	$effect(() => {
		const sceneId = currentSceneId;
		localBlockOrder = data.blocks
			.filter((b) => b.sceneId === sceneId)
			.sort((a, b) => a.position - b.position)
			.map((b) => b.id);
	});

	let currentBlocks = $derived.by(() =>
		localBlockOrder
			.map((id) => data.blocks.find((b) => b.id === id))
			.filter((b): b is (typeof data.blocks)[0] => b !== undefined)
	);

	// ── Personnages de la scène courante ───────────────────────────
	let sceneCharIds = $derived.by(() =>
		new Set(
			data.sceneChars.filter((sc) => sc.sceneId === currentSceneId).map((sc) => sc.characterId)
		)
	);

	let sceneCharacters = $derived.by(() =>
		data.characters.filter((c) => sceneCharIds.has(c.id))
	);

	// ── Répliques disponibles (non intégrées) pour cette scène ─────
	let importableLines = $derived.by(() =>
		data.lines.filter(
			(l) => l.sceneId === currentSceneId && l.status !== 'Intégrée'
		)
	);

	// ── Scène précédente et suivante (infos pour onglet Structure) ─
	let prevSceneData = $derived(
		prevScene ? data.scenes.find((s) => s.id === prevScene!.id) ?? null : null
	);
	let nextSceneData = $derived(
		nextScene ? data.scenes.find((s) => s.id === nextScene!.id) ?? null : null
	);

	// ── Onglets du panneau info ────────────────────────────────────
	type Tab = 'personnages' | 'repliques' | 'structure' | 'idees' | 'ia';
	let activeTab = $state<Tab>('personnages');

	// ── Split pane ─────────────────────────────────────────────────
	// untrack : capture la valeur initiale sans souscrire aux mises à jour de data
	let splitRatio = $state(untrack(() => data.splitRatio));
	let isDragging = $state(false);
	let containerEl = $state<HTMLElement | undefined>(undefined);

	// ── Mode focus [SPEC-6] ────────────────────────────────────────
	// Expand un seul panneau en plein écran (masque l'autre)
	let focusPanel = $state<'editor' | 'info' | null>(null);

	function startDrag(e: MouseEvent) {
		isDragging = true;
		e.preventDefault();
	}

	function onMouseMove(e: MouseEvent) {
		if (!isDragging || !containerEl) return;
		const rect = containerEl.getBoundingClientRect();
		const ratio = ((e.clientX - rect.left) / rect.width) * 100;
		splitRatio = Math.max(25, Math.min(75, ratio));
	}

	let prefTimer: ReturnType<typeof setTimeout> | null = null;

	function stopDrag() {
		if (!isDragging) return;
		isDragging = false;
		if (prefTimer) clearTimeout(prefTimer);
		prefTimer = setTimeout(() => {
			prefValueInput.value = String(Math.round(splitRatio));
			prefFormEl.requestSubmit();
		}, 800);
	}

	// ── Drag & drop blocs ──────────────────────────────────────────
	let draggingBlockId = $state<string | null>(null);
	let dropBlockId = $state<string | null>(null);

	let reorderFormEl: HTMLFormElement;
	let reorderInput: HTMLInputElement;

	function onBlockDragStart(e: DragEvent, id: string) {
		draggingBlockId = id;
		e.dataTransfer!.effectAllowed = 'move';
		e.stopPropagation();
	}

	function onBlockDragOver(e: DragEvent, id: string) {
		if (id === draggingBlockId) return;
		e.preventDefault();
		e.stopPropagation();
		dropBlockId = id;
	}

	function onBlockDrop(e: DragEvent, targetId: string) {
		e.preventDefault();
		e.stopPropagation();
		if (!draggingBlockId || draggingBlockId === targetId) {
			draggingBlockId = null; dropBlockId = null; return;
		}
		const arr = [...localBlockOrder];
		const from = arr.indexOf(draggingBlockId);
		const to = arr.indexOf(targetId);
		arr.splice(from, 1);
		arr.splice(to, 0, draggingBlockId);
		localBlockOrder = arr;
		draggingBlockId = null; dropBlockId = null;

		reorderInput.value = JSON.stringify(arr.map((id, i) => ({ id, position: i })));
		reorderFormEl.requestSubmit();
	}

	function onBlockDragEnd() { draggingBlockId = null; dropBlockId = null; }

	// ── Formulaires cachés ─────────────────────────────────────────
	let addBlockFormEl: HTMLFormElement;
	let addSceneInput: HTMLInputElement;
	let addTypeInput: HTMLInputElement;

	let deleteFormEl: HTMLFormElement;
	let deleteIdInput: HTMLInputElement;

	let importFormEl: HTMLFormElement;
	let importLineIdInput: HTMLInputElement;
	let importSceneIdInput: HTMLInputElement;

	let prefFormEl: HTMLFormElement;
	let prefValueInput: HTMLInputElement;

	async function addBlock(type: 'line' | 'stage_direction') {
		if (!currentSceneId) return;
		addSceneInput.value = currentSceneId;
		addTypeInput.value = type;
		addBlockFormEl.requestSubmit();
	}

	async function deleteBlock(id: string) {
		// Suppression optimiste
		localBlockOrder = localBlockOrder.filter((bid) => bid !== id);
		deleteIdInput.value = id;
		deleteFormEl.requestSubmit();
	}

	async function importLine(lineId: string) {
		if (!currentSceneId) return;
		importLineIdInput.value = lineId;
		importSceneIdInput.value = currentSceneId;
		importFormEl.requestSubmit();
	}

	// ── Auto-save blocs ────────────────────────────────────────────
	const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();

	function scheduleBlockSave(id: string, formEl: HTMLFormElement) {
		const t = saveTimers.get(id);
		if (t) clearTimeout(t);
		saveTimers.set(id, setTimeout(() => {
			formEl.requestSubmit();
			saveTimers.delete(id);
		}, 1500));
	}

	function immediateBlockSave(id: string, e: Event) {
		const t = saveTimers.get(id);
		if (t) clearTimeout(t);
		saveTimers.delete(id);
		(e.currentTarget as HTMLElement).closest('form')?.requestSubmit();
	}

	// Enhance silencieux (auto-save contenu)
	function silentEnhance() { return async () => {}; }

	// Enhance avec refresh (ajout/suppression/import)
	function refreshEnhance() {
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
		};
	}

	// ── Helpers ────────────────────────────────────────────────────
	function charName(id: string | null) {
		return id ? (data.characters.find((c) => c.id === id)?.name ?? null) : null;
	}

	function actLabel(actId: string) {
		const a = data.acts.find((a) => a.id === actId);
		return a ? `Acte ${a.number}${a.title ? ' — ' + a.title : ''}` : '';
	}

	// ── Assistance IA ─────────────────────────────────────────────
	type AiResult =
		| { format: 'text'; content: string }
		| { format: 'list'; items: { content: string }[] }
		| { format: 'script_blocks'; blocks: { type: string; character?: string; content: string }[] };
	let aiLoading = $state<string | null>(null);
	let aiResult = $state<AiResult | null>(null);
	let aiError = $state<string | null>(null);
	let aiSelectedBlockId = $state<string>('');

	async function callAi(action: string, extra: Record<string, string> = {}) {
		if (!currentSceneId) return;
		aiLoading = action;
		aiResult = null;
		aiError = null;
		try {
			const res = await fetch(`/${data.project.id}/ia`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ action, context: { sceneId: currentSceneId, ...extra } }),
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

	// Insère les blocs IA dans le script via le formulaire addBlock
	async function insertAiBlocks(blocks: { type: string; character?: string; content: string }[]) {
		if (!currentSceneId) return;
		for (const block of blocks) {
			addSceneInput.value = currentSceneId;
			addTypeInput.value = block.type;
			// On ne peut pas pré-remplir le contenu via ce formulaire — les blocs seront vides
			// L'utilisateur les édite après insertion
			addBlockFormEl.requestSubmit();
			// Petite pause pour éviter les collisions de position
			await new Promise((r) => setTimeout(r, 50));
		}
	}
</script>

<svelte:head>
	<title>
		{currentScene
			? `Sc. ${currentScene.number}${currentScene.title ? ' — ' + currentScene.title : ''} — ${data.project.title}`
			: `Rédaction — ${data.project.title}`}
	</title>
</svelte:head>

<svelte:window onmousemove={onMouseMove} onmouseup={stopDrag} />

<!-- ── Formulaires cachés ────────────────────────────────────── -->
<form bind:this={addBlockFormEl} method="POST" action="?/addBlock" style="display:none"
      use:enhance={refreshEnhance}>
	<input bind:this={addSceneInput} type="hidden" name="sceneId" />
	<input bind:this={addTypeInput} type="hidden" name="type" />
</form>
<form bind:this={deleteFormEl} method="POST" action="?/deleteBlock" style="display:none"
      use:enhance={silentEnhance}>
	<input bind:this={deleteIdInput} type="hidden" name="id" />
</form>
<form bind:this={importFormEl} method="POST" action="?/importLine" style="display:none"
      use:enhance={refreshEnhance}>
	<input bind:this={importLineIdInput} type="hidden" name="lineId" />
	<input bind:this={importSceneIdInput} type="hidden" name="sceneId" />
</form>
<form bind:this={reorderFormEl} method="POST" action="?/reorderBlocks" style="display:none"
      use:enhance={silentEnhance}>
	<input bind:this={reorderInput} type="hidden" name="items" />
</form>
<form bind:this={prefFormEl} method="POST" action="?/savePreference" style="display:none"
      use:enhance={silentEnhance}>
	<input bind:this={prefValueInput} type="hidden" name="value" />
</form>

<!-- ── Barre de navigation de scènes ─────────────────────────── -->
<div class="scene-nav">
	<button
		class="nav-arrow"
		disabled={!prevScene}
		onclick={() => (currentSceneId = prevScene?.id ?? currentSceneId)}
		title={prevScene ? `Sc. ${prevScene.number}` : ''}
	>←</button>

	<select
		class="scene-picker"
		onchange={(e) => (currentSceneId = (e.currentTarget as HTMLSelectElement).value)}
	>
		{#if orderedScenes.length === 0}
			<option value="">— Aucune scène —</option>
		{/if}
		{#each data.acts as act}
			{@const actScenes = orderedScenes.filter((s) => s.actId === act.id)}
			{#if actScenes.length > 0}
				<optgroup label="Acte {act.number}{act.title ? ' — ' + act.title : ''}">
					{#each actScenes as scene}
						<option value={scene.id} selected={currentSceneId === scene.id}>
							Scène {scene.number}{scene.title ? ' — ' + scene.title : ''}
						</option>
					{/each}
				</optgroup>
			{/if}
		{/each}
	</select>

	<button
		class="nav-arrow"
		disabled={!nextScene}
		onclick={() => (currentSceneId = nextScene?.id ?? currentSceneId)}
		title={nextScene ? `Sc. ${nextScene.number}` : ''}
	>→</button>

	{#if currentScene && currentAct}
		<span class="scene-indicator">
			{actLabel(currentAct.id)} · Scène {currentScene.number}
			{#if currentScene.title}<span class="scene-indicator-title">— {currentScene.title}</span>{/if}
		</span>
	{/if}
</div>

{#if orderedScenes.length === 0}
	<div class="no-scenes">
		<p>Aucune scène définie. <a href="/{data.project.id}/structure">Créer la structure →</a></p>
	</div>
{:else}
	<!-- ── Split pane ─────────────────────────────────────────────── -->
	<div
		class="redaction-layout {isDragging ? 'is-dragging' : ''} {focusPanel ? 'focus-' + focusPanel : ''}"
		style="--split-left: {splitRatio}%"
		bind:this={containerEl}
	>
		<!-- ── Panneau éditeur de script ──────────────────────────── -->
		<div class="editor-panel">
			<button
				class="panel-focus-btn"
				type="button"
				onclick={() => (focusPanel = focusPanel === 'editor' ? null : 'editor')}
				title={focusPanel === 'editor' ? 'Quitter le mode focus' : 'Mode focus éditeur'}
			>{focusPanel === 'editor' ? '⊙' : '⛶'}</button>
			{#if !currentScene}
				<p class="panel-empty">Sélectionnez une scène.</p>
			{:else}
				<div class="script-editor">
					{#each currentBlocks as block (block.id)}
						<div
							class="script-block script-block--{block.type} {draggingBlockId === block.id ? 'block--dragging' : ''} {dropBlockId === block.id ? 'block--drop-target' : ''}"
							ondragover={(e) => onBlockDragOver(e, block.id)}
							ondrop={(e) => onBlockDrop(e, block.id)}
							role="listitem"
						>
							<span
								class="block-handle"
								draggable="true"
								role="button"
								tabindex="0"
								aria-label="Déplacer le bloc"
								ondragstart={(e) => onBlockDragStart(e, block.id)}
								ondragend={onBlockDragEnd}
							>⠿</span>

							<form
								method="POST"
								action="?/updateBlock"
								class="block-form"
								use:enhance={silentEnhance}
								oninput={(e) => scheduleBlockSave(block.id, e.currentTarget)}
							>
								<input type="hidden" name="id" value={block.id} />

								{#if block.type === 'line'}
									<!-- Sélecteur de personnage -->
									<select
										name="characterId"
										class="char-select"
										onchange={(e) => immediateBlockSave(block.id, e)}
									>
										<option value="">PERSONNAGE</option>
										{#each data.characters as char}
											<option value={char.id} selected={block.characterId === char.id}>
												{char.name.toUpperCase()}
											</option>
										{/each}
									</select>
									<textarea
										name="content"
										class="block-content block-content--line"
										rows="2"
										placeholder="Réplique…"
									>{block.content}</textarea>
								{:else}
									<textarea
										name="content"
										class="block-content block-content--stage-dir"
										rows="1"
										placeholder="(didascalie)"
									>{block.content}</textarea>
								{/if}
							</form>

							<button
								class="block-delete"
								onclick={() => deleteBlock(block.id)}
								title="Supprimer"
								type="button"
							>×</button>
						</div>
					{/each}

					<!-- Boutons d'ajout -->
					<div class="add-block-row">
						<button class="btn-add-block btn-add-block--line" onclick={() => addBlock('line')}>
							+ Réplique
						</button>
						<button class="btn-add-block btn-add-block--dir" onclick={() => addBlock('stage_direction')}>
							+ Didascalie
						</button>
					</div>
				</div>
			{/if}
		</div>

		<!-- ── Diviseur ───────────────────────────────────────────── -->
		<button
			class="panel-divider"
			type="button"
			onmousedown={startDrag}
			aria-label="Redimensionner les panneaux"
		></button>

		<!-- ── Panneau informations ───────────────────────────────── -->
		<div class="info-panel">
			<button
				class="panel-focus-btn"
				type="button"
				onclick={() => (focusPanel = focusPanel === 'info' ? null : 'info')}
				title={focusPanel === 'info' ? 'Quitter le mode focus' : 'Mode focus informations'}
			>{focusPanel === 'info' ? '⊙' : '⛶'}</button>
			<!-- Onglets -->
			<div class="tabs">
				{#each (['personnages', 'repliques', 'structure', 'idees', 'ia'] as Tab[]) as tab}
					<button
						class="tab-btn {activeTab === tab ? 'active' : ''}"
						onclick={() => (activeTab = tab)}
					>
						{#if tab === 'personnages'}Personnages
						{:else if tab === 'repliques'}Répliques
						{:else if tab === 'structure'}Structure
						{:else if tab === 'idees'}Idées
						{:else}<span class="tab-ia-label">✦ IA</span>{/if}
					</button>
				{/each}
			</div>

			<div class="tab-content">
				<!-- ── Onglet Personnages ───────────────────────── -->
				{#if activeTab === 'personnages'}
					{#if sceneCharacters.length === 0}
						<p class="tab-empty">
							Aucun personnage assigné à cette scène.
							{#if currentScene}
								<a href="/{data.project.id}/structure">Assigner →</a>
							{/if}
						</p>
					{:else}
						<div class="char-cards">
							{#each sceneCharacters as char}
								<div class="char-card">
									<div class="char-card-header">
										<a
											href="/{data.project.id}/personnages/{char.id}"
											class="char-card-name"
										>{char.name}</a>
										{#if char.role}
											<span class="char-card-role">{char.role}</span>
										{/if}
									</div>
									{#if char.psychology}
										<p class="char-card-field">
											<span class="field-label">Psychologie</span>
											{char.psychology}
										</p>
									{/if}
									{#if char.desire}
										<p class="char-card-field">
											<span class="field-label">Désir</span>
											{char.desire}
										</p>
									{/if}
									{#if char.need}
										<p class="char-card-field">
											<span class="field-label">Besoin</span>
											{char.need}
										</p>
									{/if}
								</div>
							{/each}
						</div>
					{/if}

				<!-- ── Onglet Répliques ─────────────────────────── -->
				{:else if activeTab === 'repliques'}
					{#if importableLines.length === 0}
						<p class="tab-empty">Aucune réplique assignée à cette scène.</p>
					{:else}
						<p class="tab-hint">Cliquez sur ↓ pour insérer dans le script.</p>
						<div class="import-lines">
							{#each importableLines as line}
								<div class="import-line">
									<div class="import-line-body">
										{#if line.characterId}
											<span class="import-char">{charName(line.characterId)?.toUpperCase()}</span>
										{/if}
										<p class="import-content">{line.content}</p>
									</div>
									<button
										class="btn-import"
										onclick={() => importLine(line.id)}
										title="Insérer dans le script"
										type="button"
									>↓</button>
								</div>
							{/each}
						</div>
					{/if}

				<!-- ── Onglet Structure ─────────────────────────── -->
				{:else if activeTab === 'structure'}
					{#if !currentScene}
						<p class="tab-empty">Aucune scène sélectionnée.</p>
					{:else}
						<div class="structure-info">
							{#if currentScene.dramaticStakes}
								<div class="struct-field">
									<span class="field-label">Enjeu dramatique</span>
									<p>{currentScene.dramaticStakes}</p>
								</div>
							{/if}
							{#if currentScene.summary}
								<div class="struct-field">
									<span class="field-label">Résumé</span>
									<p>{currentScene.summary}</p>
								</div>
							{/if}
							{#if currentAct?.tone}
								<div class="struct-field">
									<span class="field-label">Ton de l'acte</span>
									<p>{currentAct.tone}</p>
								</div>
							{/if}
							{#if prevSceneData}
								<div class="struct-field struct-field--adjacent">
									<span class="field-label">Scène précédente</span>
									<p class="adjacent-title">
										Sc. {prevSceneData.number}{prevSceneData.title ? ' — ' + prevSceneData.title : ''}
									</p>
									{#if prevSceneData.summary}
										<p class="adjacent-summary">{prevSceneData.summary}</p>
									{/if}
								</div>
							{/if}
							{#if nextSceneData}
								<div class="struct-field struct-field--adjacent">
									<span class="field-label">Scène suivante</span>
									<p class="adjacent-title">
										Sc. {nextSceneData.number}{nextSceneData.title ? ' — ' + nextSceneData.title : ''}
									</p>
									{#if nextSceneData.summary}
										<p class="adjacent-summary">{nextSceneData.summary}</p>
									{/if}
								</div>
							{/if}
							{#if !currentScene.dramaticStakes && !currentScene.summary && !currentAct?.tone}
								<p class="tab-empty">
									Aucune information de structure renseignée.
									<a href="/{data.project.id}/structure">Compléter →</a>
								</p>
							{/if}
						</div>
					{/if}

				<!-- ── Onglet Idées ─────────────────────────────── -->
				{:else if activeTab === 'idees'}
					{#if data.ideas.length === 0}
						<p class="tab-empty">Aucune idée de brainstorming.</p>
					{:else}
						<div class="ideas-readonly">
							{#each data.ideas as idea}
								<p class="idea-entry">{idea.content}</p>
							{/each}
						</div>
					{/if}

				<!-- ── Onglet IA ────────────────────────────────── -->
				{:else}
					{#if !data.aiAvailable}
						<p class="tab-empty">IA indisponible (CLI Claude non détectée).</p>
					{:else if !currentScene}
						<p class="tab-empty">Sélectionnez une scène.</p>
					{:else}
						<div class="ai-tab-actions">
							<button class="ai-btn" onclick={() => callAi('rd_continue')} disabled={!!aiLoading}>
								{aiLoading === 'rd_continue' ? '…' : 'Continue ce dialogue'}
							</button>
							<button class="ai-btn" onclick={() => callAi('rd_coherent')} disabled={!!aiLoading}>
								{aiLoading === 'rd_coherent' ? '…' : 'Est-ce cohérent ?'}
							</button>
							<button class="ai-btn" onclick={() => callAi('rd_rhythm')} disabled={!!aiLoading}>
								{aiLoading === 'rd_rhythm' ? '…' : 'Rythme de la scène'}
							</button>
							<button class="ai-btn" onclick={() => callAi('rd_stage_dir')} disabled={!!aiLoading}>
								{aiLoading === 'rd_stage_dir' ? '…' : 'Suggère une didascalie'}
							</button>
						</div>
						<!-- Sélecteur de bloc pour "Réécris réplique" -->
						<div class="ai-context-row ai-tab-context">
							<span class="ai-context-label">Bloc :</span>
							<select class="ai-context-select" bind:value={aiSelectedBlockId}>
								<option value="">— Sélectionner —</option>
								{#each currentBlocks.filter((b) => b.type === 'line') as block}
									<option value={block.id}>
										{charName(block.characterId)?.toUpperCase() ?? 'PERSONNAGE'} : {block.content.slice(0, 40)}{block.content.length > 40 ? '…' : ''}
									</option>
								{/each}
							</select>
							<button class="ai-btn"
								onclick={() => callAi('rd_rewrite', { blockId: aiSelectedBlockId })}
								disabled={!!aiLoading || !aiSelectedBlockId}>
								{aiLoading === 'rd_rewrite' ? '…' : 'Réécris'}
							</button>
						</div>
						{#if aiError}<p class="ai-error" style="margin-top:8px">{aiError}</p>{/if}
						{#if aiResult}
							<div class="ai-result" style="margin-top:10px">
								{#if aiResult.format === 'text'}
									<p class="ai-result-text">{aiResult.content}</p>
								{:else if aiResult.format === 'list'}
									<ul class="ai-result-list">
										{#each aiResult.items as item}
											<li class="ai-result-list-item">
												<span class="ai-result-list-content">{item.content}</span>
											</li>
										{/each}
									</ul>
								{:else if aiResult.format === 'script_blocks'}
									<div class="ai-result-blocks">
										{#each aiResult.blocks as block}
											<div class="ai-result-block ai-result-block--{block.type === 'line' ? 'line' : 'stage-dir'}">
												{#if block.type === 'line' && block.character}
													<span class="ai-result-block-char">{block.character}</span>
												{/if}
												{block.content}
											</div>
										{/each}
									</div>
									<div class="ai-result-blocks-insert">
										<button class="ai-btn" onclick={() => insertAiBlocks(aiResult!.format === 'script_blocks' ? (aiResult as {format:'script_blocks';blocks:{type:string;character?:string;content:string}[]}).blocks : [])}>
											Insérer dans le script
										</button>
									</div>
								{/if}
							</div>
						{/if}
					{/if}
				{/if}
			</div>
		</div>
	</div>
{/if}

<style>
	/* ── Navigation de scènes ───────────────────────────────────── */
	.scene-nav {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 16px;
		padding-bottom: 12px;
		border-bottom: 1px solid var(--border);
	}

	.nav-arrow {
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		color: var(--text);
		cursor: pointer;
		font-size: 14px;
		padding: 4px 10px;
		transition: border-color 0.15s;
	}
	.nav-arrow:hover:not(:disabled) { border-color: var(--accent); }
	.nav-arrow:disabled { opacity: 0.3; cursor: default; }

	.scene-picker {
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		color: var(--text);
		font-family: var(--font-ui);
		font-size: 13px;
		outline: none;
		padding: 5px 10px;
		flex: 1;
		max-width: 320px;
		cursor: pointer;
	}
	.scene-picker:focus { border-color: var(--accent); }
	.scene-picker option, .scene-picker optgroup { background: var(--surface-2); }

	.scene-indicator {
		font-size: 12px;
		color: var(--text-muted);
		white-space: nowrap;
	}
	.scene-indicator-title { font-family: var(--font-lit); }

	/* ── Bouton focus panneau ───────────────────────────────────── */
	.panel-focus-btn {
		background: none;
		border: none;
		color: var(--text-muted);
		cursor: pointer;
		float: right;
		font-size: 13px;
		padding: 0 0 6px 8px;
		transition: color 0.15s;
		line-height: 1;
	}
	.panel-focus-btn:hover { color: var(--text); }

	/* Mode focus : un seul panneau visible [SPEC-6] */
	.redaction-layout.focus-editor .panel-divider,
	.redaction-layout.focus-editor .info-panel { display: none; }
	.redaction-layout.focus-info .panel-divider,
	.redaction-layout.focus-info .editor-panel { display: none; }
	.redaction-layout.focus-editor .editor-panel,
	.redaction-layout.focus-info .info-panel { flex: 1; padding: 0; }

	/* ── Message pas de scènes ──────────────────────────────────── */
	.no-scenes {
		margin-top: 48px;
		text-align: center;
	}
	.no-scenes a { color: var(--accent); }

	/* ── Split pane ─────────────────────────────────────────────── */
	.redaction-layout {
		display: flex;
		height: calc(100vh - 180px);
		min-height: 400px;
		gap: 0;
	}
	.redaction-layout.is-dragging { user-select: none; }

	.editor-panel {
		flex: 0 0 var(--split-left);
		min-width: 0;
		overflow-y: auto;
		padding-right: 16px;
	}

	.panel-divider {
		flex: 0 0 5px;
		background: var(--border);
		cursor: col-resize;
		transition: background 0.15s;
		border-radius: 2px;
	}
	.panel-divider:hover,
	.redaction-layout.is-dragging .panel-divider { background: var(--accent); }

	.info-panel {
		flex: 1;
		min-width: 0;
		overflow-y: auto;
		padding-left: 16px;
	}

	.panel-empty {
		color: var(--text-muted);
		font-size: 14px;
		margin-top: 24px;
	}

	/* ── Éditeur de script ───────────────────────────────────────── */
	.script-editor {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding-bottom: 24px;
	}

	.script-block {
		display: flex;
		align-items: flex-start;
		gap: 6px;
		border-radius: var(--radius);
		padding: 6px 8px;
		transition: background 0.1s, opacity 0.15s, border 0.15s;
		border: 1px solid transparent;
	}
	.script-block:hover { background: var(--surface); }
	.script-block.block--dragging { opacity: 0.4; }
	.script-block.block--drop-target { border-color: var(--accent); }

	.block-handle {
		color: var(--text-muted);
		cursor: grab;
		font-size: 13px;
		opacity: 0.25;
		padding: 4px 2px 0;
		transition: opacity 0.15s;
		user-select: none;
		flex-shrink: 0;
	}
	.script-block:hover .block-handle { opacity: 0.8; }
	.block-handle:active { cursor: grabbing; }

	.block-form {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	/* Sélecteur de personnage (réplique) */
	.char-select {
		background: transparent;
		border: none;
		color: var(--accent);
		cursor: pointer;
		font-family: var(--font-ui);
		font-size: 11px;
		font-weight: 600;
		letter-spacing: 0.08em;
		outline: none;
		padding: 0;
		width: fit-content;
	}
	.char-select option { background: var(--surface-2); color: var(--text); }

	/* Contenu des blocs */
	.block-content {
		background: transparent;
		border: none;
		color: var(--text);
		font-family: var(--font-lit);
		font-size: 1rem;
		line-height: 1.7;
		outline: none;
		padding: 0 0 0 16px;
		resize: none;
		width: 100%;
	}
	.block-content--line { font-family: var(--font-lit); }
	.block-content--stage-dir {
		color: var(--text-muted);
		font-style: italic;
		padding-left: 0;
		text-align: center;
	}
	.block-content::placeholder { color: var(--text-muted); }

	/* Bouton supprimer bloc */
	.block-delete {
		background: none;
		border: none;
		color: var(--text-muted);
		cursor: pointer;
		flex-shrink: 0;
		font-size: 16px;
		line-height: 1;
		opacity: 0;
		padding: 4px;
		transition: opacity 0.15s, color 0.15s;
	}
	.script-block:hover .block-delete { opacity: 0.6; }
	.block-delete:hover { opacity: 1 !important; color: var(--text); }

	/* Boutons d'ajout */
	.add-block-row {
		display: flex;
		gap: 8px;
		margin-top: 12px;
		padding-left: 22px;
	}

	.btn-add-block {
		background: none;
		border: 1px dashed var(--border);
		border-radius: var(--radius);
		cursor: pointer;
		font-family: var(--font-ui);
		font-size: 12px;
		padding: 5px 14px;
		transition: border-color 0.15s, color 0.15s;
	}
	.btn-add-block--line {
		color: var(--text-muted);
	}
	.btn-add-block--line:hover { border-color: var(--accent); color: var(--accent); }
	.btn-add-block--dir {
		color: var(--text-muted);
		font-style: italic;
	}
	.btn-add-block--dir:hover { border-color: var(--text-muted); color: var(--text); }

	/* ── Panneau info — Onglets ──────────────────────────────────── */
	.tabs {
		display: flex;
		border-bottom: 1px solid var(--border);
		margin-bottom: 14px;
		gap: 0;
	}

	.tab-btn {
		background: none;
		border: none;
		border-bottom: 2px solid transparent;
		color: var(--text-muted);
		cursor: pointer;
		font-family: var(--font-ui);
		font-size: 12px;
		margin-bottom: -1px;
		padding: 6px 12px;
		transition: color 0.15s, border-color 0.15s;
	}
	.tab-btn:hover { color: var(--text); }
	.tab-btn.active { color: var(--accent); border-bottom-color: var(--accent); }

	.tab-content {
		overflow-y: auto;
	}

	.tab-empty {
		color: var(--text-muted);
		font-size: 13px;
	}
	.tab-empty a { color: var(--accent); }

	.tab-hint {
		color: var(--text-muted);
		font-size: 11px;
		margin-bottom: 8px;
	}

	/* ── Onglet Personnages ─────────────────────────────────────── */
	.char-cards {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.char-card {
		background: var(--surface-2);
		border-radius: var(--radius);
		padding: 10px 12px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.char-card-header {
		display: flex;
		align-items: baseline;
		gap: 8px;
	}

	.char-card-name {
		font-family: var(--font-lit);
		font-size: 1.05rem;
		color: var(--accent);
	}
	.char-card-name:hover { text-decoration: underline; }

	.char-card-role {
		font-size: 11px;
		color: var(--text-muted);
		font-style: italic;
	}

	.char-card-field {
		font-size: 12px;
		color: var(--text-muted);
		line-height: 1.5;
	}

	.field-label {
		display: inline-block;
		font-size: 10px;
		font-weight: 500;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--text-muted);
		margin-right: 5px;
		opacity: 0.7;
	}

	/* ── Onglet Répliques ───────────────────────────────────────── */
	.import-lines {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.import-line {
		background: var(--surface-2);
		border-radius: var(--radius);
		display: flex;
		align-items: flex-start;
		gap: 8px;
		padding: 8px 10px;
	}

	.import-line-body { flex: 1; }

	.import-char {
		font-size: 10px;
		font-weight: 600;
		letter-spacing: 0.08em;
		color: var(--accent);
		display: block;
		margin-bottom: 2px;
	}

	.import-content {
		font-family: var(--font-lit);
		font-size: 0.9rem;
		line-height: 1.5;
		color: var(--text);
	}

	.btn-import {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		color: var(--text-muted);
		cursor: pointer;
		flex-shrink: 0;
		font-size: 14px;
		padding: 4px 8px;
		transition: border-color 0.15s, color 0.15s;
	}
	.btn-import:hover { border-color: var(--accent); color: var(--accent); }

	/* ── Onglet Structure ───────────────────────────────────────── */
	.structure-info {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.struct-field {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.struct-field p {
		font-size: 13px;
		line-height: 1.6;
		color: var(--text);
	}

	.struct-field--adjacent {
		background: var(--surface-2);
		border-radius: var(--radius);
		padding: 8px 10px;
		opacity: 0.7;
	}

	.adjacent-title {
		font-family: var(--font-lit);
		font-size: 0.95rem !important;
	}
	.adjacent-summary {
		font-size: 12px !important;
		color: var(--text-muted) !important;
	}

	/* ── Onglet IA ─────────────────────────────────────────────── */
	.tab-ia-label { color: var(--accent); }

	.ai-tab-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 5px;
		margin-bottom: 10px;
	}

	.ai-tab-context {
		margin-top: 8px;
		flex-wrap: wrap;
	}
	.ai-tab-context .ai-context-select { max-width: 160px; }

	/* ── Onglet Idées ───────────────────────────────────────────── */
	.ideas-readonly {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.idea-entry {
		background: var(--surface-2);
		border-radius: var(--radius);
		color: var(--text-muted);
		font-size: 13px;
		line-height: 1.6;
		padding: 8px 10px;
	}
</style>
