<script lang="ts">
	// Conducteur — script + cues techniques [SPEC-conducteur]
	import { enhance } from '$app/forms';
	import { invalidate } from '$app/navigation';
	import { untrack } from 'svelte';

	let { data } = $props();

	// ── Navigation de scènes (même logique que Rédaction) ─────────
	let orderedScenes = $derived.by(() => {
		const actPos = Object.fromEntries(data.acts.map((a) => [a.id, a.position]));
		return [...data.scenes].sort((a, b) => {
			const d = (actPos[a.actId] ?? 0) - (actPos[b.actId] ?? 0);
			return d !== 0 ? d : a.position - b.position;
		});
	});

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
	let nextScene = $derived(currentIdx < orderedScenes.length - 1 ? orderedScenes[currentIdx + 1] : null);

	// ── Blocs de la scène courante ────────────────────────────────
	let currentBlocks = $derived.by(() =>
		data.blocks
			.filter((b) => b.sceneId === currentSceneId)
			.sort((a, b) => a.position - b.position)
	);

	// ── Cues par bloc ─────────────────────────────────────────────
	function cuesForBlock(blockId: string) {
		return data.cues
			.filter((c) => c.scriptBlockId === blockId)
			.sort((a, b) => a.position - b.position);
	}

	// ── Layout (colonne | intercalé) ──────────────────────────────
	let layout = $state<'colonne' | 'intercalé'>(untrack(() => data.layout));

	let layoutFormEl: HTMLFormElement;
	let layoutValueInput: HTMLInputElement;

	function setLayout(v: 'colonne' | 'intercalé') {
		layout = v;
		layoutValueInput.value = v;
		layoutFormEl.requestSubmit();
	}

	// ── Lookup personnages ────────────────────────────────────────
	function charName(charId: string | null) {
		return charId ? (data.characters.find((c) => c.id === charId)?.name ?? null) : null;
	}

	function actLabel(actId: string) {
		const a = data.acts.find((x) => x.id === actId);
		if (!a) return '';
		return a.title ? `Acte ${a.number} — ${a.title}` : `Acte ${a.number}`;
	}

	// ── Formulaire d'ajout de cue ─────────────────────────────────
	let addingForBlock = $state<string | null>(null);
	let addType = $state('LX');
	let addNumber = $state('');
	let addDescription = $state('');
	let addNotes = $state('');
	let addHasStandby = $state(false);

	function openAddForm(blockId: string) {
		addingForBlock = blockId;
		addType = 'LX';
		addNumber = '';
		addDescription = '';
		addNotes = '';
		addHasStandby = false;
	}

	function closeAddForm() {
		addingForBlock = null;
	}

	// ── Édition d'un cue ──────────────────────────────────────────
	let editingCueId = $state<string | null>(null);

	function refreshEnhance() {
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			await invalidate('app:conducteur');
		};
	}
</script>

<svelte:head>
	<title>Conducteur — {data.project.title}</title>
</svelte:head>

<!-- Formulaire caché pour la préférence de layout -->
<form bind:this={layoutFormEl} method="POST" action="?/saveLayout" style="display:none"
      use:enhance={() => async () => {}}>
	<input bind:this={layoutValueInput} type="hidden" name="value" />
</form>

