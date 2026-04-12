<script lang="ts">
	// Brainstorming — [SPEC-2]
	import { enhance } from '$app/forms';
	import { invalidate } from '$app/navigation';
	import { tick } from 'svelte';

	let { data } = $props();

	// ── Filtre par tag ─────────────────────────────────────────────
	let filterTag = $state<string | null>(null);

	let allTags = $derived.by(() => {
		const set = new Set(data.tags.map((t) => t.tag));
		return [...set].sort();
	});

	// ── Ordre local pour le drag & drop (null = ordre serveur) ───
	let localActiveOrder = $state<string[] | null>(null);

	let activeIdeas = $derived.by(() => {
		// Idées actives dans l'ordre serveur, potentiellement réordonné localement
		const serverActive = data.ideas.filter((i) => !i.archived);
		const ordered = localActiveOrder
			? localActiveOrder
				.map((id) => serverActive.find((i) => i.id === id))
				.filter((i): i is (typeof serverActive)[0] => !!i)
			: serverActive;
		if (!filterTag) return ordered;
		const tagged = new Set(data.tags.filter((t) => t.tag === filterTag).map((t) => t.ideaId));
		return ordered.filter((i) => tagged.has(i.id));
	});

	let archivedIdeas = $derived(data.ideas.filter((i) => i.archived));

	function tagsForIdea(ideaId: string) {
		return data.tags.filter((t) => t.ideaId === ideaId);
	}

	// ── Drag & drop ────────────────────────────────────────────────
	let draggingId = $state<string | null>(null);
	let dropId = $state<string | null>(null);

	let reorderFormEl: HTMLFormElement;
	let reorderInput: HTMLInputElement;

	function onDragStart(e: DragEvent, id: string) {
		draggingId = id;
		e.dataTransfer!.effectAllowed = 'move';
	}

	function onDragOver(e: DragEvent, id: string) {
		if (id === draggingId) return;
		e.preventDefault();
		dropId = id;
	}

	function onDrop(e: DragEvent, targetId: string) {
		e.preventDefault();
		if (!draggingId || draggingId === targetId) {
			draggingId = null;
			dropId = null;
			return;
		}
		// Réordonner uniquement parmi les idées actives
		const activeIds = activeIdeas.map((i) => i.id);
		const from = activeIds.indexOf(draggingId);
		const to = activeIds.indexOf(targetId);
		activeIds.splice(from, 1);
		activeIds.splice(to, 0, draggingId);

		// Ordre optimiste : le serveur confirmera via data.ideas
		localActiveOrder = activeIds;

		draggingId = null;
		dropId = null;

		reorderInput.value = JSON.stringify(activeIds);
		reorderFormEl.requestSubmit();
	}

	function onDragEnd() {
		draggingId = null;
		dropId = null;
	}

	// ── Auto-save debounced ────────────────────────────────────────
	const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();

	function scheduleSave(id: string, formEl: HTMLFormElement) {
		const t = saveTimers.get(id);
		if (t) clearTimeout(t);
		saveTimers.set(id, setTimeout(() => {
			formEl.requestSubmit();
			saveTimers.delete(id);
		}, 1500));
	}

	// Pas d'invalidate() → pas de re-render → focus conservé
	function silentEnhance() {
		return async () => {};
	}

	// Recharge uniquement les données de brainstorming après une action CRUD
	function refreshEnhance() {
		return async () => {
			await invalidate('app:brainstorming');
		};
	}

	// ── Ajout de tag inline ────────────────────────────────────────
	let addingTagForId = $state<string | null>(null);
	let tagInputEl = $state<HTMLInputElement | undefined>(undefined);

	async function startAddTag(ideaId: string) {
		addingTagForId = ideaId;
		await tick();
		tagInputEl?.focus();
	}

	function handleTagKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			addingTagForId = null;
		} else if (e.key === 'Enter') {
			e.preventDefault();
			(e.currentTarget as HTMLInputElement).form?.requestSubmit();
		}
	}

	// ── Section archivée ───────────────────────────────────────────
	let showArchived = $state(false);

	// ── Assistance IA ─────────────────────────────────────────────
	type AiResult =
		| { format: 'text'; content: string }
		| { format: 'list'; items: { content: string }[] }
		| { format: 'script_blocks'; blocks: { type: string; character?: string; content: string }[] };

	let aiPanel = $state(false);
	let aiLoading = $state<string | null>(null);
	let aiResult = $state<AiResult | null>(null);
	let aiError = $state<string | null>(null);
	let aiSelectedIdeaId = $state<string>('');

	// ── Sélection → nouvelle note ──────────────────────────────
	let aiResultWrapEl = $state<HTMLElement | undefined>();
	let selectionText = $state('');
	let bubbleVisible = $state(false);
	let bubbleX = $state(0);
	let bubbleY = $state(0);

	function onAiResultMouseup() {
		const sel = window.getSelection();
		if (!sel || sel.isCollapsed) {
			bubbleVisible = false;
			return;
		}
		const text = sel.toString().trim();
		if (!text || !aiResultWrapEl?.contains(sel.anchorNode)) {
			bubbleVisible = false;
			return;
		}
		selectionText = text;
		const rect = sel.getRangeAt(0).getBoundingClientRect();
		bubbleX = rect.left + rect.width / 2;
		bubbleY = rect.top - 44;
		bubbleVisible = true;
	}

	// Fermer la bulle si clic hors de la zone résultat
	$effect(() => {
		function onDocMousedown(e: MouseEvent) {
			const t = e.target as Element;
			if (t.closest('.ai-selection-bubble') || t.closest('.ai-result-wrap')) return;
			bubbleVisible = false;
		}
		document.addEventListener('mousedown', onDocMousedown);
		return () => document.removeEventListener('mousedown', onDocMousedown);
	});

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

	// ── Formatage de date ──────────────────────────────────────────
	function formatDate(date: Date | null) {
		if (!date) return '';
		return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(
			new Date(date)
		);
	}
