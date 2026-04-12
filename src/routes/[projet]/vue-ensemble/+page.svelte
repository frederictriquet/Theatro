<script lang="ts">
	// Vue d'ensemble — [SPEC-1]
	import { enhance } from '$app/forms';

	let { data } = $props();

	// ── Statuts de projet ──────────────────────────────────────────
	const PROJECT_STATUSES = [
		'En développement',
		'En cours d\'écriture',
		'En révision',
		'Terminée',
	] as const;

	function statusSlug(s: string) {
		return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '-');
	}

	// ── Activité récente : fusion idées + répliques, triée par date ─
	let recentActivity = $derived.by(() => {
		type Entry = { id: string; content: string; createdAt: Date | null; section: string };
		const entries: Entry[] = [
			...data.recentIdeas.map((i) => ({ ...i, section: 'Brainstorming' })),
			...data.recentLines.map((l) => ({ ...l, section: 'Répliques' })),
		];
		return entries
			.sort((a, b) => new Date(b.createdAt!).getTime() - new Date(a.createdAt!).getTime())
			.slice(0, 5);
	});

	// ── Progression de la structure ────────────────────────────────
	let structureStats = $derived.by(() => {
		const totalScenes = data.scenes.length;
		const described = data.scenes.filter((s) => s.status !== 'Idée').length;
		const actsWithScenes = data.acts.map((act) => ({
			...act,
			scenes: data.scenes.filter((s) => s.actId === act.id),
		}));
		return { totalScenes, described, actsWithScenes };
	});

	// ── Auto-save debounced ────────────────────────────────────────
	let saveTimer: ReturnType<typeof setTimeout> | null = null;
	let formEl: HTMLFormElement | undefined;

	function scheduleSave() {
		if (saveTimer) clearTimeout(saveTimer);
		saveTimer = setTimeout(() => formEl?.requestSubmit(), 1500);
	}

	// Pas d'update() → pas de re-render → focus conservé
	function silentEnhance() {
		return async () => {};
	}

	function immediateSubmit(e: Event) {
		if (saveTimer) clearTimeout(saveTimer);
		saveTimer = null;
		(e.currentTarget as HTMLSelectElement).form?.requestSubmit();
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

	// ── Date ───────────────────────────────────────────────────────
	function formatDate(date: Date | null) {
		if (!date) return '';
		return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(
			new Date(date)
		);
	}

	// ── Couleur de bloc scène selon statut ─────────────────────────
	const SCENE_STATUS_COLOR: Record<string, string> = {
		Idée: 'var(--border)',
		Esquissée: 'var(--status-dev)',
		Développée: 'var(--status-writing)',
		Finalisée: 'var(--status-done)',
	};
</script>

<svelte:head>
	<title>Vue d'ensemble — {data.project.title}</title>
</svelte:head>

<!-- ── Formulaire principal : titre, synopsis, statut, notes ─── -->
<form
	id="overview-form"
	bind:this={formEl}
	method="POST"
	action="?/update"
	use:enhance={silentEnhance}
	oninput={scheduleSave}
>
	<!-- En-tête : titre + statut -->
	<div class="overview-header">
		<input
			name="title"
			class="project-title-input"
			value={data.project.title}
			placeholder="Titre de la pièce"
		/>
		<select
			name="status"
			class="status-select status-select--{statusSlug(data.project.status ?? 'En développement')}"
			onchange={immediateSubmit}
		>
			{#each PROJECT_STATUSES as s}
				<option value={s} selected={data.project.status === s}>{s}</option>
			{/each}
		</select>
	</div>

	<!-- Synopsis -->
	<section class="ov-section">
		<h2 class="ov-section-title">Synopsis</h2>
		<textarea name="synopsis" class="ov-textarea" rows="4" placeholder="Résumé court de la pièce…"
			>{data.project.synopsis ?? ''}</textarea>
	</section>
</form>

<!-- ── Grille : personnages + structure ──────────────────────── -->
<div class="ov-grid">
	<!-- Personnages -->
	<section class="ov-section">
		<div class="ov-section-header">
			<h2 class="ov-section-title">Personnages</h2>
			<a href="/{data.project.id}/personnages" class="ov-link-more">Voir tous →</a>
		</div>
		{#if data.characters.length === 0}
			<p class="ov-empty">Aucun personnage.</p>
		{:else}
			<ul class="chars-list">
				{#each data.characters as char}
					<li class="char-item">
						<a href="/{data.project.id}/personnages/{char.id}" class="char-link">
							<span class="char-name">{char.name}</span>
							{#if char.role}
								<span class="char-role">{char.role}</span>
							{/if}
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<!-- Structure / progression -->
	<section class="ov-section">
		<div class="ov-section-header">
			<h2 class="ov-section-title">Structure</h2>
			<a href="/{data.project.id}/structure" class="ov-link-more">Ouvrir →</a>
		</div>
		{#if structureStats.totalScenes === 0}
			<p class="ov-empty">Aucune scène définie.</p>
		{:else}
			<p class="progression-count">
				{structureStats.described} scène{structureStats.described > 1 ? 's' : ''} décrite{structureStats.described > 1 ? 's' : ''}
				sur {structureStats.totalScenes}
			</p>
			<div class="progression-bar-wrap">
				<div
					class="progression-bar-fill"
					style="width: {Math.round((structureStats.described / structureStats.totalScenes) * 100)}%"
				></div>
			</div>
			<!-- Carte visuelle par acte -->
			<div class="acts-visual">
				{#each structureStats.actsWithScenes as act}
					{#if act.scenes.length > 0}
						<div class="act-visual-row">
							<span class="act-visual-label">A{act.number}</span>
							<div class="scene-blocks">
								{#each act.scenes as scene}
									<span
										class="scene-block"
										title="{scene.status}"
										style="background: {SCENE_STATUS_COLOR[scene.status] ?? 'var(--border)'}"
									></span>
								{/each}
							</div>
						</div>
					{/if}
				{/each}
				<div class="act-visual-legend">
					{#each Object.entries(SCENE_STATUS_COLOR) as [label, color]}
						<span class="legend-item">
							<span class="legend-dot" style="background:{color}"></span>{label}
						</span>
					{/each}
				</div>
			</div>
		{/if}
	</section>
</div>

<!-- ── Activité récente ───────────────────────────────────────── -->
<section class="ov-section">
	<div class="ov-section-header">
		<h2 class="ov-section-title">Activité récente</h2>
	</div>
	{#if recentActivity.length === 0}
		<p class="ov-empty">Aucune activité enregistrée.</p>
	{:else}
		<ul class="activity-list">
			{#each recentActivity as entry}
				<li class="activity-item">
					<a
						href="/{data.project.id}/{entry.section === 'Brainstorming' ? 'brainstorming' : 'repliques'}"
						class="activity-content"
					>
						{entry.content.slice(0, 120)}{entry.content.length > 120 ? '…' : ''}
					</a>
					<div class="activity-meta">
						<span class="activity-section">{entry.section}</span>
						<span class="activity-date">{formatDate(entry.createdAt)}</span>
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<!-- ── Notes générales (dans le formulaire principal) ────────── -->
<section class="ov-section">
	<h2 class="ov-section-title">Notes générales</h2>
	<textarea form="overview-form" name="notes" class="ov-textarea" rows="5"
		placeholder="Intentions d'auteur, contraintes de mise en scène…"
		>{data.project.notes ?? ''}</textarea>
</section>

<!-- ── Assistance IA ──────────────────────────────────────────── -->
{#if data.aiAvailable}
<section class="ai-section">
	<button class="ai-toggle" onclick={() => (aiPanel = !aiPanel)} type="button">
		<span class="ai-icon">✦</span> Assistance IA
		<span class="ai-chevron">{aiPanel ? '▲' : '▼'}</span>
	</button>
	{#if aiPanel}
		<div class="ai-body">
			<div class="ai-actions">
				<button class="ai-btn" onclick={() => callAi('ov_analyze')} disabled={!!aiLoading}>
					Analyser la pièce
				</button>
				<button class="ai-btn" onclick={() => callAi('ov_gaps')} disabled={!!aiLoading}>
					Zones floues
				</button>
			</div>
			{#if aiLoading}<div class="ai-spinner" aria-label="Chargement…"></div>{/if}
			{#if aiError}<p class="ai-error">{aiError}</p>{/if}
			{#if aiResult?.format === 'text'}
				<div class="ai-result">
					<p class="ai-result-text">{aiResult.content}</p>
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
	/* ── En-tête titre + statut ─────────────────────────────────── */
	.overview-header {
		display: flex;
		align-items: baseline;
		gap: 16px;
		margin-bottom: 32px;
	}

	.project-title-input {
		background: transparent;
		border: none;
		border-bottom: 1px solid transparent;
		color: var(--text);
		flex: 1;
		font-family: var(--font-lit);
		font-size: 2rem;
		font-weight: 400;
		line-height: 1.2;
		outline: none;
		padding: 0 0 4px;
		transition: border-color 0.15s;
		min-width: 0;
	}
	.project-title-input:focus { border-bottom-color: var(--accent); }
	.project-title-input::placeholder { color: var(--text-muted); }

	.status-select {
		background: transparent;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		cursor: pointer;
		font-family: var(--font-ui);
		font-size: 12px;
		font-weight: 500;
		letter-spacing: 0.04em;
		outline: none;
		padding: 4px 10px;
		white-space: nowrap;
		flex-shrink: 0;
	}
	.status-select option { background: var(--surface); color: var(--text); }

	.status-select--en-developpement  { color: var(--status-dev);     border-color: var(--status-dev); }
	.status-select--en-cours-decriture { color: var(--status-writing);  border-color: var(--status-writing); }
	.status-select--en-revision       { color: var(--status-revision); border-color: var(--status-revision); }
	.status-select--terminee          { color: var(--status-done);     border-color: var(--status-done); }

	/* ── Sections ───────────────────────────────────────────────── */
	.ov-section {
		border-top: 1px solid var(--border);
		padding: 24px 0;
	}

	.ov-section-header {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		margin-bottom: 16px;
	}

	.ov-section-title {
		font-size: 0.72rem;
		font-family: var(--font-ui);
		font-weight: 500;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--text-muted);
		margin-bottom: 16px;
	}
	.ov-section-header .ov-section-title { margin-bottom: 0; }

	.ov-link-more {
		font-size: 12px;
		color: var(--text-muted);
		transition: color 0.15s;
	}
	.ov-link-more:hover { color: var(--accent); }

	.ov-empty {
		color: var(--text-muted);
		font-size: 13px;
	}

	.ov-textarea {
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		color: var(--text);
		font-family: var(--font-ui);
		font-size: 14px;
		line-height: 1.6;
		outline: none;
		padding: 10px 12px;
		resize: vertical;
		transition: border-color 0.15s;
		width: 100%;
	}
	.ov-textarea:focus { border-color: var(--accent); }

	/* ── Grille 2 colonnes ──────────────────────────────────────── */
	.ov-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0 40px;
	}
	@media (max-width: 720px) {
		.ov-grid { grid-template-columns: 1fr; }
	}

	/* ── Personnages ────────────────────────────────────────────── */
	.chars-list {
		display: flex;
		flex-direction: column;
		gap: 3px;
		list-style: none;
	}

	.char-item {
		border-radius: var(--radius);
		transition: background 0.1s;
	}
	.char-item:hover { background: var(--surface-2); }

	.char-link {
		display: flex;
		align-items: baseline;
		gap: 10px;
		padding: 5px 8px;
	}

	.char-name {
		font-family: var(--font-lit);
		font-size: 1rem;
	}

	.char-role {
		color: var(--text-muted);
		font-size: 12px;
	}

	/* ── Progression structure ──────────────────────────────────── */
	.progression-count {
		font-size: 13px;
		color: var(--text-muted);
		margin-bottom: 8px;
	}

	.progression-bar-wrap {
		background: var(--surface-2);
		border-radius: 4px;
		height: 4px;
		margin-bottom: 16px;
		overflow: hidden;
	}

	.progression-bar-fill {
		background: var(--accent);
		height: 100%;
		border-radius: 4px;
		transition: width 0.3s;
		min-width: 4px;
	}

	.acts-visual {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.act-visual-row {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.act-visual-label {
		font-size: 10px;
		color: var(--text-muted);
		font-weight: 500;
		width: 20px;
		flex-shrink: 0;
	}

	.scene-blocks {
		display: flex;
		gap: 3px;
		flex-wrap: wrap;
	}

	.scene-block {
		border-radius: 2px;
		display: block;
		height: 14px;
		width: 14px;
		transition: opacity 0.15s;
	}
	.scene-block:hover { opacity: 0.8; }

	.act-visual-legend {
		display: flex;
		gap: 12px;
		margin-top: 8px;
		flex-wrap: wrap;
	}

	.legend-item {
		display: flex;
		align-items: center;
		gap: 4px;
		font-size: 10px;
		color: var(--text-muted);
	}

	.legend-dot {
		border-radius: 2px;
		display: inline-block;
		height: 8px;
		width: 8px;
	}

	/* ── Activité récente ───────────────────────────────────────── */
	.activity-list {
		display: flex;
		flex-direction: column;
		gap: 8px;
		list-style: none;
	}

	.activity-item {
		background: var(--surface-2);
		border-radius: var(--radius);
		padding: 10px 12px;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.activity-content {
		color: var(--text);
		font-family: var(--font-lit);
		font-size: 0.95rem;
		line-height: 1.5;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.activity-content:hover { color: var(--accent); }

	.activity-meta {
		display: flex;
		gap: 10px;
		align-items: center;
	}

	.activity-section {
		font-size: 10px;
		font-weight: 500;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--accent);
	}

	.activity-date {
		font-size: 11px;
		color: var(--text-muted);
	}
</style>
