<script lang="ts">
	// Layout projet — barre latérale + navigation [SPEC-1]
	import { page } from '$app/state';
	import { invalidate } from '$app/navigation';

	let { data, children } = $props();

	const sections = [
		{ href: 'vue-ensemble',  label: 'Vue d\'ensemble' },
		{ href: 'brainstorming', label: 'Brainstorming' },
		{ href: 'repliques',     label: 'Répliques' },
		{ href: 'structure',     label: 'Structure' },
		{ href: 'personnages',   label: 'Personnages' },
		{ href: 'redaction',     label: 'Rédaction' },
		{ href: 'distribution',  label: 'Distribution' },
		{ href: 'conducteur',    label: 'Conducteur' },
	];

	// Section active déterminée par l'URL (page.url est réactif en Svelte 5)
	let activeSection = $derived(
		sections.find((s) => page.url.pathname.includes(`/${s.href}`))?.href ?? ''
	);

	// ── Réactivation automatique IA [SPEC-IA-430] ─────────────────
	// Interroge le serveur toutes les 30s pour détecter un retour de disponibilité
	$effect(() => {
		const id = setInterval(() => invalidate('app:ai'), 30_000);
		return () => clearInterval(id);
	});

	// ── Plein écran [SPEC-UX-446] ──────────────────────────────────
	let isFullscreen = $state(false);

	$effect(() => {
		function onChange() {
			isFullscreen = !!document.fullscreenElement;
		}
		document.addEventListener('fullscreenchange', onChange);
		return () => document.removeEventListener('fullscreenchange', onChange);
	});

	async function toggleFullscreen() {
		if (document.fullscreenElement) {
			await document.exitFullscreen();
		} else {
			await document.documentElement.requestFullscreen();
		}
	}
</script>

<div class="projet-layout">
	<aside class="sidebar">
		<div class="sidebar-top">
			<a href="/" class="back-link">← Projets</a>
			<h2 class="projet-title">{data.project.title}</h2>
		</div>
		<nav class="sidebar-nav">
			{#each sections as section}
				<a
					href="/{data.project.id}/{section.href}"
					class="nav-link"
					class:active={activeSection === section.href}
				>
					{section.label}
				</a>
			{/each}
		</nav>

		<!-- Pied de barre latérale : plein écran + indicateur IA -->
		<div class="sidebar-footer">
			<button class="fullscreen-btn" onclick={toggleFullscreen} title={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}>
				{isFullscreen ? '⊡' : '⛶'} {isFullscreen ? 'Réduire' : 'Plein écran'}
			</button>
			<div class="ai-status">
				<span class="ai-dot" class:ai-dot--on={data.aiAvailable}></span>
				<span class="ai-label">
					{data.aiAvailable ? 'IA disponible' : 'IA indisponible'}
				</span>
				{#if data.aiAvailable && data.aiCallCount > 0}
					<span class="ai-count">{data.aiCallCount}</span>
				{/if}
			</div>
		</div>
	</aside>

	<main class="projet-main">
		{@render children()}
	</main>
</div>

<style>
	.projet-layout {
		display: flex;
		height: 100vh;
		overflow: hidden;
	}

	.sidebar {
		background: var(--surface);
		border-right: 1px solid var(--border);
		display: flex;
		flex-direction: column;
		flex-shrink: 0;
		padding: 24px 0;
		width: var(--sidebar-w);
	}

	.sidebar-top {
		padding: 0 16px 24px;
		border-bottom: 1px solid var(--border);
		margin-bottom: 8px;
	}

	.back-link {
		color: var(--text-muted);
		font-size: 12px;
		display: block;
		margin-bottom: 12px;
		transition: color 0.15s;
	}
	.back-link:hover { color: var(--text); }

	.projet-title {
		font-family: var(--font-lit);
		font-size: 1rem;
		line-height: 1.3;
		color: var(--text);
	}

	.sidebar-nav {
		display: flex;
		flex-direction: column;
		gap: 1px;
		padding: 0 8px;
	}

	.nav-link {
		border-radius: var(--radius);
		color: var(--text-muted);
		display: block;
		font-size: 13px;
		padding: 8px 10px;
		transition: background 0.1s, color 0.1s;
	}
	.nav-link:hover { background: var(--surface-2); color: var(--text); }
	.nav-link.active {
		background: color-mix(in srgb, var(--accent) 12%, transparent);
		color: var(--accent);
	}

	.projet-main {
		flex: 1;
		overflow-y: auto;
		padding: 40px 48px;
	}

	/* ── Pied de barre latérale ─────────────────────────────────── */
	.sidebar-footer {
		margin-top: auto;
		border-top: 1px solid var(--border);
	}

	/* ── Plein écran ────────────────────────────────────────────── */
	.fullscreen-btn {
		background: none;
		border: none;
		border-bottom: 1px solid var(--border);
		color: var(--text-muted);
		cursor: pointer;
		font-size: 11px;
		padding: 6px 16px;
		text-align: left;
		width: 100%;
		transition: color 0.15s;
	}
	.fullscreen-btn:hover { color: var(--text); }

	/* ── Indicateur IA ──────────────────────────────────────────── */
	.ai-status {
		padding: 12px 16px;
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.ai-dot {
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--text-muted);
		opacity: 0.4;
		flex-shrink: 0;
	}
	.ai-dot--on {
		background: var(--status-done);
		opacity: 1;
	}

	.ai-label {
		font-size: 11px;
		color: var(--text-muted);
		flex: 1;
	}

	.ai-count {
		font-size: 10px;
		color: var(--text-muted);
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: 10px;
		padding: 1px 6px;
	}

</style>
