// Charge le projet courant pour toutes les routes filles [SPEC-1]
import type { LayoutServerLoad } from './$types';
import { db } from '$lib/server/db';
import { projects, preferences } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import { error } from '@sveltejs/kit';
import { detectClaude } from '$lib/server/ai';

export const load: LayoutServerLoad = async ({ params, depends }) => {
	// Permet l'invalidation ciblée pour la réactivation automatique de l'IA [SPEC-IA-430]
	depends('app:ai');
	const [project] = await db
		.select()
		.from(projects)
		.where(eq(projects.id, params.projet));

	if (!project) error(404, 'Projet introuvable');

	const [aiDisabledPref, aiCallCountPref, aiAvailable] = await Promise.all([
		db.select({ value: preferences.value }).from(preferences).where(eq(preferences.key, 'ai_disabled'))
			.then(([r]) => r?.value === '1'),
		db.select({ value: preferences.value }).from(preferences).where(eq(preferences.key, 'ai_call_count'))
			.then(([r]) => r ? Number(r.value) : 0),
		detectClaude(),
	]);

	return {
		project,
		aiAvailable: aiAvailable && !aiDisabledPref,
		aiDisabled: aiDisabledPref,
		aiCallCount: aiCallCountPref,
	};
};
