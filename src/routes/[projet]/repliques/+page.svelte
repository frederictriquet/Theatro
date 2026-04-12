<script lang="ts">
	// Répliques — [SPEC-3]
	import { enhance } from '$app/forms';
	import { invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import { untrack } from 'svelte';

	let { data } = $props();

	// ── Filtres (client-side) ──────────────────────────────────────
	let filterStatus = $state<string | null>(null);
	let filterCharId = $state<string | null>(null);
	// Pré-sélection depuis l'URL (?scene=id) pour les liens croisés [SPEC-UX-448]
	let filterSceneId = $state<string | null>(untrack(() => page.url.searchParams.get('scene') ?? null));
	let voixMode = $state(false);

	const LINE_STATUSES = ['Brouillon', 'À intégrer', 'Intégrée', 'Abandonnée'] as const;

	let displayedLines = $derived.by(() => {
		return data.lines.filter((l) => {
			if (filterStatus && l.status !== filterStatus) return false;
			if (filterCharId && l.characterId !== filterCharId) return false;
			if (filterSceneId && l.sceneId !== filterSceneId) return false;
			return true;
		});
	});

	// Vue par personnage : Map<charId | null, lines[]>
	let linesByChar = $derived.by(() => {
		const groups = new Map<string | null, typeof displayedLines>();
		for (const l of displayedLines) {
			const key = l.characterId ?? null;
			if (!groups.has(key)) groups.set(key, []);
			groups.get(key)!.push(l);
		}
		return groups;
	});

	// Actes avec leurs scènes (pour le sélecteur de destination)
	let actsWithScenes = $derived.by(() =>
		data.acts.map((act) => ({
			...act,
			scenes: data.scenes.filter((s) => s.actId === act.id),
		}))
	);

	// ── Lookups ────────────────────────────────────────────────────
	function charName(charId: string | null) {
		return charId ? (data.characters.find((c) => c.id === charId)?.name ?? null) : null;
	}

	function destLabel(line: (typeof data.lines)[0]) {
		if (line.sceneId) {
			const s = data.scenes.find((s) => s.id === line.sceneId);
			const a = s ? data.acts.find((a) => a.id === s.actId) : null;
			return `Acte ${a?.number ?? '?'} · Sc. ${s?.number ?? '?'}`;
		}
		if (line.actId) {
			const a = data.acts.find((a) => a.id === line.actId);
			return `Acte ${a?.number ?? '?'}`;
		}
		return null;
	}

	function statusSlug(s: string) {
		return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '-');
	}

	// ── Auto-save ──────────────────────────────────────────────────
	const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();

	function scheduleSave(id: string, formEl: HTMLFormElement) {
		const t = saveTimers.get(id);
		if (t) clearTimeout(t);
		saveTimers.set(id, setTimeout(() => {
			formEl.requestSubmit();
			saveTimers.delete(id);
		}, 1500));
	}

	function immediateSubmit(id: string, e: Event) {
		const t = saveTimers.get(id);
		if (t) clearTimeout(t);
		saveTimers.delete(id);
		(e.currentTarget as HTMLSelectElement).form?.requestSubmit();
	}

	// Pas d'update() ni d'invalidate() → pas de re-render → focus conservé
	function silentEnhance() {
		return async () => {};
	}

	function refreshEnhance() {
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			await invalidate('app:repliques');
		};
	}

	function formatDate(date: Date | null) {
		if (!date) return '';
		return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(
			new Date(date)
		);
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
	let aiSelectedLineId = $state<string>('');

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
	<title>Répliques — {data.project.title}</title>
</svelte:head>

<!-- En-tête -->
<div class="repliques-header">
	<h1>Répliques</h1>
	<div class="header-actions">
		<button
			class="btn-ghost btn-sm {voixMode ? 'active' : ''}"
			onclick={() => (voixMode = !voixMode)}
		>Vue voix</button>
		<form method="POST" action="?/create" use:enhance={refreshEnhance}>
			<button type="submit" class="btn-primary">+ Nouvelle réplique</button>
		</form>
	</div>
</div>

<!-- Filtres -->
<div class="filters-bar">
	<!-- Statuts -->
	<div class="filter-group">
		<button
			class="filter-pill {filterStatus === null ? 'active' : ''}"
			onclick={() => (filterStatus = null)}>Tous</button>
		{#each LINE_STATUSES as s}
			<button
				class="filter-pill filter-pill--{statusSlug(s)} {filterStatus === s ? 'active' : ''}"
				onclick={() => (filterStatus = filterStatus === s ? null : s)}>{s}</button>
		{/each}
	</div>

	<!-- Personnage -->
	{#if data.characters.length > 0}
		<select class="filter-select" onchange={(e) => (filterCharId = (e.currentTarget as HTMLSelectElement).value || null)}>
			<option value="">Tous les personnages</option>
			{#each data.characters as char}
				<option value={char.id} selected={filterCharId === char.id}>{char.name}</option>
			{/each}
		</select>
	{/if}

	<!-- Scène -->
	{#if data.scenes.length > 0}
		<select class="filter-select" onchange={(e) => (filterSceneId = (e.currentTarget as HTMLSelectElement).value || null)}>
			<option value="">Toutes les scènes</option>
			{#each actsWithScenes as act}
				{#if act.scenes.length > 0}
					<optgroup label="Acte {act.number}{act.title ? ' — ' + act.title : ''}">
						{#each act.scenes as scene}
							<option value={scene.id} selected={filterSceneId === scene.id}>
								Sc. {scene.number}{scene.title ? ' — ' + scene.title : ''}
							</option>
						{/each}
					</optgroup>
				{/if}
			{/each}
		</select>
	{/if}
</div>

{#if data.lines.length === 0}
	<p class="empty-state">Aucune réplique. Capturez un premier fragment de dialogue.</p>
{:else if displayedLines.length === 0}
	<p class="empty-state">Aucune réplique ne correspond aux filtres actifs.</p>
{/if}

<!-- Vue par personnage -->
{#if voixMode}
	{#each [...linesByChar.entries()] as [charId, charLines] (charId ?? '__none__')}
		<section class="char-group">
			<div class="char-group-header">
				<h2 class="char-group-title">
					{charId ? (charName(charId) ?? 'Inconnu') : 'Sans personnage'}
				</h2>
				{#if charId}
					<a href="/{data.project.id}/personnages/{charId}" class="char-group-link">
						→ Fiche personnage
					</a>
				{/if}
				<span class="char-group-count">{charLines.length} réplique{charLines.length > 1 ? 's' : ''}</span>
			</div>
			<div class="lines-list">
				{#each charLines as line (line.id)}
					{@render lineCard(line)}
				{/each}
			</div>
		</section>
	{/each}

<!-- Vue liste -->
{:else}
	<div class="lines-list">
		{#each displayedLines as line (line.id)}
			{@render lineCard(line)}
		{/each}
	</div>
{/if}

<!-- Carte d'une réplique -->
{#snippet lineCard(line: typeof data.lines[0])}
	<div class="line-card">
		<form
			method="POST"
			action="?/update"
			class="line-form"
			use:enhance={silentEnhance}
			oninput={(e) => scheduleSave(line.id, e.currentTarget)}
		>
			<input type="hidden" name="id" value={line.id} />

			<!-- Contenu -->
			<textarea
				name="content"
				class="line-content"
				rows="3"
				placeholder="Texte de la réplique…"
			>{line.content}</textarea>

			<!-- Méta : personnage · destination · statut -->
			<div class="line-meta">
				<select
					name="characterId"
					class="meta-select"
					onchange={(e) => immediateSubmit(line.id, e)}
				>
					<option value="">— Personnage —</option>
					{#each data.characters as char}
						<option value={char.id} selected={line.characterId === char.id}>{char.name}</option>
					{/each}
				</select>

				{#if data.acts.length > 0}
					<select
						name="destination"
						class="meta-select"
						onchange={(e) => immediateSubmit(line.id, e)}
					>
						<option value="">— Destination —</option>
						{#each actsWithScenes as act}
							<option value="act:{act.id}" selected={!line.sceneId && line.actId === act.id}>
								Acte {act.number}{act.title ? ' — ' + act.title : ''}
							</option>
							{#each act.scenes as scene}
								<option value="scene:{scene.id}" selected={line.sceneId === scene.id}>
									↳ Sc. {scene.number}{scene.title ? ' — ' + scene.title : ''}
								</option>
							{/each}
						{/each}
					</select>
				{/if}

				<select
					name="status"
					class="meta-select meta-select--status meta-select--{statusSlug(line.status)}"
					onchange={(e) => immediateSubmit(line.id, e)}
				>
					{#each LINE_STATUSES as s}
						<option value={s} selected={line.status === s}>{s}</option>
					{/each}
				</select>
			</div>

			<!-- Contexte dramatique -->
			<textarea
				name="context"
				class="line-context"
				rows="1"
				placeholder="Contexte dramatique (optionnel)…"
			>{line.context ?? ''}</textarea>
		</form>

		<!-- Pied de carte -->
		<div class="line-footer">
			<span class="line-date">{formatDate(line.createdAt)}</span>
			<div class="line-links">
				{#if line.characterId}
					<a href="/{data.project.id}/personnages/{line.characterId}" class="line-link">
						→ {charName(line.characterId)}
					</a>
				{/if}
				{#if line.sceneId || line.actId}
					<a href="/{data.project.id}/structure" class="line-link">
						→ {destLabel(line)}
					</a>
				{/if}
			</div>
			<form method="POST" action="?/delete" use:enhance={refreshEnhance}>
				<input type="hidden" name="id" value={line.id} />
				<button type="submit" class="btn-icon" title="Supprimer">×</button>
			</form>
		</div>
	</div>
{/snippet}

<!-- ── Assistance IA ──────────────────────────────────────────── -->
{#if data.aiAvailable}
<section class="ai-section">
	<button class="ai-toggle" onclick={() => (aiPanel = !aiPanel)} type="button">
		<span class="ai-icon">✦</span> Assistance IA
		<span class="ai-chevron">{aiPanel ? '▲' : '▼'}</span>
	</button>
	{#if aiPanel}
		<div class="ai-body">
			<div class="ai-context-row">
				<span class="ai-context-label">Réplique :</span>
				<select class="ai-context-select" bind:value={aiSelectedLineId}>
					<option value="">— Sélectionner une réplique —</option>
					{#each data.lines as line}
						<option value={line.id}>{line.content.slice(0, 60)}{line.content.length > 60 ? '…' : ''}</option>
					{/each}
				</select>
			</div>
			<div class="ai-actions">
				<button class="ai-btn"
					onclick={() => callAi('li_next', { lineId: aiSelectedLineId })}
					disabled={!!aiLoading || !aiSelectedLineId}>
					{aiLoading === 'li_next' ? '…' : 'Propose une suite'}
				</button>
				<button class="ai-btn"
					onclick={() => callAi('li_rewrite', { lineId: aiSelectedLineId })}
					disabled={!!aiLoading || !aiSelectedLineId}>
					{aiLoading === 'li_rewrite' ? '…' : 'Réécris dans un autre registre'}
				</button>
				<button class="ai-btn"
					onclick={() => callAi('li_coherent', { lineId: aiSelectedLineId })}
					disabled={!!aiLoading || !aiSelectedLineId}>
					{aiLoading === 'li_coherent' ? '…' : 'Cohérence avec le personnage'}
				</button>
				<button class="ai-btn"
					onclick={() => callAi('li_context', { lineContent: data.lines.find((l) => l.id === aiSelectedLineId)?.content ?? '' })}
					disabled={!!aiLoading || !aiSelectedLineId}>
					{aiLoading === 'li_context' ? '…' : 'Imagine le contexte'}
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
	.repliques-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 20px;
		gap: 16px;
	}

	.header-actions {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.btn-ghost.active {
		background: color-mix(in srgb, var(--accent) 15%, var(--surface));
		border-color: var(--accent);
		color: var(--accent);
	}

	.empty-state {
		color: var(--text-muted);
		margin-top: 48px;
		text-align: center;
	}

	/* ── Filtres ────────────────────────────────────────────────── */
	.filters-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
		margin-bottom: 20px;
	}

	.filter-group {
		display: flex;
		gap: 4px;
		flex-wrap: wrap;
	}

	.filter-pill {
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: 20px;
		color: var(--text-muted);
		cursor: pointer;
		font-size: 11px;
		padding: 3px 10px;
		transition: border-color 0.15s, color 0.15s;
	}
	.filter-pill:hover { border-color: var(--accent); color: var(--text); }
	.filter-pill.active {
		background: color-mix(in srgb, var(--accent) 15%, var(--surface-2));
		border-color: var(--accent);
		color: var(--accent);
	}
	.filter-pill--a-integrer.active { border-color: var(--status-dev); color: var(--status-dev); }
	.filter-pill--integree.active   { border-color: var(--status-done); color: var(--status-done); }
	.filter-pill--abandonnee.active { border-color: #7a4040; color: #c08080; }

	.filter-select {
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		color: var(--text-muted);
		font-family: var(--font-ui);
		font-size: 12px;
		outline: none;
		padding: 4px 8px;
		cursor: pointer;
	}
	.filter-select:focus { border-color: var(--accent); }

	/* ── Vue voix ───────────────────────────────────────────────── */
	.char-group {
		margin-bottom: 28px;
	}

	.char-group-header {
		display: flex;
		align-items: baseline;
		gap: 12px;
		margin-bottom: 10px;
		padding-bottom: 6px;
		border-bottom: 1px solid var(--border);
	}

	.char-group-title {
		font-family: var(--font-lit);
		font-size: 1.2rem;
		color: var(--text);
	}

	.char-group-link {
		font-size: 12px;
		color: var(--accent);
		transition: opacity 0.15s;
	}
	.char-group-link:hover { opacity: 0.8; }

	.char-group-count {
		margin-left: auto;
		font-size: 11px;
		color: var(--text-muted);
	}

	/* ── Liste et cartes ────────────────────────────────────────── */
	.lines-list {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.line-card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		padding: 12px 14px 8px;
		transition: border-color 0.15s;
	}
	.line-card:hover { border-color: color-mix(in srgb, var(--border) 60%, var(--accent)); }

	.line-form {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.line-content {
		background: transparent;
		border: none;
		color: var(--text);
		font-family: var(--font-lit);
		font-size: 1rem;
		line-height: 1.7;
		outline: none;
		padding: 0;
		resize: vertical;
		width: 100%;
	}
	.line-content::placeholder { color: var(--text-muted); font-style: italic; }

	/* ── Méta-sélecteurs ────────────────────────────────────────── */
	.line-meta {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		align-items: center;
	}

	.meta-select {
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		color: var(--text-muted);
		cursor: pointer;
		font-family: var(--font-ui);
		font-size: 12px;
		outline: none;
		padding: 3px 8px;
		transition: border-color 0.15s;
	}
	.meta-select:focus { border-color: var(--accent); color: var(--text); }
	.meta-select option { background: var(--surface-2); color: var(--text); }

	.meta-select--status.meta-select--brouillon   { color: var(--text-muted); }
	.meta-select--status.meta-select--a-integrer  { color: var(--status-dev); border-color: color-mix(in srgb, var(--status-dev) 40%, var(--border)); }
	.meta-select--status.meta-select--integree    { color: var(--status-done); border-color: color-mix(in srgb, var(--status-done) 40%, var(--border)); }
	.meta-select--status.meta-select--abandonnee  { color: #c08080; border-color: #5a2020; }

	/* ── Contexte ───────────────────────────────────────────────── */
	.line-context {
		background: transparent;
		border: none;
		border-top: 1px dashed var(--border);
		color: var(--text-muted);
		font-family: var(--font-ui);
		font-size: 12px;
		font-style: italic;
		line-height: 1.5;
		outline: none;
		padding: 6px 0 0;
		resize: vertical;
		width: 100%;
	}
	.line-context::placeholder { color: color-mix(in srgb, var(--text-muted) 60%, transparent); }

	/* ── Pied de carte ─────────────────────────────────────────── */
	.line-footer {
		display: flex;
		align-items: center;
		gap: 10px;
		margin-top: 6px;
		padding-top: 4px;
	}

	.line-date {
		color: var(--text-muted);
		font-size: 11px;
		flex-shrink: 0;
	}

	.line-links {
		display: flex;
		gap: 10px;
		flex: 1;
	}

	.line-link {
		color: var(--text-muted);
		font-size: 11px;
		transition: color 0.15s;
	}
	.line-link:hover { color: var(--accent); }

	/* ── Icône btn ─────────────────────────────────────────────── */
	.btn-icon {
		background: none;
		border: none;
		color: var(--text-muted);
		cursor: pointer;
		font-size: 15px;
		line-height: 1;
		padding: 2px 4px;
		transition: color 0.15s;
		margin-left: auto;
	}
	.btn-icon:hover { color: var(--text); }
</style>
