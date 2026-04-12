<script lang="ts">
	// Distribution — section par pièce [SPEC-COMEDIENS]
	import { enhance } from '$app/forms';
	import { invalidate } from '$app/navigation';

	let { data } = $props();

	// ── Vue : par comédien ou par rôle ────────────────────────────
	type View = 'comedien' | 'role';
	let view = $state<View>('comedien');

	// ── Formulaire d'ajout ────────────────────────────────────────
	let adding = $state(false);
	let addComedianId = $state('');
	let addCharacterId = $state('');
	let addStatus = $state<'confirmé' | 'envisagé'>('envisagé');
	let addNotes = $state('');

	function refreshEnhance() {
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			await invalidate('app:distribution');
		};
	}

	function resetAdd() {
		adding = false;
		addComedianId = '';
		addCharacterId = '';
		addStatus = 'envisagé';
		addNotes = '';
	}

	// ── Vue par comédien : regroupement ───────────────────────────
	let byComedian = $derived.by(() => {
		const map = new Map<string, { comedianId: string; comedianName: string; entries: typeof data.distributions }>();
		for (const d of data.distributions) {
			if (!map.has(d.comedianId)) {
				map.set(d.comedianId, { comedianId: d.comedianId, comedianName: d.comedianName, entries: [] });
			}
			map.get(d.comedianId)!.entries.push(d);
		}
		return [...map.values()].sort((a, b) => a.comedianName.localeCompare(b.comedianName));
	});

	// ── Vue par rôle : regroupement ───────────────────────────────
	let byRole = $derived.by(() => {
		// Regrouper par characterId (null = sans rôle)
		const map = new Map<string | null, { characterId: string | null; characterName: string | null; entries: typeof data.distributions }>();
		for (const d of data.distributions) {
			const key = d.characterId ?? null;
			if (!map.has(key)) {
				map.set(key, { characterId: key, characterName: d.characterName ?? null, entries: [] });
			}
			map.get(key)!.entries.push(d);
		}
		// Trier : rôles nommés d'abord, sans rôle en dernier
		return [...map.values()].sort((a, b) => {
			if (!a.characterName) return 1;
			if (!b.characterName) return -1;
			return a.characterName.localeCompare(b.characterName);
		});
	});

	// ── Debounce notes ────────────────────────────────────────────
	const noteTimers = new Map<string, ReturnType<typeof setTimeout>>();

	function scheduleNotesSave(id: string, formEl: HTMLFormElement) {
		const t = noteTimers.get(id);
		if (t) clearTimeout(t);
		noteTimers.set(id, setTimeout(() => {
			formEl.requestSubmit();
			noteTimers.delete(id);
		}, 1200));
	}
</script>

<svelte:head>
	<title>Distribution — {data.project.title}</title>
</svelte:head>

<div class="dist-header">
	<h1>Distribution</h1>
	<div class="header-actions">
		<!-- Bascule de vue -->
		<div class="view-toggle">
			<button
				class="view-btn {view === 'comedien' ? 'active' : ''}"
				onclick={() => (view = 'comedien')}
			>Par comédien</button>
			<button
				class="view-btn {view === 'role' ? 'active' : ''}"
				onclick={() => (view = 'role')}
			>Par rôle</button>
		</div>
		<button class="btn-primary btn-sm" onclick={() => (adding = !adding)}>
			{adding ? 'Annuler' : '+ Ajouter'}
		</button>
	</div>
</div>