</script>

<svelte:head>
	<title>Brainstorming — {data.project.title}</title>
</svelte:head>

<!-- Formulaire caché pour le réordonnement -->
<form
	bind:this={reorderFormEl}
	method="POST"
	action="?/reorder"
	style="display:none"
	use:enhance={() => async () => {
		await invalidate('app:brainstorming');
		localActiveOrder = null; // Remettre à l'ordre serveur après confirmation
	}}
>
	<input bind:this={reorderInput} type="hidden" name="ids" />
</form>

<!-- En-tête -->
<div class="brainstorm-header">
	<h1>Brainstorming</h1>
	<form method="POST" action="?/create" use:enhance={refreshEnhance}>
		<button type="submit" class="btn-primary">+ Nouvelle idée</button>
	</form>
</div>

<!-- Filtre par tag -->
{#if allTags.length > 0}
	<div class="tag-filter">
		<button
			class="tag-filter-btn {filterTag === null ? 'active' : ''}"
			onclick={() => (filterTag = null)}
		>Toutes</button>
		{#each allTags as tag}
			<button
				class="tag-filter-btn {filterTag === tag ? 'active' : ''}"
				onclick={() => (filterTag = filterTag === tag ? null : tag)}
			>{tag}</button>
		{/each}
	</div>
{/if}

<!-- Idées actives -->
{#if activeIdeas.length === 0 && archivedIdeas.length === 0}
	<p class="empty-state">Aucune idée. Capturez votre première pensée.</p>
{:else if activeIdeas.length === 0 && filterTag}
	<p class="empty-state">Aucune idée avec le tag « {filterTag} ».</p>
{/if}

<div class="ideas-list">
	{#each activeIdeas as idea (idea.id)}
		<div
			class="idea-card {draggingId === idea.id ? 'idea--dragging' : ''} {dropId === idea.id ? 'idea--drop-target' : ''}"
			ondragover={(e) => onDragOver(e, idea.id)}
			ondrop={(e) => onDrop(e, idea.id)}
			role="listitem"
		>
			<!-- Poignée de drag -->
			<span
				class="drag-handle"
				draggable="true"
				role="button"
				tabindex="0"
				aria-label="Déplacer l'idée"
				ondragstart={(e) => onDragStart(e, idea.id)}
				ondragend={onDragEnd}
			>⠿</span>

			<!-- Contenu (auto-save) -->
			<div class="idea-body">
				<form
					method="POST"
					action="?/update"
					use:enhance={silentEnhance}
					oninput={(e) => scheduleSave(idea.id, e.currentTarget)}
				>
					<input type="hidden" name="id" value={idea.id} />
					<textarea
						name="content"
						class="idea-content"
						placeholder="Capturez une idée…"
						rows="3"
					>{idea.content}</textarea>
				</form>

				<!-- Tags -->
				<div class="idea-tags">
					{#each tagsForIdea(idea.id) as t}
						<form method="POST" action="?/removeTag" use:enhance={refreshEnhance}>
							<input type="hidden" name="id" value={idea.id} />
							<input type="hidden" name="tag" value={t.tag} />
							<button type="submit" class="tag-chip">
								{t.tag} <span class="tag-remove">×</span>
							</button>
						</form>
					{/each}

					{#if addingTagForId === idea.id}
						<form
							method="POST"
							action="?/addTag"
							use:enhance={() => async () => {
								addingTagForId = null;
								await invalidate('app:brainstorming');
							}}
						>
							<input type="hidden" name="id" value={idea.id} />
							<input
								bind:this={tagInputEl}
								name="tag"
								class="tag-input"
								placeholder="tag…"
								onkeydown={handleTagKeydown}
								onblur={() => (addingTagForId = null)}
							/>
						</form>
					{:else}
						<button
							class="btn-tag-add"
							onclick={() => startAddTag(idea.id)}
							type="button"
						>+ tag</button>
					{/if}
				</div>

				<!-- Pied de carte -->
				<div class="idea-footer">
					<span class="idea-date">{formatDate(idea.createdAt)}</span>
					<div class="idea-actions">
						<!-- Promouvoir vers Répliques -->
						<form method="POST" action="?/promote" use:enhance={refreshEnhance}>
							<input type="hidden" name="id" value={idea.id} />
							<button
								type="submit"
								class="btn-icon"
								title="Promouvoir vers Répliques"
							>↑</button>
						</form>
						<!-- Archiver -->
						<form method="POST" action="?/archive" use:enhance={refreshEnhance}>
							<input type="hidden" name="id" value={idea.id} />
							<input type="hidden" name="archived" value="1" />
							<button type="submit" class="btn-icon" title="Archiver">◌</button>
						</form>
						<!-- Supprimer -->
						<form method="POST" action="?/delete" use:enhance={refreshEnhance}>
							<input type="hidden" name="id" value={idea.id} />
							<button type="submit" class="btn-icon" title="Supprimer">×</button>
						</form>
					</div>
				</div>
			</div>
		</div>
	{/each}
</div>

<!-- Section archivée -->
{#if archivedIdeas.length > 0}
	<div class="archived-section">
		<button
			class="archived-toggle"
			onclick={() => (showArchived = !showArchived)}
		>
			{showArchived ? '▼' : '▶'} Archivées ({archivedIdeas.length})
		</button>

		{#if showArchived}
			<div class="ideas-list ideas-list--archived">
				{#each archivedIdeas as idea (idea.id)}
					<div class="idea-card idea-card--archived" role="listitem">
						<div class="idea-body">
							<p class="idea-content-static">{idea.content || '(vide)'}</p>
							<div class="idea-footer">
								<span class="idea-date">{formatDate(idea.createdAt)}</span>
								<div class="idea-actions">
									<!-- Restaurer -->
									<form method="POST" action="?/archive" use:enhance={refreshEnhance}>
										<input type="hidden" name="id" value={idea.id} />
										<input type="hidden" name="archived" value="0" />
										<button type="submit" class="btn-icon" title="Restaurer">↺</button>
									</form>
									<!-- Supprimer définitivement -->
									<form method="POST" action="?/delete" use:enhance={refreshEnhance}>
										<input type="hidden" name="id" value={idea.id} />
										<button type="submit" class="btn-icon" title="Supprimer">×</button>
									</form>
								</div>
							</div>
						</div>
					</div>
				{/each}
			</div>
		{/if}
	</div>
{/if}

<!-- ── Assistance IA ──────────────────────────────────────────── -->
{#if data.aiAvailable}
<section class="ai-section">
	<button class="ai-toggle" onclick={() => (aiPanel = !aiPanel)} type="button">
		<span class="ai-icon">✦</span> Assistance IA
		<span class="ai-chevron">{aiPanel ? '▲' : '▼'}</span>
	</button>
	{#if aiPanel}
		<div class="ai-body">
			<!-- Sélecteur d'idée pour les actions contextuelles -->
			<div class="ai-context-row">
				<span class="ai-context-label">Idée :</span>
				<select class="ai-context-select" bind:value={aiSelectedIdeaId}>
					<option value="">— Sélectionner une idée —</option>
					{#each activeIdeas as idea}
						<option value={idea.id}>{idea.content.slice(0, 60)}{idea.content.length > 60 ? '…' : ''}</option>
					{/each}
				</select>
			</div>
			<div class="ai-actions">
				<button class="ai-btn"
					onclick={() => callAi('bs_develop', { ideaContent: activeIdeas.find((i) => i.id === aiSelectedIdeaId)?.content ?? '' })}
					disabled={!!aiLoading || !aiSelectedIdeaId}>
					{aiLoading === 'bs_develop' ? '…' : 'Développe cette idée'}
				</button>
				<button class="ai-btn"
					onclick={() => callAi('bs_connections', { ideaContent: activeIdeas.find((i) => i.id === aiSelectedIdeaId)?.content ?? '' })}
					disabled={!!aiLoading || !aiSelectedIdeaId}>
					{aiLoading === 'bs_connections' ? '…' : 'Connexions'}
				</button>
				<button class="ai-btn" onclick={() => callAi('bs_generate')} disabled={!!aiLoading}>
					{aiLoading === 'bs_generate' ? '…' : 'Génère des idées'}
				</button>
				<button class="ai-btn" onclick={() => callAi('bs_group')} disabled={!!aiLoading}>
					{aiLoading === 'bs_group' ? '…' : 'Regroupe et synthétise'}
				</button>
			</div>
			{#if aiError}<p class="ai-error">{aiError}</p>{/if}
			{#if aiResult}
				<div class="ai-result-wrap" bind:this={aiResultWrapEl} onmouseup={onAiResultMouseup} role="presentation">
					{#if aiResult.format === 'text'}
						<p class="ai-result-text">{aiResult.content}</p>
					{:else if aiResult.format === 'list'}
						<ul class="ai-result-list">
							{#each aiResult.items as item}
								<li class="ai-result-list-item">
									<span class="ai-result-list-content">{item.content}</span>
									<form method="POST" action="?/createFromText" use:enhance={refreshEnhance}>
										<input type="hidden" name="content" value={item.content} />
										<button type="submit" class="ai-item-note-btn" title="Créer une note">→ Note</button>
									</form>
								</li>
							{/each}
						</ul>
					{/if}
				</div>
			{/if}
		</div>
	{/if}
</section>

<!-- Bulle flottante : sélection de texte IA → nouvelle note -->
{#if bubbleVisible && selectionText}
	<form
		method="POST"
		action="?/createFromText"
		class="ai-selection-bubble"
		style="left:{bubbleX}px; top:{bubbleY}px"
		use:enhance={() => {
			bubbleVisible = false;
			selectionText = '';
			window.getSelection()?.removeAllRanges();
			return async () => { await invalidate('app:brainstorming'); };
		}}
	>
		<input type="hidden" name="content" value={selectionText} />
		<button type="submit" class="ai-selection-bubble-btn">+ Note</button>
	</form>
{/if}

{:else}
<div class="ai-unavailable">
	<span class="ai-icon">✦</span> Assistance IA indisponible
	<span class="ai-unavailable-hint">(CLI Claude non détectée)</span>
</div>
{/if}

<style>
	.brainstorm-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 24px;
		gap: 16px;
	}

	.empty-state {
		color: var(--text-muted);
		margin-top: 48px;
		text-align: center;
	}

	/* ── Filtre par tag ─────────────────────────────────────────── */
	.tag-filter {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-bottom: 20px;
	}

	.tag-filter-btn {
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: 20px;
		color: var(--text-muted);
		cursor: pointer;
		font-size: 12px;
		padding: 3px 12px;
		transition: border-color 0.15s, color 0.15s;
	}
	.tag-filter-btn:hover { border-color: var(--accent); color: var(--text); }
	.tag-filter-btn.active {
		background: color-mix(in srgb, var(--accent) 15%, var(--surface-2));
		border-color: var(--accent);
		color: var(--accent);
	}

	/* ── Liste d'idées ─────────────────────────────────────────── */
	.ideas-list {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.idea-card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		display: flex;
		align-items: flex-start;
		gap: 0;
		transition: border-color 0.15s, opacity 0.15s;
	}
	.idea-card.idea--dragging { opacity: 0.4; }
	.idea-card.idea--drop-target { border-color: var(--accent); }
	.idea-card--archived { opacity: 0.6; }

	/* ── Poignée de drag ───────────────────────────────────────── */
	.drag-handle {
		color: var(--text-muted);
		cursor: grab;
		font-size: 15px;
		line-height: 1;
		opacity: 0.3;
		padding: 14px 8px 0 10px;
		transition: opacity 0.15s;
		user-select: none;
		flex-shrink: 0;
	}
	.drag-handle:hover { opacity: 1; }
	.drag-handle:active { cursor: grabbing; }

	/* ── Corps de la carte ─────────────────────────────────────── */
	.idea-body {
		flex: 1;
		padding: 12px 12px 10px 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
		min-width: 0;
	}

	.idea-content {
		background: transparent;
		border: none;
		color: var(--text);
		font-family: var(--font-ui);
		font-size: 14px;
		line-height: 1.6;
		outline: none;
		padding: 0;
		resize: vertical;
		width: 100%;
	}
	.idea-content::placeholder { color: var(--text-muted); }

	.idea-content-static {
		color: var(--text);
		font-size: 14px;
		line-height: 1.6;
		white-space: pre-wrap;
	}

	/* ── Tags ─────────────────────────────────────────────────── */
	.idea-tags {
		display: flex;
		flex-wrap: wrap;
		gap: 5px;
		align-items: center;
	}

	.tag-chip {
		background: color-mix(in srgb, var(--accent) 12%, var(--surface));
		border: 1px solid color-mix(in srgb, var(--accent) 30%, var(--border));
		border-radius: 20px;
		color: var(--accent);
		cursor: pointer;
		font-size: 11px;
		padding: 2px 8px;
		transition: background 0.15s;
	}
	.tag-chip:hover { background: color-mix(in srgb, var(--accent) 20%, var(--surface)); }

	.tag-remove {
		opacity: 0.5;
		margin-left: 2px;
	}

	.btn-tag-add {
		background: none;
		border: 1px dashed var(--border);
		border-radius: 20px;
		color: var(--text-muted);
		cursor: pointer;
		font-size: 11px;
		padding: 2px 8px;
		transition: border-color 0.15s, color 0.15s;
	}
	.btn-tag-add:hover { border-color: var(--accent); color: var(--accent); }

	.tag-input {
		background: var(--surface-2);
		border: 1px solid var(--accent);
		border-radius: 20px;
		color: var(--text);
		font-size: 11px;
		outline: none;
		padding: 2px 10px;
		width: 100px;
	}

	/* ── Pied de carte ─────────────────────────────────────────── */
	.idea-footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.idea-date {
		color: var(--text-muted);
		font-size: 11px;
	}

	.idea-actions {
		display: flex;
		align-items: center;
		gap: 0;
		opacity: 0;
		transition: opacity 0.15s;
	}
	.idea-card:hover .idea-actions { opacity: 1; }
	.idea-card--archived .idea-actions { opacity: 1; }

	/* ── Section archivée ──────────────────────────────────────── */
	.archived-section {
		margin-top: 32px;
		border-top: 1px solid var(--border);
		padding-top: 16px;
	}

	.archived-toggle {
		background: none;
		border: none;
		color: var(--text-muted);
		cursor: pointer;
		font-size: 12px;
		font-family: var(--font-ui);
		padding: 0;
		margin-bottom: 12px;
		transition: color 0.15s;
	}
	.archived-toggle:hover { color: var(--text); }

	.ideas-list--archived {
		margin-top: 8px;
	}

	/* ── Icône btn ─────────────────────────────────────────────── */
	.btn-icon {
		background: none;
		border: none;
		color: var(--text-muted);
		cursor: pointer;
		font-size: 15px;
		line-height: 1;
		padding: 2px 5px;
		transition: color 0.15s;
	}
	.btn-icon:hover { color: var(--text); }

	/* ── Résultat IA ───────────────────────────────────────────── */
	.ai-result-wrap {
		user-select: text;
	}

	/* Bouton par item de liste IA */
	.ai-result-list-item {
		display: flex;
		align-items: flex-start;
		gap: 8px;
	}
	.ai-result-list-content {
		flex: 1;
	}
	.ai-item-note-btn {
		background: none;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		color: var(--text-muted);
		cursor: pointer;
		font-family: var(--font-ui);
		font-size: 11px;
		flex-shrink: 0;
		opacity: 0;
		padding: 2px 8px;
		transition: opacity 0.15s, border-color 0.15s, color 0.15s;
		white-space: nowrap;
	}
	.ai-result-list-item:hover .ai-item-note-btn { opacity: 1; }
	.ai-item-note-btn:hover { border-color: var(--accent); color: var(--accent); }

	/* Bulle flottante de sélection */
	.ai-selection-bubble {
		position: fixed;
		transform: translateX(-50%);
		z-index: 200;
		background: var(--accent);
		border-radius: 6px;
		box-shadow: 0 2px 12px rgba(0,0,0,0.35);
		pointer-events: all;
	}
	.ai-selection-bubble::after {
		content: '';
		position: absolute;
		top: 100%;
		left: 50%;
		transform: translateX(-50%);
		border: 5px solid transparent;
		border-top-color: var(--accent);
		border-bottom: 0;
	}
	.ai-selection-bubble-btn {
		background: none;
		border: none;
		color: #fff;
		cursor: pointer;
		font-family: var(--font-ui);
		font-size: 12px;
		font-weight: 500;
		padding: 5px 12px;
		white-space: nowrap;
	}
</style>
