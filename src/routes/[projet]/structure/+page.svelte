<script lang="ts">
	// Structure — Actes & Scènes [SPEC-4]
	import { enhance } from '$app/forms';
	import { invalidate } from '$app/navigation';

	let { data } = $props();

	// ── État d'affichage ───────────────────────────────────────────
	let viewDetailed = $state(false);
	let expandedSceneId = $state<string | null>(null);

	// ── Copies locales pour l'aperçu drag & drop ───────────────────
	let localActs = $state<typeof data.acts>([]);
	let localScenes = $state<typeof data.scenes>([]);

	$effect(() => {
		localActs = [...data.acts];
		localScenes = [...data.scenes];
	});

	function scenesForAct(actId: string) {
		return localScenes
			.filter((s) => s.actId === actId)
			.sort((a, b) => a.position - b.position);
	}

	function sceneHasChar(sceneId: string, charId: string) {
		return data.sceneChars.some((sc) => sc.sceneId === sceneId && sc.characterId === charId);
	}

	function charsForScene(sceneId: string) {
		return data.sceneChars.filter((sc) => sc.sceneId === sceneId);
	}

	// ── Drag & drop — Actes ────────────────────────────────────────
	let draggingActId = $state<string | null>(null);
	let dropActId = $state<string | null>(null);

	let reorderActsFormEl: HTMLFormElement;
	let reorderActsInput: HTMLInputElement;

	function onActDragStart(e: DragEvent, actId: string) {
		draggingActId = actId;
		e.dataTransfer!.effectAllowed = 'move';
	}

	function onActDragOver(e: DragEvent, actId: string) {
		if (actId === draggingActId) return;
		e.preventDefault();
		dropActId = actId;
	}

	function onActDrop(e: DragEvent, targetActId: string) {
		e.preventDefault();
		if (!draggingActId || draggingActId === targetActId) {
			draggingActId = null;
			dropActId = null;
			return;
		}
		const arr = [...localActs];
		const from = arr.findIndex((a) => a.id === draggingActId);
		const to = arr.findIndex((a) => a.id === targetActId);
		const [moved] = arr.splice(from, 1);
		arr.splice(to, 0, moved);
		localActs = arr;
		draggingActId = null;
		dropActId = null;
		reorderActsInput.value = JSON.stringify(arr.map((a) => a.id));
		reorderActsFormEl.requestSubmit();
	}

	function onActDragEnd() {
		draggingActId = null;
		dropActId = null;
	}

	// ── Drag & drop — Scènes ───────────────────────────────────────
	let draggingSceneId = $state<string | null>(null);
	let dropSceneId = $state<string | null>(null);

	let reorderScenesFormEl: HTMLFormElement;
	let reorderScenesInput: HTMLInputElement;

	function onSceneDragStart(e: DragEvent, sceneId: string) {
		draggingSceneId = sceneId;
		e.dataTransfer!.effectAllowed = 'move';
		e.stopPropagation();
	}

	function onSceneDragOver(e: DragEvent, sceneId: string) {
		if (sceneId === draggingSceneId) return;
		e.preventDefault();
		e.stopPropagation();
		dropSceneId = sceneId;
	}

	function onSceneDrop(e: DragEvent, targetSceneId: string, targetActId: string) {
		e.preventDefault();
		e.stopPropagation();
		if (!draggingSceneId || draggingSceneId === targetSceneId) {
			draggingSceneId = null;
			dropSceneId = null;
			return;
		}
		const arr = [...localScenes];
		const from = arr.findIndex((s) => s.id === draggingSceneId);
		const to = arr.findIndex((s) => s.id === targetSceneId);
		// Modifier l'acte si déplacement inter-acte
		const movedCopy = { ...arr[from], actId: targetActId };
		arr.splice(from, 1);
		arr.splice(to, 0, movedCopy);
		localScenes = arr;
		draggingSceneId = null;
		dropSceneId = null;

		// Recalculer numéros et positions par acte
		const groups: Record<string, typeof arr> = {};
		for (const s of arr) {
			if (!groups[s.actId]) groups[s.actId] = [];
			groups[s.actId].push(s);
		}
		const items = Object.values(groups).flatMap((grp) =>
			grp.map((s, i) => ({ id: s.id, actId: s.actId, position: i, number: i + 1 }))
		);
		reorderScenesInput.value = JSON.stringify(items);
		reorderScenesFormEl.requestSubmit();
	}

	function onSceneDragEnd() {
		draggingSceneId = null;
		dropSceneId = null;
	}

	// ── Auto-save debounced ────────────────────────────────────────
	const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();

	function scheduleSave(id: string, formEl: HTMLFormElement) {
		const t = saveTimers.get(id);
		if (t) clearTimeout(t);
		saveTimers.set(id, setTimeout(() => { formEl.requestSubmit(); saveTimers.delete(id); }, 1500));
	}

	// Enhance silencieux : pas d'update() ni d'invalidate() → pas de re-render → focus conservé
	function silentEnhance() {
		return async () => {};
	}

	function refreshEnhance() {
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			await invalidate('app:structure');
		};
	}

	// ── Statuts de scène ───────────────────────────────────────────
	const SCENE_STATUSES = ['Idée', 'Esquissée', 'Développée', 'Finalisée'] as const;

	function statusSlug(status: string) {
		return status.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '-');
	}

	// ── Assistance IA ─────────────────────────────────────────────
	type AiResult =
		| { format: 'text'; content: string }
		| { format: 'list'; items: { content: string }[] }
		| { format: 'script_blocks'; blocks: { type: string; character?: string; content: string }[] };

	let aiPanel = $state(false);
	let aiLoading = $state<string | null>(null);
	let aiResult = $state<AiResult | null>(null);
	let aiError = $state<string | null>(null);
	let aiSelectedSceneId = $state<string>('');

	async function callAi(action: string, context: Record<string, string> = {}) {
		aiLoading = action;
		aiResult = null;
		aiError = null;
		try {
			const res = await fetch(`/${data.project.id}/ia`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ action, context }),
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
</script>

<svelte:head>
	<title>Structure — {data.project.title}</title>
</svelte:head>

<!-- Formulaires cachés pour le réordonnement (pas de HTML form imbriqué) -->
<form
	bind:this={reorderActsFormEl}
	method="POST"
	action="?/reorderActs"
	style="display:none"
	use:enhance={refreshEnhance}
>
	<input bind:this={reorderActsInput} type="hidden" name="ids" />
</form>
<form
	bind:this={reorderScenesFormEl}
	method="POST"
	action="?/reorderScenes"
	style="display:none"
	use:enhance={refreshEnhance}
>
	<input bind:this={reorderScenesInput} type="hidden" name="items" />
</form>

<!-- En-tête -->
<div class="structure-header">
	<h1>Structure</h1>
	<div class="header-actions">
		<button
			class="btn-ghost btn-sm view-toggle"
			onclick={() => (viewDetailed = !viewDetailed)}
		>
			{viewDetailed ? 'Vue condensée' : 'Vue détaillée'}
		</button>
		<form method="POST" action="?/createAct" use:enhance={refreshEnhance}>
			<button type="submit" class="btn-primary">+ Nouvel acte</button>
		</form>
	</div>
</div>

{#if localActs.length === 0}
	<p class="empty-state">Aucun acte. Créez-en un pour commencer.</p>
{/if}

<!-- Liste des actes -->
{#each localActs as act, actIdx (act.id)}
	<div
		class="act-block {draggingActId === act.id ? 'act--dragging' : ''} {dropActId === act.id ? 'act--drop-target' : ''}"
		ondragover={(e) => onActDragOver(e, act.id)}
		ondrop={(e) => onActDrop(e, act.id)}
		role="listitem"
	>
		<!-- En-tête de l'acte -->
		<div class="act-header">
			<!-- Poignée de drag -->
			<span
				class="drag-handle"
				draggable="true"
				role="button"
				tabindex="0"
				aria-label="Déplacer l'acte"
				ondragstart={(e) => onActDragStart(e, act.id)}
				ondragend={onActDragEnd}
			>⠿</span>

			<span class="act-label">Acte {actIdx + 1}</span>

			<!-- Formulaire de mise à jour de l'acte -->
			<form
				method="POST"
				action="?/updateAct"
				class="act-edit-form"
				use:enhance={silentEnhance}
				oninput={(e) => scheduleSave(act.id, e.currentTarget)}
			>
				<input type="hidden" name="id" value={act.id} />
				<input
					name="title"
					class="act-title-input"
					value={act.title ?? ''}
					placeholder="Titre de l'acte"
				/>
			</form>

			<!-- Formulaire de suppression -->
			<form method="POST" action="?/deleteAct" use:enhance={refreshEnhance}>
				<input type="hidden" name="id" value={act.id} />
				<button type="submit" class="btn-icon" title="Supprimer l'acte">×</button>
			</form>
		</div>

		<!-- Champs détaillés de l'acte (mode détaillé uniquement) -->
		{#if viewDetailed}
			<form
				method="POST"
				action="?/updateAct"
				class="act-detail-form"
				use:enhance={silentEnhance}
				oninput={(e) => scheduleSave(act.id + '-detail', e.currentTarget)}
			>
				<input type="hidden" name="id" value={act.id} />
				<!-- Copier aussi le titre pour ne pas l'écraser avec une valeur vide -->
				<input type="hidden" name="title" value={act.title ?? ''} />
				<div class="act-detail-fields">
					<div class="field">
						<label for="act-desc-{act.id}">Description</label>
						<textarea
							id="act-desc-{act.id}"
							name="description"
							class="textarea"
							rows="2"
							placeholder="Enjeu dramatique de l'acte…">{act.description ?? ''}</textarea>
					</div>
					<div class="field">
						<label for="act-tone-{act.id}">Ton dominant</label>
						<input
							id="act-tone-{act.id}"
							name="tone"
							class="input"
							value={act.tone ?? ''}
							placeholder="Tendu, comique, mélancolique…"
						/>
					</div>
				</div>
			</form>
		{/if}

		<!-- Liste des scènes de l'acte -->
		<div class="scenes-list">
			{#each scenesForAct(act.id) as scene, sceneIdx (scene.id)}
				<div
					class="scene-card {expandedSceneId === scene.id ? 'scene--expanded' : ''} {draggingSceneId === scene.id ? 'scene--dragging' : ''} {dropSceneId === scene.id ? 'scene--drop-target' : ''}"
					ondragover={(e) => onSceneDragOver(e, scene.id)}
					ondrop={(e) => onSceneDrop(e, scene.id, act.id)}
					role="listitem"
				>
					<!-- En-tête de la scène -->
					<div class="scene-header">
						<span
							class="drag-handle drag-handle--sm"
							draggable="true"
							role="button"
							tabindex="0"
							aria-label="Déplacer la scène"
							ondragstart={(e) => onSceneDragStart(e, scene.id)}
							ondragend={onSceneDragEnd}
						>⠿</span>

						<span class="scene-label">Sc. {sceneIdx + 1}</span>

						<!-- Formulaire de mise à jour de la scène -->
						<form
							method="POST"
							action="?/updateScene"
							class="scene-edit-form"
							use:enhance={silentEnhance}
							oninput={(e) => scheduleSave(scene.id, e.currentTarget)}
						>
							<input type="hidden" name="id" value={scene.id} />
							<input
								name="title"
								class="scene-title-input"
								value={scene.title ?? ''}
								placeholder="Titre de la scène"
							/>
							<!-- Statut (soumission immédiate) -->
							<select
								name="status"
								class="status-select status-select--{statusSlug(scene.status)}"
								onchange={(e) => {
									const t = saveTimers.get(scene.id);
									if (t) clearTimeout(t);
									saveTimers.delete(scene.id);
									(e.currentTarget as HTMLSelectElement).form?.requestSubmit();
								}}
							>
								{#each SCENE_STATUSES as s}
									<option value={s} selected={scene.status === s}>{s}</option>
								{/each}
							</select>

							<!-- Champs détaillés (mode détaillé ou scène ouverte) -->
							{#if viewDetailed || expandedSceneId === scene.id}
								<div class="scene-detail-fields">
									<div class="scene-detail-row">
										<div class="field">
											<label for="loc-{scene.id}">Lieu</label>
											<input
												id="loc-{scene.id}"
												name="location"
												class="input"
												value={scene.location ?? ''}
												placeholder="Décor, endroit…"
											/>
										</div>
										<div class="field">
											<label for="time-{scene.id}">Temps</label>
											<input
												id="time-{scene.id}"
												name="timeOfDay"
												class="input"
												value={scene.timeOfDay ?? ''}
												placeholder="Jour, nuit, aube…"
											/>
										</div>
									</div>
									<div class="field">
										<label for="sum-{scene.id}">Résumé de l'action</label>
										<textarea
											id="sum-{scene.id}"
											name="summary"
											class="textarea"
											rows="2"
											placeholder="Ce qui se passe dans cette scène…">{scene.summary ?? ''}</textarea>
									</div>
									<div class="field">
										<label for="stakes-{scene.id}">Enjeu dramatique</label>
										<textarea
											id="stakes-{scene.id}"
											name="dramaticStakes"
											class="textarea"
											rows="2"
											placeholder="Ce qui se joue vraiment…">{scene.dramaticStakes ?? ''}</textarea>
									</div>
								</div>
							{/if}
						</form>

						<!-- Chips personnages (condensé) -->
						{#if expandedSceneId !== scene.id && !viewDetailed}
							<div class="char-chips">
								{#each charsForScene(scene.id) as sc}
									<span class="char-chip">{sc.characterName}</span>
								{/each}
							</div>
						{/if}

						<button
							class="btn-icon expand-btn"
							onclick={() => (expandedSceneId = expandedSceneId === scene.id ? null : scene.id)}
							title={expandedSceneId === scene.id ? 'Réduire' : 'Ouvrir'}
						>
							{expandedSceneId === scene.id ? '▲' : '▼'}
						</button>

						<form method="POST" action="?/deleteScene" use:enhance={refreshEnhance}>
							<input type="hidden" name="id" value={scene.id} />
							<button type="submit" class="btn-icon" title="Supprimer la scène">×</button>
						</form>
					</div>

					<!-- Personnages de la scène (mode détaillé ou scène ouverte) -->
					{#if viewDetailed || expandedSceneId === scene.id}
						{#if data.projectChars.length > 0}
							<div class="scene-chars-section">
								<span class="chars-label">Personnages présents</span>
								<form
									method="POST"
									action="?/updateSceneCharacters"
									class="chars-form"
									use:enhance={silentEnhance}
								>
									<input type="hidden" name="sceneId" value={scene.id} />
									{#each data.projectChars as char}
										<label class="char-checkbox-label">
											<input
												type="checkbox"
												name="characterId"
												value={char.id}
												checked={sceneHasChar(scene.id, char.id)}
												onchange={(e) => e.currentTarget.form?.requestSubmit()}
											/>
											{char.name}
										</label>
									{/each}
								</form>
							</div>
						{/if}
						<!-- Lien vers les répliques de la scène [SPEC-UX-448] -->
						<a
							href="/{data.project.id}/repliques?scene={scene.id}"
							class="scene-repliques-link"
						>Répliques →</a>
					{/if}
				</div>
			{/each}

			<!-- Ajouter une scène à cet acte -->
			<form method="POST" action="?/createScene" use:enhance={refreshEnhance}>
				<input type="hidden" name="actId" value={act.id} />
				<button type="submit" class="btn-add-scene">+ Nouvelle scène</button>
			</form>
		</div>
	</div>
{/each}

<!-- ── Assistance IA ──────────────────────────────────────────── -->
{#if data.aiAvailable}
<section class="ai-section">
	<button class="ai-toggle" onclick={() => (aiPanel = !aiPanel)} type="button">
		<span class="ai-icon">✦</span> Assistance IA
		<span class="ai-chevron">{aiPanel ? '▲' : '▼'}</span>
	</button>
	{#if aiPanel}
		<div class="ai-body">
			<!-- Sélecteur de scène pour "Développe cette scène" -->
			<div class="ai-context-row">
				<span class="ai-context-label">Scène :</span>
				<select class="ai-context-select" bind:value={aiSelectedSceneId}>
					<option value="">— Sélectionner une scène —</option>
					{#each localActs as act}
						{#each scenesForAct(act.id) as scene}
							<option value={scene.id}>A{act.number} Sc.{scene.number}{scene.title ? ' — ' + scene.title : ''}</option>
						{/each}
					{/each}
				</select>
			</div>
			<div class="ai-actions">
				<button class="ai-btn" onclick={() => callAi('st_balance')} disabled={!!aiLoading}>
					{aiLoading === 'st_balance' ? '…' : 'Équilibre dramatique'}
				</button>
				<button class="ai-btn" onclick={() => callAi('st_missing')} disabled={!!aiLoading}>
					{aiLoading === 'st_missing' ? '…' : 'Que manque-t-il ?'}
				</button>
				<button class="ai-btn" onclick={() => callAi('st_alternative')} disabled={!!aiLoading}>
					{aiLoading === 'st_alternative' ? '…' : 'Découpage alternatif'}
				</button>
				<button class="ai-btn"
					onclick={() => callAi('st_develop', { sceneId: aiSelectedSceneId })}
					disabled={!!aiLoading || !aiSelectedSceneId}>
					{aiLoading === 'st_develop' ? '…' : 'Développe cette scène'}
				</button>
			</div>
			{#if aiError}<p class="ai-error">{aiError}</p>{/if}
			{#if aiResult}
				<div class="ai-result">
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
					{/if}
				</div>
			{/if}
		</div>
	{/if}
</section>
{:else}
<div class="ai-unavailable">
	<span class="ai-icon">✦</span> Assistance IA indisponible
	<span class="ai-unavailable-hint">(CLI Claude non détectée)</span>
</div>
{/if}

<style>
	.structure-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 32px;
		gap: 16px;
	}

	.header-actions {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.view-toggle {
		font-size: 12px;
	}

	.empty-state {
		color: var(--text-muted);
		margin-top: 48px;
		text-align: center;
	}

	/* ── Actes ──────────────────────────────────────────────────── */
	.act-block {
		border: 1px solid var(--border);
		border-radius: var(--radius);
		margin-bottom: 12px;
		background: var(--surface);
		transition: opacity 0.15s, border-color 0.15s;
	}
	.act-block.act--dragging { opacity: 0.4; }
	.act-block.act--drop-target { border-color: var(--accent); }

	.act-header {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 12px 14px;
		border-bottom: 1px solid var(--border);
	}

	.act-label {
		font-size: 11px;
		font-weight: 500;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--accent);
		white-space: nowrap;
		flex-shrink: 0;
	}

	.act-edit-form {
		flex: 1;
	}

	.act-title-input {
		background: transparent;
		border: none;
		color: var(--text);
		font-family: var(--font-lit);
		font-size: 1.15rem;
		outline: none;
		padding: 0;
		width: 100%;
	}
	.act-title-input::placeholder { color: var(--text-muted); }
	.act-title-input:focus {
		border-bottom: 1px solid var(--accent);
	}

	.act-detail-form {
		padding: 0 14px 12px;
		border-bottom: 1px solid var(--border);
	}

	.act-detail-fields {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 12px;
		padding-top: 12px;
	}
	.act-detail-fields .field:last-child {
		min-width: 200px;
	}

	/* ── Scènes ─────────────────────────────────────────────────── */
	.scenes-list {
		padding: 8px 14px 12px;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.scene-card {
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface-2);
		transition: opacity 0.15s, border-color 0.15s;
	}
	.scene-card.scene--dragging { opacity: 0.4; }
	.scene-card.scene--drop-target { border-color: var(--accent); }
	.scene-card.scene--expanded { border-color: color-mix(in srgb, var(--border) 50%, var(--accent)); }

	.scene-header {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px 10px;
	}

	.scene-label {
		font-size: 11px;
		color: var(--text-muted);
		white-space: nowrap;
		flex-shrink: 0;
		min-width: 32px;
	}

	.scene-edit-form {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 0;
		min-width: 0;
	}

	.scene-title-input {
		background: transparent;
		border: none;
		color: var(--text);
		font-family: var(--font-ui);
		font-size: 14px;
		outline: none;
		padding: 0;
		width: 100%;
	}
	.scene-title-input::placeholder { color: var(--text-muted); }

	/* Statut */
	.status-select {
		background: transparent;
		border: none;
		border-radius: var(--radius);
		cursor: pointer;
		font-family: var(--font-ui);
		font-size: 11px;
		font-weight: 500;
		outline: none;
		padding: 2px 4px;
		width: fit-content;
	}
	.status-select--idee     { color: var(--text-muted); }
	.status-select--esquissee { color: var(--status-dev); }
	.status-select--developpee { color: var(--status-writing); }
	.status-select--finalisee  { color: var(--status-done); }

	/* Options du select héritent de la couleur du parent */
	.status-select option { color: var(--text); background: var(--surface-2); }

	/* Champs détaillés de la scène */
	.scene-detail-fields {
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 10px 0 4px;
	}

	.scene-detail-row {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 12px;
	}

	/* Chips personnages (vue condensée) */
	.char-chips {
		display: flex;
		gap: 4px;
		flex-wrap: wrap;
		flex-shrink: 1;
		overflow: hidden;
	}

	.char-chip {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 20px;
		color: var(--text-muted);
		font-size: 11px;
		padding: 1px 8px;
		white-space: nowrap;
	}

	.expand-btn {
		font-size: 10px;
		flex-shrink: 0;
	}

	/* Section personnages (mode étendu) */
	.scene-chars-section {
		border-top: 1px solid var(--border);
		padding: 10px 10px 10px 50px;
		display: flex;
		align-items: flex-start;
		gap: 12px;
	}

	.chars-label {
		font-size: 11px;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.06em;
		white-space: nowrap;
		padding-top: 2px;
		flex-shrink: 0;
	}

	.chars-form {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.char-checkbox-label {
		display: flex;
		align-items: center;
		gap: 5px;
		font-size: 13px;
		color: var(--text);
		cursor: pointer;
		white-space: nowrap;
	}
	.char-checkbox-label input[type='checkbox'] {
		accent-color: var(--accent);
		cursor: pointer;
	}

	/* Bouton ajout scène */
	.btn-add-scene {
		background: none;
		border: 1px dashed var(--border);
		border-radius: var(--radius);
		color: var(--text-muted);
		cursor: pointer;
		font-size: 12px;
		padding: 5px 12px;
		transition: border-color 0.15s, color 0.15s;
		width: 100%;
		text-align: left;
		margin-top: 4px;
	}
	.btn-add-scene:hover {
		border-color: var(--accent);
		color: var(--accent);
	}

	/* ── Champs génériques ──────────────────────────────────────── */
	.field {
		display: flex;
		flex-direction: column;
		gap: 5px;
	}

	label {
		font-size: 11px;
		color: var(--text-muted);
	}

	.textarea {
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		color: var(--text);
		font-family: var(--font-ui);
		font-size: 13px;
		line-height: 1.5;
		outline: none;
		padding: 6px 10px;
		resize: vertical;
		transition: border-color 0.15s;
		width: 100%;
	}
	.textarea:focus { border-color: var(--accent); }

	/* ── Poignées de drag ────────────────────────────────────────── */
	.drag-handle {
		color: var(--text-muted);
		cursor: grab;
		flex-shrink: 0;
		font-size: 16px;
		line-height: 1;
		opacity: 0.4;
		padding: 0 2px;
		transition: opacity 0.15s;
		user-select: none;
	}
	.drag-handle:hover { opacity: 1; }
	.drag-handle:active { cursor: grabbing; }
	.drag-handle--sm { font-size: 13px; }

	/* Lien répliques de la scène [SPEC-UX-448] */
	.scene-repliques-link {
		font-size: 11px;
		color: var(--accent);
		padding: 6px 10px 6px 50px;
		display: block;
		opacity: 0.7;
		transition: opacity 0.15s;
	}
	.scene-repliques-link:hover { opacity: 1; }

	/* ── Icône btn ───────────────────────────────────────────────── */
	.btn-icon {
		background: none;
		border: none;
		color: var(--text-muted);
		cursor: pointer;
		font-size: 16px;
		flex-shrink: 0;
		line-height: 1;
		padding: 2px 4px;
		transition: color 0.15s;
	}
	.btn-icon:hover { color: var(--text); }
</style>
