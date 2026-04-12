<script lang="ts">
	// Fiche comédien [SPEC-COMEDIENS]
	import { enhance } from '$app/forms';

	let { data } = $props();

	// ── Auto-save debounced ────────────────────────────────────────
	let saveTimer: ReturnType<typeof setTimeout> | null = null;
	let formEl: HTMLFormElement;

	function scheduleSave() {
		if (saveTimer) clearTimeout(saveTimer);
		saveTimer = setTimeout(() => {
			formEl?.requestSubmit();
			saveTimer = null;
		}, 1200);
	}

	// Pièces et rôles : regroupés par projet
	let byProject = $derived.by(() => {
		const map = new Map<string, { projectTitle: string; entries: typeof data.distributions }>();
		for (const d of data.distributions) {
			if (!map.has(d.projectId)) {
				map.set(d.projectId, { projectTitle: d.projectTitle, entries: [] });
			}
			map.get(d.projectId)!.entries.push(d);
		}
		return [...map.values()];
	});
</script>

<svelte:head>
	<title>{data.comedian.name} — Comédiens</title>
</svelte:head>

<div class="fiche-page">
	<div class="page-header">
		<a href="/comediens" class="back-link">← Comédiens</a>
	</div>

	<!-- Formulaire principal — auto-save debounced -->
	<form
		bind:this={formEl}
		method="POST"
		action="?/update"
		use:enhance={() => async () => {}}
		oninput={scheduleSave}
	>
		<div class="comedian-name-field">
			<input
				name="name"
				class="name-input"
				value={data.comedian.name}
				placeholder="Nom du comédien"
				aria-label="Nom du comédien"
			/>
		</div>

		<div class="fields">
			<div class="field-row">
				<div class="field">
					<label for="age_range">Tranche d'âge</label>
					<input
						id="age_range"
						name="age_range"
						class="input"
						value={data.comedian.ageRange ?? ''}
						placeholder="ex : 30–45"
					/>
				</div>
				<div class="field">
					<label for="physique">Physique</label>
					<input
						id="physique"
						name="physique"
						class="input"
						value={data.comedian.physique ?? ''}
						placeholder="Description physique"
					/>
				</div>
			</div>

			<div class="field">
				<label for="preferred_roles">Rôles de prédilection / registre de jeu</label>
				<textarea
					id="preferred_roles"
					name="preferred_roles"
					class="textarea"
					rows="3"
					placeholder="Rôles dans lesquels il excelle, registre dramatique…"
				>{data.comedian.preferredRoles ?? ''}</textarea>
			</div>

			<div class="field">
				<label for="training">Formation / expérience</label>
				<textarea
					id="training"
					name="training"
					class="textarea"
					rows="3"
					placeholder="Formations, compagnies, spectacles marquants…"
				>{data.comedian.training ?? ''}</textarea>
			</div>

			<div class="field">
				<label for="notes">Notes libres</label>
				<textarea
					id="notes"
					name="notes"
					class="textarea"
					rows="4"
					placeholder="Observations, impressions, remarques…"
				>{data.comedian.notes ?? ''}</textarea>
			</div>
		</div>
	</form>

	<!-- Pièces et rôles -->
	<section class="dist-section">
		<h2 class="section-title">Pièces et rôles</h2>

		{#if byProject.length === 0}
			<p class="empty-state">Ce comédien n'est encore distribué dans aucune pièce.</p>
		{:else}
			<div class="dist-list">
				{#each byProject as group}
					<div class="dist-group">
						<h3 class="dist-project">{group.projectTitle}</h3>
						<ul class="dist-entries">
							{#each group.entries as entry}
								<li class="dist-entry">
									{#if entry.characterName}
									<span class="dist-char">{entry.characterName}</span>
								{:else}
									<span class="dist-char dist-nochar">Sans rôle assigné</span>
								{/if}
									<span class="dist-status dist-status--{entry.status}">
										{entry.status}
									</span>
									{#if entry.notes}
										<span class="dist-notes">{entry.notes}</span>
									{/if}
								</li>
							{/each}
						</ul>
					</div>
				{/each}
			</div>
		{/if}
	</section>
</div>

<style>
	.fiche-page {
		max-width: 720px;
		margin: 0 auto;
		padding: 40px 24px;
	}

	.page-header {
		margin-bottom: 24px;
	}

	.back-link {
		color: var(--text-muted);
		font-size: 13px;
		transition: color 0.15s;
	}
	.back-link:hover { color: var(--text); }

	/* ── Nom ─────────────────────────────────────────────────────── */
	.comedian-name-field {
		margin-bottom: 28px;
	}

	.name-input {
		background: none;
		border: none;
		border-bottom: 1px solid var(--border);
		color: var(--text);
		font-family: var(--font-lit);
		font-size: 2rem;
		outline: none;
		padding: 0 0 6px;
		width: 100%;
		transition: border-color 0.15s;
	}
	.name-input:focus { border-color: var(--accent); }
	.name-input::placeholder { color: var(--text-muted); }

	/* ── Champs ──────────────────────────────────────────────────── */
	.fields {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.field-row {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 16px;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	label {
		color: var(--text-muted);
		font-size: 11px;
		text-transform: uppercase;
		letter-spacing: 0.06em;
	}

	/* ── Section distribution ────────────────────────────────────── */
	.dist-section {
		border-top: 1px solid var(--border);
		margin-top: 40px;
		padding-top: 32px;
	}

	.section-title {
		font-family: var(--font-lit);
		font-size: 1.1rem;
		margin-bottom: 20px;
	}

	.empty-state {
		color: var(--text-muted);
		font-size: 14px;
	}

	.dist-list {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.dist-group { display: block; }

	.dist-project {
		font-size: 13px;
		font-weight: 500;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
		margin-bottom: 8px;
	}

	.dist-entries {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.dist-entry {
		display: flex;
		align-items: baseline;
		gap: 10px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		padding: 8px 12px;
	}

	.dist-char {
		font-family: var(--font-lit);
		font-size: 1rem;
		flex: 1;
	}

	.dist-nochar {
		color: var(--text-muted);
		font-style: italic;
		font-size: 0.9rem;
	}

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
