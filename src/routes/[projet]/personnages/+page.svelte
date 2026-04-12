<script lang="ts">
	// Liste des personnages — [SPEC-5]
	import { enhance } from '$app/forms';
	import { invalidate } from '$app/navigation';

	let { data } = $props();
</script>

<svelte:head>
	<title>Personnages — {data.project.title}</title>
</svelte:head>

<div class="section-header">
	<h1>Personnages</h1>
	<!-- Pas de use:enhance : la redirection doit invalider le cache de la liste -->
	<form method="POST" action="?/create" use:enhance={() => {
		return async ({ update }) => {
			await invalidate('app:characters');
			await update();
		};
	}}>
		<button type="submit" class="btn-primary">+ Nouveau personnage</button>
	</form>
</div>

{#if data.characters.length === 0}
	<p class="empty-state">Aucun personnage. Créez-en un pour commencer.</p>
{:else}
	<ul class="characters-list">
		{#each data.characters as character (character.id)}
			<li class="character-card">
				<a href="/{data.project.id}/personnages/{character.id}" class="character-link">
					<span class="character-name">{character.name}</span>
					{#if character.role}
						<span class="character-role">{character.role}</span>
					{/if}
				</a>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.section-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 32px;
	}

	.empty-state {
		color: var(--text-muted);
		margin-top: 48px;
		text-align: center;
	}

	.characters-list {
		display: flex;
		flex-direction: column;
		gap: 2px;
		list-style: none;
	}

	.character-card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		transition: border-color 0.15s;
	}
	.character-card:hover {
		border-color: color-mix(in srgb, var(--border) 60%, var(--accent));
	}

	.character-link {
		display: flex;
		align-items: center;
		gap: 16px;
		padding: 14px 16px;
	}

	.character-name {
		font-family: var(--font-lit);
		font-size: 1.1rem;
		flex: 1;
	}

	.character-role {
		color: var(--text-muted);
		font-size: 13px;
	}
</style>
