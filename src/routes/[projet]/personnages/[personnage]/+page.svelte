<script lang="ts">
	// Fiche personnage — [SPEC-5]
	import { enhance } from '$app/forms';
	import { invalidate, beforeNavigate, goto } from '$app/navigation';

	let { data } = $props();

	let formEl: HTMLFormElement | undefined;
	let saveTimer: ReturnType<typeof setTimeout> | null = null;
	let saving = $state(false);
	let saved = $state(false);
	let isDirty = $state(false);
	let pendingNav: string | null = null;

	let showAddRelation = $state(false);
	let showDeleteConfirm = $state(false);

	function statusSlug(s: string) {
		return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '-');
	}

	// Déclenche une sauvegarde automatique 1.5s après la dernière frappe
	function scheduleSave() {
		isDirty = true;
		saved = false;
		if (saveTimer) clearTimeout(saveTimer);
		saveTimer = setTimeout(() => formEl?.requestSubmit(), 1500);
	}

	// Si l'utilisateur quitte la page avec des modifications non enregistrées,
	// on annule la navigation, on sauvegarde immédiatement, puis on navigue.
	beforeNavigate(({ cancel, to }) => {
		if (isDirty && to?.url) {
			cancel();
			if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
			pendingNav = to.url.href;
			formEl?.requestSubmit();
		}
	});

	// ── Assistance IA ─────────────────────────────────────────────
	type AiResult =
		| { format: 'text'; content: string }
		| { format: 'list'; items: { content: string }[] }
		| { format: 'script_blocks'; blocks: { type: string; character?: string; content: string }[] };

	let aiPanel = $state(false);
	let aiLoading = $state<string | null>(null);
	let aiResult = $state<AiResult | null>(null);
	let aiError = $state<string | null>(null);

	async function callAi(action: string) {
		aiLoading = action;
		aiResult = null;
		aiError = null;
		try {
			const res = await fetch(`/${data.project.id}/ia`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ action, context: { characterId: data.character.id } }),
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
	<title>{data.character.name} — {data.project.title}</title>
</svelte:head>

<div class="fiche-header">
	<a href="/{data.project.id}/personnages" class="back-link">← Personnages</a>
	<div class="fiche-header-actions">
		<span class="save-status">
			{#if saving}
				Enregistrement…
			{:else if isDirty}
				Modifications non enregistrées
			{:else if saved}
				Enregistré ✓
			{/if}
		</span>
		<!-- form="fiche-form" lie ce bouton au formulaire sans qu'il soit à l'intérieur -->
		<button type="submit" form="fiche-form" class="btn-primary btn-sm" disabled={saving}>
			Enregistrer
		</button>
		{#if showDeleteConfirm}
			<div class="delete-confirm">
				<span>Supprimer définitivement ?</span>
				<form method="POST" action="?/delete" use:enhance>
					<button type="submit" class="btn-danger">Confirmer</button>
				</form>
				<button class="btn-ghost btn-sm" onclick={() => (showDeleteConfirm = false)}>Annuler</button>
			</div>
		{:else}
			<button class="btn-ghost btn-sm" onclick={() => (showDeleteConfirm = true)}>
				Supprimer
			</button>
		{/if}
	</div>
</div>

<!-- Formulaire principal — auto-save debounced [SPEC-persistance] -->
<form
	id="fiche-form"
	bind:this={formEl}
	method="POST"
	action="?/update"
	class="fiche-form"
	oninput={scheduleSave}
	use:enhance={() => {
		saving = true;
		// Pas d'update() ni d'invalidate() → pas de re-render → pas de perte de focus
		return async () => {
			isDirty = false;
			saving = false;
			saved = true;
			setTimeout(() => (saved = false), 2000);
			// Navigation différée si l'utilisateur avait tenté de partir
			if (pendingNav) {
				const dest = pendingNav;
				pendingNav = null;
				await goto(dest);
			}
		};
	}}
>
	<!-- Identité -->
	<section class="fiche-section">
		<h2 class="section-title">Identité</h2>
		<div class="fields-grid">
			<div class="field field--full">
				<label for="name">Nom</label>
				<input id="name" name="name" class="input" value={data.character.name} />
			</div>
			<div class="field">
				<label for="aliases">Pseudonymes / surnoms</label>
				<input id="aliases" name="aliases" class="input" value={data.character.aliases ?? ''} placeholder="séparés par des virgules" />
			</div>
			<div class="field">
				<label for="role">Rôle dans la pièce</label>
				<input id="role" name="role" class="input" value={data.character.role ?? ''} placeholder="Protagoniste, antagoniste…" />
			</div>
			<div class="field">
				<label for="age">Âge / époque</label>
				<input id="age" name="age" class="input" value={data.character.age ?? ''} />
			</div>
			<div class="field">
				<label for="actorName">Comédien·ne</label>
				<input id="actorName" name="actorName" class="input" value={data.character.actorName ?? ''} />
			</div>
		</div>
	</section>

	<!-- Description physique -->
	<section class="fiche-section">
		<h2 class="section-title">Description physique</h2>
		<textarea name="physicalDescription" class="textarea" rows="3">{data.character.physicalDescription ?? ''}</textarea>
	</section>

	<!-- Intériorité -->
	<section class="fiche-section">
		<h2 class="section-title">Intériorité</h2>
		<div class="field">
			<label for="psychology">Psychologie</label>
			<textarea id="psychology" name="psychology" class="textarea" rows="3">{data.character.psychology ?? ''}</textarea>
		</div>
		<div class="fields-grid fields-grid--2col" style="margin-top: 16px;">
			<div class="field">
				<label for="desire">Désir <span class="label-hint">(objectif conscient)</span></label>
				<textarea id="desire" name="desire" class="textarea" rows="2">{data.character.desire ?? ''}</textarea>
			</div>
			<div class="field">
				<label for="need">Besoin <span class="label-hint">(enjeu inconscient)</span></label>
				<textarea id="need" name="need" class="textarea" rows="2">{data.character.need ?? ''}</textarea>
			</div>
		</div>
	</section>

	<!-- Arc narratif -->
	<section class="fiche-section">
		<h2 class="section-title">Arc narratif</h2>
		<textarea name="arc" class="textarea" rows="3">{data.character.arc ?? ''}</textarea>
	</section>

	<!-- Notes libres -->
	<section class="fiche-section">
		<h2 class="section-title">Notes libres</h2>
		<textarea name="notes" class="textarea" rows="4">{data.character.notes ?? ''}</textarea>
	</section>

</form>

<!-- Relations -->
<section class="fiche-section">
	<div class="section-header-row">
		<h2 class="section-title">Relations</h2>
		{#if data.otherCharacters.length > 0}
			<button
				class="btn-ghost btn-sm"
				onclick={() => (showAddRelation = !showAddRelation)}
			>
				{showAddRelation ? 'Annuler' : '+ Ajouter'}
			</button>
		{/if}
	</div>

	{#if data.relations.length === 0 && !showAddRelation}
		<p class="empty-hint">Aucune relation définie.</p>
	{:else}
		<ul class="relations-list">
			{#each data.relations as rel (rel.id)}
				<li class="relation-item">
					<a href="/{data.project.id}/personnages/{rel.targetCharacterId}" class="relation-target">
						{rel.targetName}
					</a>
					<span class="relation-type">{rel.relationshipType}</span>
					{#if rel.description}
						<span class="relation-desc">{rel.description}</span>
					{/if}
					<form method="POST" action="?/deleteRelation" use:enhance class="relation-delete">
						<input type="hidden" name="id" value={rel.id} />
						<button type="submit" class="btn-icon" title="Supprimer">×</button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}

	{#if showAddRelation && data.otherCharacters.length > 0}
		<form
			method="POST"
			action="?/addRelation"
			class="add-relation-form"
			use:enhance={() => {
				return async ({ update }) => {
					showAddRelation = false;
					await update();
					await invalidate('app:characters');
				};
			}}
		>
			<select name="targetCharacterId" class="input">
				{#each data.otherCharacters as char}
					<option value={char.id}>{char.name}</option>
				{/each}
			</select>
			<input
				name="relationshipType"
				class="input"
				placeholder="Type (ennemi de, amoureux de…)"
				required
			/>
			<input name="description" class="input" placeholder="Description (optionnel)" />
			<button type="submit" class="btn-primary btn-sm">Ajouter</button>
		</form>
	{/if}
</section>

<!-- Répliques associées — [SPEC-5 cross-link] -->
<section class="fiche-section">
	<h2 class="section-title">Répliques associées</h2>
	{#if data.characterLines.length === 0}
		<p class="empty-hint">Aucune réplique attribuée à ce personnage.</p>
	{:else}
		<ul class="crosslink-list">
			{#each data.characterLines as line}
				<li class="crosslink-item">
					<a href="/{data.project.id}/repliques" class="crosslink-content">
						{line.content.slice(0, 100)}{line.content.length > 100 ? '…' : ''}
					</a>
					<span class="crosslink-badge crosslink-badge--{statusSlug(line.status)}">{line.status}</span>
				</li>
			{/each}
		</ul>
		<a href="/{data.project.id}/repliques" class="crosslink-more">
			Voir toutes les répliques →
		</a>
	{/if}
</section>

<!-- Scènes où il apparaît — [SPEC-4 cross-link] -->
<section class="fiche-section">
	<h2 class="section-title">Scènes où il apparaît</h2>
	{#if data.characterScenes.length === 0}
		<p class="empty-hint">Ce personnage n'est assigné à aucune scène.</p>
	{:else}
		<ul class="crosslink-list">
			{#each data.characterScenes as s}
				<li class="crosslink-item">
					<a href="/{data.project.id}/structure" class="crosslink-scene">
						<span class="scene-ref">Acte {s.actNumber} · Sc. {s.sceneNumber}</span>
						{#if s.sceneTitle}
							<span class="scene-title-text">{s.sceneTitle}</span>
						{/if}
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<!-- Distribution — [SPEC-COMEDIENS cross-link] -->
<section class="fiche-section">
	<h2 class="section-title">Distribution</h2>
	{#if data.characterDistributions.length === 0}
		<p class="empty-hint">
			Aucun comédien assigné à ce rôle.
			<a href="/{data.project.id}/distribution">Gérer la distribution →</a>
		</p>
	{:else}
		<ul class="dist-list">
			{#each data.characterDistributions as d}
				<li class="dist-item">
					<a href="/comediens/{d.comedianId}" class="dist-comedian">{d.comedianName}</a>
					<span class="dist-status dist-status--{d.status}">{d.status}</span>
					{#if d.notes}
						<span class="dist-notes">{d.notes}</span>
					{/if}
				</li>
			{/each}
		</ul>
		<a href="/{data.project.id}/distribution" class="crosslink-more">
			Gérer la distribution →
		</a>
	{/if}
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
				<button class="ai-btn" onclick={() => callAi('ch_deepen')} disabled={!!aiLoading}>
					{aiLoading === 'ch_deepen' ? '…' : 'Approfondis la psychologie'}
				</button>
				<button class="ai-btn" onclick={() => callAi('ch_contradiction')} disabled={!!aiLoading}>
					{aiLoading === 'ch_contradiction' ? '…' : 'Contradiction principale'}
				</button>
				<button class="ai-btn" onclick={() => callAi('ch_arc')} disabled={!!aiLoading}>
					{aiLoading === 'ch_arc' ? '…' : 'Arc scène par scène'}
				</button>
				<button class="ai-btn" onclick={() => callAi('ch_tensions')} disabled={!!aiLoading}>
					{aiLoading === 'ch_tensions' ? '…' : 'Tensions relationnelles'}
				</button>
			</div>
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
	.fiche-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 32px;
		gap: 16px;
	}

	.fiche-header-actions {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.back-link {
		color: var(--text-muted);
		font-size: 13px;
		transition: color 0.15s;
	}
	.back-link:hover { color: var(--text); }

	.delete-confirm {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 13px;
		color: var(--text-muted);
	}

	.btn-danger {
		background: #7a2020;
		border: none;
		border-radius: var(--radius);
		color: #f0c0c0;
		cursor: pointer;
		font-size: 12px;
		padding: 4px 10px;
	}
	.btn-danger:hover { background: #922828; }

	.fiche-form {
		display: flex;
		flex-direction: column;
		gap: 0;
	}

	.fiche-section {
		border-top: 1px solid var(--border);
		padding: 24px 0;
	}
	.fiche-section--muted { opacity: 0.5; }

	.section-header-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 16px;
	}

	.section-title {
		font-size: 0.75rem;
		font-family: var(--font-ui);
		font-weight: 500;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--text-muted);
		margin-bottom: 16px;
	}
	.section-header-row .section-title { margin-bottom: 0; }

	.fields-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 12px;
	}
	.fields-grid--2col { grid-template-columns: 1fr 1fr; }

	.field { display: flex; flex-direction: column; gap: 6px; }
	.field--full { grid-column: 1 / -1; }

	label {
		font-size: 12px;
		color: var(--text-muted);
	}
	.label-hint {
		font-style: italic;
		opacity: 0.7;
	}

	.textarea {
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		color: var(--text);
		font-family: var(--font-ui);
		font-size: 14px;
		line-height: 1.6;
		padding: 8px 12px;
		resize: vertical;
		width: 100%;
		outline: none;
		transition: border-color 0.15s;
	}
	.textarea:focus { border-color: var(--accent); }

	.save-status {
		font-size: 12px;
		color: var(--text-muted);
	}

	/* Relations */
	.relations-list {
		display: flex;
		flex-direction: column;
		gap: 6px;
		list-style: none;
		margin-bottom: 12px;
	}

	.relation-item {
		background: var(--surface-2);
		border-radius: var(--radius);
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 12px;
		font-size: 13px;
	}

	.relation-target {
		font-family: var(--font-lit);
		font-size: 1rem;
		color: var(--accent);
		flex-shrink: 0;
	}
	.relation-target:hover { text-decoration: underline; }

	.relation-type {
		color: var(--text-muted);
		font-style: italic;
		flex-shrink: 0;
	}

	.relation-desc {
		color: var(--text-muted);
		flex: 1;
		font-size: 12px;
	}

	.relation-delete {
		margin-left: auto;
	}

	.btn-icon {
		background: none;
		border: none;
		color: var(--text-muted);
		cursor: pointer;
		font-size: 16px;
		line-height: 1;
		padding: 2px 4px;
		transition: color 0.15s;
	}
	.btn-icon:hover { color: var(--text); }

	.add-relation-form {
		display: flex;
		gap: 8px;
		align-items: center;
		flex-wrap: wrap;
		margin-top: 12px;
	}
	.add-relation-form .input { flex: 1; min-width: 140px; }

	.empty-hint {
		color: var(--text-muted);
		font-size: 13px;
	}

	/* ── Sections cross-link ──────────────────────────────────────── */
	.crosslink-list {
		display: flex;
		flex-direction: column;
		gap: 6px;
		list-style: none;
	}

	.crosslink-item {
		display: flex;
		align-items: baseline;
		gap: 10px;
		background: var(--surface-2);
		border-radius: var(--radius);
		padding: 7px 12px;
		font-size: 13px;
	}

	.crosslink-content {
		flex: 1;
		color: var(--text);
		font-family: var(--font-lit);
		font-size: 0.95rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.crosslink-content:hover { color: var(--accent); }

	.crosslink-badge {
		flex-shrink: 0;
		font-size: 11px;
		font-weight: 500;
		padding: 1px 7px;
		border-radius: 10px;
		border: 1px solid var(--border);
		color: var(--text-muted);
	}
	.crosslink-badge--brouillon   { color: var(--text-muted); }
	.crosslink-badge--a-integrer  { color: var(--status-dev); border-color: var(--status-dev); }
	.crosslink-badge--integree    { color: var(--status-done); border-color: var(--status-done); }
	.crosslink-badge--abandonnee  { color: #c08080; border-color: #7a4040; }

	.crosslink-scene {
		display: flex;
		align-items: baseline;
		gap: 8px;
		color: var(--text);
	}
	.crosslink-scene:hover { color: var(--accent); }

	.scene-ref {
		font-size: 11px;
		color: var(--accent);
		font-weight: 500;
		flex-shrink: 0;
	}

	.scene-title-text {
		font-family: var(--font-lit);
		font-size: 0.95rem;
		color: var(--text);
	}

	.crosslink-more {
		display: inline-block;
		margin-top: 8px;
		font-size: 12px;
		color: var(--text-muted);
		transition: color 0.15s;
	}
	.crosslink-more:hover { color: var(--accent); }

	/* ── Distribution (cross-link) ──────────────────────────────── */
	.dist-list {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 4px;
		margin-bottom: 8px;
	}

	.dist-item {
		display: flex;
		align-items: center;
		gap: 10px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		padding: 7px 12px;
	}

	.dist-comedian {
		font-family: var(--font-lit);
		font-size: 1rem;
		flex: 1;
		color: var(--text);
		transition: color 0.15s;
	}
	.dist-comedian:hover { color: var(--accent); }

	.dist-status {
		font-size: 11px;
		padding: 2px 8px;
		border-radius: 10px;
		font-weight: 500;
	}
	.dist-status--confirmé {
		background: color-mix(in srgb, var(--status-done) 15%, transparent);
		color: var(--status-done);
	}
	.dist-status--envisagé {
		background: color-mix(in srgb, var(--status-dev) 15%, transparent);
		color: var(--status-dev);
	}

	.dist-notes {
		color: var(--text-muted);
		font-size: 12px;
		font-style: italic;
	}
</style>
