// Distribution — section par pièce [SPEC-COMEDIENS]
import type { PageServerLoad, Actions } from './$types';
import { db } from '$lib/server/db';
import { distributions, comedians, characters } from '$lib/server/db/schema';
import { eq, asc } from 'drizzle-orm';

export const load: PageServerLoad = async ({ params, depends }) => {
	depends('app:distribution');

	// Toutes les entrées de distribution pour ce projet
	const distData = await db
		.select({
			id: distributions.id,
			comedianId: distributions.comedianId,
			comedianName: comedians.name,
			characterId: distributions.characterId,
			characterName: characters.name,
			status: distributions.status,
			notes: distributions.notes,
		})
		.from(distributions)
		.innerJoin(comedians, eq(distributions.comedianId, comedians.id))
		.leftJoin(characters, eq(distributions.characterId, characters.id))
		.where(eq(distributions.projectId, params.projet))
		.orderBy(asc(comedians.name));

	// Tous les comédiens (pour le sélecteur d'ajout)
	const allComedians = await db
		.select({ id: comedians.id, name: comedians.name })
		.from(comedians)
		.orderBy(asc(comedians.name));

	// Tous les personnages du projet (pour le sélecteur d'ajout)
	const allCharacters = await db
		.select({ id: characters.id, name: characters.name })
		.from(characters)
		.where(eq(characters.projectId, params.projet))
		.orderBy(asc(characters.name));

	return { distributions: distData, allComedians, allCharacters };
};

export const actions: Actions = {
	add: async ({ params, request }) => {
		const data = await request.formData();
		const comedianId = data.get('comedianId') as string;
		if (!comedianId) return;

		await db.insert(distributions).values({
			comedianId,
			projectId: params.projet,
			characterId: (data.get('characterId') as string) || null,
			status: (data.get('status') as string) || 'envisagé',
			notes: (data.get('notes') as string)?.trim() || null,
		});
	},

	updateStatus: async ({ request }) => {
		const data = await request.formData();
		const id = data.get('id') as string;
		const status = data.get('status') as string;
		await db.update(distributions).set({ status }).where(eq(distributions.id, id));
	},

	updateNotes: async ({ request }) => {
		const data = await request.formData();
		const id = data.get('id') as string;
		const notes = (data.get('notes') as string)?.trim() || null;
		await db.update(distributions).set({ notes }).where(eq(distributions.id, id));
	},

	delete: async ({ request }) => {
		const data = await request.formData();
		await db.delete(distributions).where(eq(distributions.id, data.get('id') as string));
	},
};