<!-- ── Barre de navigation ────────────────────────────────────── -->
<div class="cond-nav">
	<button
		class="nav-arrow"
		disabled={!prevScene}
		onclick={() => (currentSceneId = prevScene?.id ?? currentSceneId)}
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
	>→</button>

	{#if currentScene && currentAct}
		<span class="scene-indicator">
			{actLabel(currentAct.id)} · Scène {currentScene.number}
			{#if currentScene.title}<span class="scene-indicator-title">— {currentScene.title}</span>{/if}
		</span>
	{/if}

	<!-- Bascule de layout -->
	<div class="layout-toggle">
		<button
			class="layout-btn {layout === 'colonne' ? 'active' : ''}"
			onclick={() => setLayout('colonne')}
			title="Vue colonne"
		>⫿</button>
		<button
			class="layout-btn {layout === 'intercalé' ? 'active' : ''}"
			onclick={() => setLayout('intercalé')}
			title="Vue intercalée"
		>☰</button>
	</div>
</div>

{#if orderedScenes.length === 0}
	<p class="empty-state">Aucune scène. <a href="/{data.project.id}/structure">Créer la structure →</a></p>
{:else if currentBlocks.length === 0}
	<p class="empty-state">Cette scène n'a pas encore de script. <a href="/{data.project.id}/redaction">Rédiger →</a></p>
{:else}

<!-- ── Vue COLONNE ────────────────────────────────────────────── -->
{#if layout === 'colonne'}
<div class="cond-colonne">
	{#each currentBlocks as block (block.id)}
		{@const blockCues = cuesForBlock(block.id)}
		<div class="col-row" class:col-row--has-cue={blockCues.length > 0}>
			<!-- Colonne script -->
			<div class="col-script">
				{#if block.type === 'line'}
					{#if charName(block.characterId)}
						<span class="block-char">{charName(block.characterId)?.toUpperCase()}</span>
					{/if}
					<span class="block-line">{block.content || '…'}</span>
				{:else}
					<em class="block-dir">{block.content || '…'}</em>
				{/if}
			</div>

			<!-- Colonne cues -->
			<div class="col-cues">
				{#each blockCues as cue (cue.id)}
					{#if editingCueId === cue.id}
						<!-- Formulaire d'édition -->
						<form method="POST" action="?/updateCue"
							class="cue-edit-form"
							use:enhance={() => {
								return async ({ update }) => {
									editingCueId = null;
									await update();
									await invalidate('app:conducteur');
								};
							}}
						>
							<input type="hidden" name="id" value={cue.id} />
							<div class="cue-edit-row">
								<input name="type" class="cue-input cue-input--type" value={cue.type} placeholder="LX" />
								<input name="number" class="cue-input cue-input--number" value={cue.number} placeholder="1" />
								<input name="description" class="cue-input cue-input--desc" value={cue.description ?? ''} placeholder="Description" />
							</div>
							<div class="cue-edit-row">
								<input name="notes" class="cue-input cue-input--notes" value={cue.notes ?? ''} placeholder="Notes régisseur" />
								<label class="cue-standby-label">
									<input type="checkbox" name="hasStandby" value="1" checked={cue.hasStandby} />
									Stand-by
								</label>
								<button type="submit" class="btn-primary btn-xs">OK</button>
								<button type="button" class="btn-ghost btn-xs" onclick={() => (editingCueId = null)}>✕</button>
							</div>
						</form>
					{:else}
						<div class="cue cue--{cue.status === 'prêt' ? 'pret' : 'averifier'}">
							{#if cue.hasStandby}
								<span class="cue-stby">STBY</span>
							{/if}
							<span class="cue-type">{cue.type}</span>
							<span class="cue-number">{cue.number}</span>
							{#if cue.description}
								<span class="cue-desc">{cue.description}</span>
							{/if}
							<div class="cue-actions">
								<!-- Toggle statut -->
								<form method="POST" action="?/toggleStatus" use:enhance={refreshEnhance}>
									<input type="hidden" name="id" value={cue.id} />
									<button type="submit" class="cue-status-btn cue-status--{cue.status === 'prêt' ? 'pret' : 'averifier'}"
										title="Basculer le statut">
										{cue.status === 'prêt' ? '✓' : '?'}
									</button>
								</form>
								<button type="button" class="btn-icon-xs" onclick={() => (editingCueId = cue.id)} title="Modifier">✎</button>
								<form method="POST" action="?/deleteCue" use:enhance={refreshEnhance}>
									<input type="hidden" name="id" value={cue.id} />
									<button type="submit" class="btn-icon-xs" title="Supprimer">×</button>
								</form>
							</div>
						</div>
					{/if}
				{/each}

				<!-- Formulaire d'ajout -->
				{#if addingForBlock === block.id}
					<form method="POST" action="?/addCue"
						class="cue-add-form"
						use:enhance={() => {
							return async ({ update }) => {
								closeAddForm();
								await update();
								await invalidate('app:conducteur');
							};
						}}
					>
						<input type="hidden" name="scriptBlockId" value={block.id} />
						<input type="hidden" name="sceneId" value={block.sceneId} />
						<input type="hidden" name="hasStandby" value={addHasStandby ? '1' : '0'} />
						<div class="cue-edit-row">
							<input name="type" class="cue-input cue-input--type" bind:value={addType} placeholder="LX" />
							<input name="number" class="cue-input cue-input--number" bind:value={addNumber} placeholder="1" />
							<input name="description" class="cue-input cue-input--desc" bind:value={addDescription} placeholder="Description" />
						</div>
						<div class="cue-edit-row">
							<input name="notes" class="cue-input cue-input--notes" bind:value={addNotes} placeholder="Notes régisseur" />
							<label class="cue-standby-label">
								<input type="checkbox" bind:checked={addHasStandby} />
								Stand-by
							</label>
							<button type="submit" class="btn-primary btn-xs">Ajouter</button>
							<button type="button" class="btn-ghost btn-xs" onclick={closeAddForm}>✕</button>
						</div>
					</form>
				{:else}
					<button class="add-cue-btn" onclick={() => openAddForm(block.id)} title="Ajouter un cue">+</button>
				{/if}
			</div>
		</div>
	{/each}
</div>
{/if}

<!-- ── Vue INTERCALÉE ─────────────────────────────────────────── -->
{#if layout === 'intercalé'}
<div class="cond-intercale">
	{#each currentBlocks as block (block.id)}
		<!-- Bloc script -->
		<div class="int-block">
			<div class="int-script">
				{#if block.type === 'line'}
					{#if charName(block.characterId)}
						<span class="block-char">{charName(block.characterId)?.toUpperCase()}</span>
					{/if}
					<span class="block-line">{block.content || ''}</span>
				{:else}
					<em class="block-dir">{block.content || ''}</em>
				{/if}
			</div>
			<button class="add-cue-btn add-cue-btn--int" onclick={() => openAddForm(block.id)} title="Ajouter un cue">+</button>
		</div>

		<!-- Cues de ce bloc -->
		{#each cuesForBlock(block.id) as cue (cue.id)}
			<div class="int-cue-row">
				{#if editingCueId === cue.id}
					<form method="POST" action="?/updateCue"
						class="cue-edit-form cue-edit-form--int"
						use:enhance={() => {
							return async ({ update }) => {
								editingCueId = null;
								await update();
								await invalidate('app:conducteur');
							};
						}}
					>
						<input type="hidden" name="id" value={cue.id} />
						<input name="type" class="cue-input cue-input--type" value={cue.type} placeholder="LX" />
						<input name="number" class="cue-input cue-input--number" value={cue.number} placeholder="1" />
						<input name="description" class="cue-input cue-input--desc" value={cue.description ?? ''} placeholder="Description" />
						<input name="notes" class="cue-input cue-input--notes" value={cue.notes ?? ''} placeholder="Notes" />
						<label class="cue-standby-label">
							<input type="checkbox" name="hasStandby" value="1" checked={cue.hasStandby} />
							Stand-by
						</label>
						<button type="submit" class="btn-primary btn-xs">OK</button>
						<button type="button" class="btn-ghost btn-xs" onclick={() => (editingCueId = null)}>✕</button>
					</form>
				{:else}
					<div class="cue cue--{cue.status === 'prêt' ? 'pret' : 'averifier'}">
						{#if cue.hasStandby}
							<span class="cue-stby">STBY</span>
						{/if}
						<span class="cue-type">{cue.type}</span>
						<span class="cue-number">{cue.number}</span>
						{#if cue.description}
							<span class="cue-desc">{cue.description}</span>
						{/if}
						{#if cue.notes}
							<span class="cue-notes">{cue.notes}</span>
						{/if}
						<div class="cue-actions">
							<form method="POST" action="?/toggleStatus" use:enhance={refreshEnhance}>
								<input type="hidden" name="id" value={cue.id} />
								<button type="submit" class="cue-status-btn cue-status--{cue.status === 'prêt' ? 'pret' : 'averifier'}"
									title="Basculer le statut">
									{cue.status === 'prêt' ? '✓' : '?'}
								</button>
							</form>
							<button type="button" class="btn-icon-xs" onclick={() => (editingCueId = cue.id)} title="Modifier">✎</button>
							<form method="POST" action="?/deleteCue" use:enhance={refreshEnhance}>
								<input type="hidden" name="id" value={cue.id} />
								<button type="submit" class="btn-icon-xs" title="Supprimer">×</button>
							</form>
						</div>
					</div>
				{/if}
			</div>
		{/each}

		<!-- Formulaire d'ajout intercalé -->
		{#if addingForBlock === block.id}
			<div class="int-add-row">
				<form method="POST" action="?/addCue"
					class="cue-add-form"
					use:enhance={() => {
						return async ({ update }) => {
							closeAddForm();
							await update();
							await invalidate('app:conducteur');
						};
					}}
				>
					<input type="hidden" name="scriptBlockId" value={block.id} />
					<input type="hidden" name="sceneId" value={block.sceneId} />
					<input type="hidden" name="hasStandby" value={addHasStandby ? '1' : '0'} />
					<input name="type" class="cue-input cue-input--type" bind:value={addType} placeholder="LX" />
					<input name="number" class="cue-input cue-input--number" bind:value={addNumber} placeholder="1" />
					<input name="description" class="cue-input cue-input--desc" bind:value={addDescription} placeholder="Description" />
					<input name="notes" class="cue-input cue-input--notes" bind:value={addNotes} placeholder="Notes" />
					<label class="cue-standby-label">
						<input type="checkbox" bind:checked={addHasStandby} />
						Stand-by
					</label>
					<button type="submit" class="btn-primary btn-xs">Ajouter</button>
					<button type="button" class="btn-ghost btn-xs" onclick={closeAddForm}>✕</button>
				</form>
			</div>
		{/if}
	{/each}
</div>
{/if}

{/if}

<style>
	/* ── Navigation ──────────────────────────────────────────────── */
	.cond-nav {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 24px;
		padding-bottom: 16px;
		border-bottom: 1px solid var(--border);
		flex-wrap: wrap;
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

	/* ── Bascule de layout ───────────────────────────────────────── */
	.layout-toggle {
		display: flex;
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		overflow: hidden;
		margin-left: auto;
	}

	.layout-btn {
		background: none;
		border: none;
		color: var(--text-muted);
		cursor: pointer;
		font-size: 14px;
		padding: 4px 10px;
		transition: background 0.1s, color 0.1s;
		line-height: 1;
	}
	.layout-btn:first-child { border-right: 1px solid var(--border); }
	.layout-btn.active {
		background: color-mix(in srgb, var(--accent) 15%, var(--surface-2));
		color: var(--accent);
	}

	/* ── États vides ─────────────────────────────────────────────── */
	.empty-state {
		color: var(--text-muted);
		margin-top: 48px;
		text-align: center;
	}
	.empty-state a { color: var(--accent); }

	/* ── Blocs de script (commun) ────────────────────────────────── */
	.block-char {
		font-size: 11px;
		font-weight: 600;
		letter-spacing: 0.08em;
		color: var(--text-muted);
		display: block;
		margin-bottom: 2px;
	}

	.block-line {
		font-family: var(--font-lit);
		font-size: 0.95rem;
		line-height: 1.6;
		color: var(--text);
	}

	.block-dir {
		color: var(--text-muted);
		font-family: var(--font-lit);
		font-size: 0.9rem;
		line-height: 1.5;
	}

	/* ── Cue (commun) ────────────────────────────────────────────── */
	.cue {
		display: flex;
		align-items: center;
		gap: 5px;
		border-left: 2px solid;
		border-radius: 0 var(--radius) var(--radius) 0;
		font-size: 12px;
		padding: 4px 8px;
		flex-wrap: wrap;
	}

	.cue--pret {
		background: color-mix(in srgb, var(--status-done) 8%, var(--surface));
		border-color: var(--status-done);
	}
	.cue--averifier {
		background: color-mix(in srgb, var(--status-dev) 8%, var(--surface));
		border-color: var(--status-dev);
	}

	.cue-stby {
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.08em;
		color: var(--text-muted);
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: 3px;
		padding: 1px 4px;
	}

	.cue-type {
		font-weight: 700;
		font-size: 11px;
		letter-spacing: 0.06em;
	}
	.cue--pret .cue-type { color: var(--status-done); }
	.cue--averifier .cue-type { color: var(--status-dev); }

	.cue-number {
		font-weight: 600;
		font-size: 12px;
		min-width: 16px;
	}

	.cue-desc {
		color: var(--text);
		flex: 1;
	}

	.cue-notes {
		color: var(--text-muted);
		font-style: italic;
		font-size: 11px;
		width: 100%;
	}

	.cue-actions {
		display: flex;
		align-items: center;
		gap: 2px;
		margin-left: auto;
	}

	.cue-status-btn {
		background: none;
		border: 1px solid;
		border-radius: 50%;
		cursor: pointer;
		font-size: 10px;
		font-weight: 700;
		width: 18px;
		height: 18px;
		display: flex;
		align-items: center;
		justify-content: center;
		line-height: 1;
		transition: opacity 0.15s;
	}
	.cue-status-btn:hover { opacity: 0.7; }
	.cue-status--pret { border-color: var(--status-done); color: var(--status-done); }
	.cue-status--averifier { border-color: var(--status-dev); color: var(--status-dev); }

	.btn-icon-xs {
		background: none;
		border: none;
		color: var(--text-muted);
		cursor: pointer;
		font-size: 13px;
		line-height: 1;
		padding: 1px 3px;
		transition: color 0.15s;
	}
	.btn-icon-xs:hover { color: var(--text); }

	.add-cue-btn {
		background: none;
		border: 1px dashed var(--border);
		border-radius: var(--radius);
		color: var(--text-muted);
		cursor: pointer;
		font-size: 13px;
		padding: 1px 8px;
		transition: border-color 0.15s, color 0.15s;
	}
	.add-cue-btn:hover { border-color: var(--accent); color: var(--accent); }

	/* ── Formulaires cue ─────────────────────────────────────────── */
	.cue-edit-form {
		display: flex;
		flex-direction: column;
		gap: 5px;
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		padding: 8px;
	}

	.cue-add-form {
		display: flex;
		flex-wrap: wrap;
		gap: 5px;
		background: color-mix(in srgb, var(--accent) 5%, var(--surface-2));
		border: 1px dashed var(--accent);
		border-radius: var(--radius);
		padding: 8px;
	}

	.cue-edit-row {
		display: flex;
		gap: 5px;
		align-items: center;
		flex-wrap: wrap;
	}

	.cue-input {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		color: var(--text);
		font-family: var(--font-ui);
		font-size: 12px;
		outline: none;
		padding: 3px 7px;
	}
	.cue-input:focus { border-color: var(--accent); }
	.cue-input--type   { width: 50px; }
	.cue-input--number { width: 50px; }
	.cue-input--desc   { flex: 1; min-width: 100px; }
	.cue-input--notes  { flex: 1; min-width: 100px; }

	.cue-standby-label {
		display: flex;
		align-items: center;
		gap: 4px;
		font-size: 12px;
		color: var(--text-muted);
		cursor: pointer;
		white-space: nowrap;
	}
	.cue-standby-label input[type='checkbox'] { accent-color: var(--accent); }

	/* ── Vue COLONNE ─────────────────────────────────────────────── */
	.cond-colonne {
		display: flex;
		flex-direction: column;
		gap: 0;
	}

	.col-row {
		display: grid;
		grid-template-columns: 1fr 340px;
		gap: 0;
		border-bottom: 1px solid color-mix(in srgb, var(--border) 40%, transparent);
		padding: 8px 0;
		align-items: start;
	}
	.col-row:last-child { border-bottom: none; }
	.col-row--has-cue { background: color-mix(in srgb, var(--accent) 2%, transparent); }

	.col-script {
		padding: 4px 12px 4px 0;
	}

	.col-cues {
		border-left: 1px solid var(--border);
		padding: 4px 0 4px 12px;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	/* ── Vue INTERCALÉE ──────────────────────────────────────────── */
	.cond-intercale {
		display: flex;
		flex-direction: column;
		gap: 0;
	}

	.int-block {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		padding: 6px 0;
		border-bottom: 1px solid color-mix(in srgb, var(--border) 30%, transparent);
	}

	.int-script {
		flex: 1;
	}

	.add-cue-btn--int {
		flex-shrink: 0;
		margin-top: 2px;
	}

	.int-cue-row {
		padding: 4px 0 4px 24px;
	}

	.int-add-row {
		padding: 4px 0 4px 24px;
		margin-bottom: 4px;
	}

	.cue-edit-form--int {
		flex-direction: row;
		flex-wrap: wrap;
		align-items: center;
	}
</style>
