// Liste des personnages — [SPEC-5]
import type { PageServerLoad, Actions } from './$types';
import { db } from '$lib/server/db';
import { characters } from '$lib/server/db/schema';
import { eq, asc } from 'drizzle-orm';
import { redirect } from '@sveltejs/kit';

export const load: PageServerLoad = async ({ params, depends }) => {
	// Permet à la fiche personnage d'invalider ce load via invalidate('app:characters')
	depends('app:characters');

	const chars = await db
		.select()
		.from(characters)
		.where(eq(characters.projectId, params.projet))
		.orderBy(asc(characters.name));

	return { characters: chars };
};

export const actions: Actions = {
	// Crée un personnage vide et redirige vers sa fiche
	create: async ({ params }) => {
		const [character] = await db
			.insert(characters)
			.values({ projectId: params.projet, name: 'Nouveau personnage' })
			.returning();

		redirect(303, `/${params.projet}/personnages/${character.id}`);
	},
};
