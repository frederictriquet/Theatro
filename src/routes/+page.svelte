<script lang="ts">
	// Page d'accueil — liste des projets [SPEC-1]
	import { enhance } from '$app/forms';

	let { data } = $props();

	const STATUSES = [
		'En développement',
		"En cours d'écriture",
		'En révision',
		'Terminée',
	] as const;

	// Slugifie le statut pour la classe CSS
	function statusClass(status: string) {
		return status
			.toLowerCase()
			.replace(/'/g, '')
			.replace(/\s+/g, '-');
	}

	let activeProjects = $derived(data.projects.filter((p) => !p.archived));
	let archivedProjects = $derived(data.projects.filter((p) => p.archived));

	let showArchived = $state(false);
	let creatingProject = $state(false);
	let newTitle = $state('');
	let editingId = $state<string | null>(null);
	let editTitle = $state('');

	function startEdit(project: (typeof data.projects)[0]) {
		editingId = project.id;
		editTitle = project.title;
	}
	function cancelEdit() {
		editingId = null;
		editTitle = '';
	}
</script>

<svelte:head>
	<title>Atelier Dramatique</title>
</svelte:head>

<div class="home">
	<header class="home-header">
		<h1 class="brand">Atelier Dramatique</h1>
		<div class="header-actions">
			<a href="/comediens" class="btn-ghost btn-sm">Comédiens</a>
			<button class="btn-primary" onclick={() => (creatingProject = true)}>
				Nouveau projet
			</button>
		</div>
	</header>

	{#if creatingProject}
		<form
			method="POST"
			action="?/create"
			class="new-project-form"
			use:enhance={() => {
				return ({ update }) => {
					creatingProject = false;
					newTitle = '';
					update();
				};
			}}
		>
			<input
				name="title"
				bind:value={newTitle}
				placeholder="Titre de la pièce"
				class="input"
				autofocus
			/>
			<button type="submit" class="btn-primary">Créer</button>
			<button
				type="button"
				class="btn-ghost"
				onclick={() => {
					creatingProject = false;
					newTitle = '';
				}}
			>
				Annuler
			</button>
		</form>
	{/if}

	{#if activeProjects.length === 0 && !creatingProject}
		<p class="empty-state">Aucun projet. Commencez par en créer un.</p>
	{:else}
		<ul class="projects-list">
			{#each activeProjects as project (project.id)}
				<li class="project-card">
					<a href="/{project.id}/vue-ensemble" class="project-main">
						<span class="project-title">{project.title}</span>
						<span class="status-badge status-badge--{statusClass(project.status)}">
							{project.status}
						</span>
					</a>

					<div class="project-actions">
						<!-- Statut -->
						<form method="POST" action="?/updateStatus" use:enhance>
							<input type="hidden" name="id" value={project.id} />
							<select
								name="status"
								class="select-status"
								onchange={(e) => {
									(e.currentTarget.closest('form') as HTMLFormElement).requestSubmit();
								}}
							>
								{#each STATUSES as s}
									<option value={s} selected={project.status === s}>{s}</option>
								{/each}
							</select>
						</form>

						<button class="btn-ghost btn-sm" onclick={() => startEdit(project)}>
							Renommer
						</button>

						<form method="POST" action="?/duplicate" use:enhance>
							<input type="hidden" name="id" value={project.id} />
							<button type="submit" class="btn-ghost btn-sm">Dupliquer</button>
						</form>

						<form method="POST" action="?/archive" use:enhance>
							<input type="hidden" name="id" value={project.id} />
							<input type="hidden" name="archived" value="true" />
							<button type="submit" class="btn-ghost btn-sm">Archiver</button>
						</form>
					</div>

					{#if editingId === project.id}
						<form
							method="POST"
							action="?/rename"
							class="inline-edit"
							use:enhance={() => {
								return ({ update }) => {
									editingId = null;
									update();
								};
							}}
						>
							<input type="hidden" name="id" value={project.id} />
							<input
								name="title"
								bind:value={editTitle}
								class="input"
								autofocus
							/>
							<button type="submit" class="btn-primary btn-sm">OK</button>
							<button type="button" class="btn-ghost btn-sm" onclick={cancelEdit}>✕</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}

	{#if archivedProjects.length > 0}
		<section class="archived-section">
			<button class="archived-toggle" onclick={() => (showArchived = !showArchived)}>
				Archivées ({archivedProjects.length})
				<span class="toggle-arrow">{showArchived ? '▲' : '▼'}</span>
			</button>

			{#if showArchived}
				<ul class="projects-list">
					{#each archivedProjects as project (project.id)}
						<li class="project-card project-card--archived">
							<a href="/{project.id}/vue-ensemble" class="project-main">
								<span class="project-title">{project.title}</span>
							</a>
							<form method="POST" action="?/archive" use:enhance>
								<input type="hidden" name="id" value={project.id} />
								<input type="hidden" name="archived" value="false" />
								<button type="submit" class="btn-ghost btn-sm">Restaurer</button>
							</form>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}
</div>

<style>
	.home {
		max-width: 800px;
		margin: 0 auto;
		padding: 48px 24px;
	}

	.home-header {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		margin-bottom: 40px;
	}

	.header-actions {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.brand {
		font-size: 2.2rem;
		letter-spacing: -0.01em;
	}

	.new-project-form {
		display: flex;
		gap: 8px;
		margin-bottom: 32px;
		align-items: center;
	}

	.empty-state {
		color: var(--text-muted);
		margin-top: 48px;
		text-align: center;
	}

	.projects-list {
		display: flex;
		flex-direction: column;
		gap: 2px;
		list-style: none;
	}

	.project-card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 14px 16px;
		transition: border-color 0.15s;
	}
	.project-card:hover { border-color: color-mix(in srgb, var(--border) 60%, var(--accent)); }
	.project-card--archived { opacity: 0.6; }

	.project-main {
		display: flex;
		align-items: center;
		gap: 12px;
		flex: 1;
	}

	.project-title {
		font-family: var(--font-lit);
		font-size: 1.15rem;
		flex: 1;
	}

	.project-actions {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-wrap: wrap;
	}

	.select-status {
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		color: var(--text-muted);
		font-family: var(--font-ui);
		font-size: 12px;
		padding: 4px 8px;
		cursor: pointer;
	}

	.inline-edit {
		display: flex;
		gap: 6px;
		align-items: center;
	}

	.archived-section {
		margin-top: 40px;
	}

	.archived-toggle {
		background: none;
		border: none;
		color: var(--text-muted);
		cursor: pointer;
		font-family: var(--font-ui);
		font-size: 13px;
		padding: 4px 0;
		display: flex;
		align-items: center;
		gap: 6px;
		margin-bottom: 8px;
	}
	.archived-toggle:hover { color: var(--text); }

	.toggle-arrow { font-size: 10px; }
</style>
