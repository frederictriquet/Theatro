<script lang="ts">
	// Comédiens — liste globale [SPEC-COMEDIENS]
	import { enhance } from '$app/forms';

	let { data } = $props();

	let creating = $state(false);
	let newName = $state('');
</script>

<svelte:head>
	<title>Comédiens — Atelier Dramatique</title>
</svelte:head>

<div class="comediens-page">
	<div class="page-header">
		<a href="/" class="back-link">← Accueil</a>
		<h1>Comédiens</h1>
		<button class="btn-primary" onclick={() => (creating = true)}>+ Nouveau</button>
	</div>

	{#if creating}
		<form
			method="POST"
			action="?/create"
			class="new-form"
			use:enhance={() => {
				return ({ update }) => {
					creating = false;
					newName = '';
					update();
				};
			}}
		>
			<input
				name="name"
				bind:value={newName}
				placeholder="Nom du comédien"
				class="input"
				autofocus
			/>
			<button type="submit" class="btn-primary">Créer</button>
			<button type="button" class="btn-ghost" onclick={() => { creating = false; newName = ''; }}>
				Annuler
			</button>
		</form>
	{/if}

	{#if data.comedians.length === 0 && !creating}
		<p class="empty-state">Aucun comédien. Commencez par en ajouter un.</p>
	{:else}
		<ul class="list">
			{#each data.comedians as comedian (comedian.id)}
				<li class="item">
					<a href="/comediens/{comedian.id}" class="item-main">
						<span class="item-name">{comedian.name}</span>
						{#if comedian.preferredRoles}
							<span class="item-roles">{comedian.preferredRoles}</span>
						{/if}
						{#if comedian.projectCount > 0}
							<span class="item-count">
								{comedian.projectCount} pièce{comedian.projectCount > 1 ? 's' : ''}
							</span>
						{/if}
					</a>
					<form method="POST" action="?/delete" use:enhance>
						<input type="hidden" name="id" value={comedian.id} />
						<button type="submit" class="btn-icon" title="Supprimer">×</button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.comediens-page {
		max-width: 800px;
		margin: 0 auto;
		padding: 48px 24px;
	}

	.page-header {
		display: flex;
		align-items: baseline;
		gap: 16px;
		margin-bottom: 32px;
	}

	.page-header h1 { flex: 1; }

	.back-link {
		color: var(--text-muted);
		font-size: 13px;
		transition: color 0.15s;
		white-space: nowrap;
	}
	.back-link:hover { color: var(--text); }

	.new-form {
		display: flex;
		gap: 8px;
		align-items: center;
		margin-bottom: 24px;
	}

	.empty-state {
		color: var(--text-muted);
		margin-top: 48px;
		text-align: center;
	}

	.list {
		display: flex;
		flex-direction: column;
		gap: 2px;
		list-style: none;
	}

	.item {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 12px 16px;
		transition: border-color 0.15s;
	}
	.item:hover { border-color: color-mix(in srgb, var(--border) 60%, var(--accent)); }

	.item-main {
		display: flex;
		align-items: baseline;
		gap: 12px;
		flex: 1;
		min-width: 0;
	}

	.item-name {
		font-family: var(--font-lit);
		font-size: 1.1rem;
		flex-shrink: 0;
	}

	.item-roles {
		color: var(--text-muted);
		font-size: 13px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.item-count {
		color: var(--text-muted);
		font-size: 11px;
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: 10px;
		padding: 1px 8px;
		white-space: nowrap;
		margin-left: auto;
		flex-shrink: 0;
	}

	.btn-icon {
		background: none;
		border: none;
		color: var(--text-muted);
		cursor: pointer;
		font-size: 18px;
		line-height: 1;
		padding: 2px 6px;
		transition: color 0.15s;
		flex-shrink: 0;
	}
	.btn-icon:hover { color: var(--text); }
</style>