<!-- Formulaire d'ajout -->
{#if adding}
	<form
		method="POST"
		action="?/add"
		class="add-form"
		use:enhance={() => {
			return async ({ update }) => {
				resetAdd();
				await update();
				await invalidate('app:distribution');
			};
		}}
	>
		<div class="add-row">
			<select name="comedianId" bind:value={addComedianId} class="select" required>
				<option value="">— Comédien —</option>
				{#each data.allComedians as c}
					<option value={c.id}>{c.name}</option>
				{/each}
			</select>

			<select name="characterId" bind:value={addCharacterId} class="select">
				<option value="">— Rôle (optionnel) —</option>
				{#each data.allCharacters as c}
					<option value={c.id}>{c.name}</option>
				{/each}
			</select>

			<select name="status" bind:value={addStatus} class="select select-status">
				<option value="envisagé">Envisagé</option>
				<option value="confirmé">Confirmé</option>
			</select>
		</div>
		<div class="add-row">
			<input
				name="notes"
				bind:value={addNotes}
				class="input"
				placeholder="Notes (optionnel)"
			/>
			<button type="submit" class="btn-primary btn-sm" disabled={!addComedianId}>Ajouter</button>
		</div>
	</form>
{/if}

<!-- État vide -->
{#if data.distributions.length === 0 && !adding}
	<p class="empty-state">
		Aucune distribution définie.
		{#if data.allComedians.length === 0}
			<a href="/comediens">Créer des comédiens →</a>
		{/if}
	</p>
{/if}

<!-- ── Vue par comédien ──────────────────────────────────────── -->
{#if view === 'comedien' && byComedian.length > 0}
	<div class="groups">
		{#each byComedian as group}
			<div class="group">
				<div class="group-header">
					<a href="/comediens/{group.comedianId}" class="group-title">{group.comedianName}</a>
				</div>
				<ul class="entries">
					{#each group.entries as entry}
						<li class="entry">
							<span class="entry-char">
								{#if entry.characterName}
									{entry.characterName}
								{:else}
									<span class="entry-nochar">Sans rôle assigné</span>
								{/if}
							</span>

							<!-- Statut (soumission immédiate) -->
							<form method="POST" action="?/updateStatus" use:enhance={refreshEnhance}>
								<input type="hidden" name="id" value={entry.id} />
								<select
									name="status"
									class="entry-status-select entry-status--{entry.status}"
									onchange={(e) => e.currentTarget.form?.requestSubmit()}
								>
									<option value="envisagé" selected={entry.status === 'envisagé'}>Envisagé</option>
									<option value="confirmé" selected={entry.status === 'confirmé'}>Confirmé</option>
								</select>
							</form>

							<!-- Notes -->
							<form
								method="POST"
								action="?/updateNotes"
								use:enhance={() => async () => {}}
								oninput={(e) => scheduleNotesSave(entry.id, e.currentTarget)}
							>
								<input type="hidden" name="id" value={entry.id} />
								<input
									name="notes"
									class="entry-notes-input"
									value={entry.notes ?? ''}
									placeholder="Notes…"
								/>
							</form>

							<!-- Supprimer -->
							<form method="POST" action="?/delete" use:enhance={refreshEnhance}>
								<input type="hidden" name="id" value={entry.id} />
								<button type="submit" class="btn-icon" title="Retirer">×</button>
							</form>
						</li>
					{/each}
				</ul>
			</div>
		{/each}
	</div>
{/if}

<!-- ── Vue par rôle ──────────────────────────────────────────── -->
{#if view === 'role' && byRole.length > 0}
	<div class="groups">
		{#each byRole as group}
			<div class="group">
				<div class="group-header">
					<span class="group-title">
						{#if group.characterName}
							{group.characterName}
						{:else}
							<span class="entry-nochar">Sans rôle assigné</span>
						{/if}
					</span>
				</div>
				<ul class="entries">
					{#each group.entries as entry}
						<li class="entry">
							<a href="/comediens/{entry.comedianId}" class="entry-comedian">{entry.comedianName}</a>

							<!-- Statut -->
							<form method="POST" action="?/updateStatus" use:enhance={refreshEnhance}>
								<input type="hidden" name="id" value={entry.id} />
								<select
									name="status"
									class="entry-status-select entry-status--{entry.status}"
									onchange={(e) => e.currentTarget.form?.requestSubmit()}
								>
									<option value="envisagé" selected={entry.status === 'envisagé'}>Envisagé</option>
									<option value="confirmé" selected={entry.status === 'confirmé'}>Confirmé</option>
								</select>
							</form>

							<!-- Notes -->
							<form
								method="POST"
								action="?/updateNotes"
								use:enhance={() => async () => {}}
								oninput={(e) => scheduleNotesSave(entry.id, e.currentTarget)}
							>
								<input type="hidden" name="id" value={entry.id} />
								<input
									name="notes"
									class="entry-notes-input"
									value={entry.notes ?? ''}
									placeholder="Notes…"
								/>
							</form>

							<!-- Supprimer -->
							<form method="POST" action="?/delete" use:enhance={refreshEnhance}>
								<input type="hidden" name="id" value={entry.id} />
								<button type="submit" class="btn-icon" title="Retirer">×</button>
							</form>
						</li>
					{/each}
				</ul>
			</div>
		{/each}
	</div>
{/if}

<style>
	.dist-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 24px;
		gap: 16px;
	}

	.header-actions {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	/* ── Bascule de vue ──────────────────────────────────────────── */
	.view-toggle {
		display: flex;
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		overflow: hidden;
	}

	.view-btn {
		background: none;
		border: none;
		color: var(--text-muted);
		cursor: pointer;
		font-family: var(--font-ui);
		font-size: 12px;
		padding: 5px 12px;
		transition: background 0.1s, color 0.1s;
	}
	.view-btn:first-child { border-right: 1px solid var(--border); }
	.view-btn.active {
		background: color-mix(in srgb, var(--accent) 15%, var(--surface-2));
		color: var(--accent);
	}

	/* ── Formulaire d'ajout ──────────────────────────────────────── */
	.add-form {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-bottom: 24px;
		padding: 14px 16px;
	}

	.add-row {
		display: flex;
		gap: 8px;
		align-items: center;
		flex-wrap: wrap;
	}

	.select {
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		color: var(--text);
		font-family: var(--font-ui);
		font-size: 13px;
		outline: none;
		padding: 6px 10px;
		cursor: pointer;
	}
	.select:focus { border-color: var(--accent); }

	.select-status { width: auto; }

	/* ── État vide ───────────────────────────────────────────────── */
	.empty-state {
		color: var(--text-muted);
		margin-top: 48px;
		text-align: center;
	}
	.empty-state a { color: var(--accent); }

	/* ── Groupes ─────────────────────────────────────────────────── */
	.groups {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.group {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.group-header {
		padding: 0 0 4px;
		border-bottom: 1px solid var(--border);
		margin-bottom: 4px;
	}

	.group-title {
		font-family: var(--font-lit);
		font-size: 1.1rem;
		color: var(--text);
		transition: color 0.15s;
	}
	a.group-title:hover { color: var(--accent); }

	/* ── Entrées ─────────────────────────────────────────────────── */
	.entries {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.entry {
		display: flex;
		align-items: center;
		gap: 8px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		padding: 8px 12px;
	}

	.entry-char,
	.entry-comedian {
		flex: 1;
		font-size: 14px;
		min-width: 0;
	}

	a.entry-comedian {
		color: var(--text);
		transition: color 0.15s;
	}
	a.entry-comedian:hover { color: var(--accent); }

	.entry-nochar {
		color: var(--text-muted);
		font-style: italic;
		font-size: 13px;
	}

	.entry-status-select {
		background: transparent;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		cursor: pointer;
		font-family: var(--font-ui);
		font-size: 11px;
		font-weight: 500;
		outline: none;
		padding: 2px 6px;
	}
	.entry-status--confirmé {
		border-color: var(--status-done);
		color: var(--status-done);
	}
	.entry-status--envisagé {
		border-color: var(--status-dev);
		color: var(--status-dev);
	}
	.entry-status-select option { background: var(--surface-2); color: var(--text); }

	.entry-notes-input {
		background: none;
		border: none;
		border-bottom: 1px solid transparent;
		color: var(--text-muted);
		font-family: var(--font-ui);
		font-size: 12px;
		font-style: italic;
		outline: none;
		padding: 0;
		width: 160px;
		transition: border-color 0.15s;
	}
	.entry-notes-input:focus { border-color: var(--border); color: var(--text); }
	.entry-notes-input::placeholder { color: color-mix(in srgb, var(--text-muted) 50%, transparent); }

	.btn-icon {
		background: none;
		border: none;
		color: var(--text-muted);
		cursor: pointer;
		font-size: 18px;
		line-height: 1;
		padding: 2px 4px;
		transition: color 0.15s;
		flex-shrink: 0;
	}
	.btn-icon:hover { color: var(--text); }
</style>
