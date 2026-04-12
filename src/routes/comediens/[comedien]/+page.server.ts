// Fiche comédien [SPEC-COMEDIENS]
import type { PageServerLoad, Actions } from './$types';
import { db } from '$lib/server/db';
import { comedians, distributions, projects, characters } from '$lib/server/db/schema';
import { eq, asc } from 'drizzle-orm';
import { error } from '@sveltejs/kit';

export const load: PageServerLoad = async ({ params }) => {
	const [comedian] = await db
		.select()
		.from(comedians)
		.where(eq(comedians.id, params.comedien));

	if (!comedian) error(404, 'Comédien introuvable');

	// Distributions : pièces et rôles
	const distData = await db
		.select({
			id: distributions.id,
			projectId: distributions.projectId,
			projectTitle: projects.title,
			characterId: distributions.characterId,
			characterName: characters.name,
			status: distributions.status,
			notes: distributions.notes,
		})
		.from(distributions)
		.innerJoin(projects, eq(distributions.projectId, projects.id))
		.leftJoin(characters, eq(distributions.characterId, characters.id))
		.where(eq(distributions.comedianId, params.comedien))
		.orderBy(asc(projects.title));

	return { comedian, distributions: distData };
};

export const actions: Actions = {
	update: async ({ params, request }) => {
		const data = await request.formData();
		const name = (data.get('name') as string)?.trim();
		const str = (key: string) => (data.get(key) as string)?.trim() || null;

		// Ne pas écraser le nom si le champ est vide
		if (!name) return;

		await db
			.update(comedians)
			.set({
				name,
				ageRange: str('age_range'),
				physique: str('physique'),
				preferredRoles: str('preferred_roles'),
				training: str('training'),
				notes: str('notes'),
			})
			.where(eq(comedians.id, params.comedien));
	},
};
