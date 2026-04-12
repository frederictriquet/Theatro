// Fiche personnage — [SPEC-5]
import type { PageServerLoad, Actions } from './$types';
import { db } from '$lib/server/db';
import { characters, characterRelationships, lines, sceneCharacters, scenes, acts, distributions, comedians } from '$lib/server/db/schema';
import { eq, and, ne, asc } from 'drizzle-orm';
import { error, redirect } from '@sveltejs/kit';

export const load: PageServerLoad = async ({ params }) => {
	const [character] = await db
		.select()
		.from(characters)
		.where(and(eq(characters.id, params.personnage), eq(characters.projectId, params.projet)));

	if (!character) error(404, 'Personnage introuvable');

	// Relations sortantes avec le nom de la cible
	const relations = await db
		.select({
			id: characterRelationships.id,
			targetCharacterId: characterRelationships.targetCharacterId,
			targetName: characters.name,
			relationshipType: characterRelationships.relationshipType,
			description: characterRelationships.description,
		})
		.from(characterRelationships)
		.innerJoin(characters, eq(characterRelationships.targetCharacterId, characters.id))
		.where(eq(characterRelationships.characterId, params.personnage));

	// Autres personnages du projet pour le select "ajouter une relation"
	const otherCharacters = await db
		.select({ id: characters.id, name: characters.name })
		.from(characters)
		.where(and(eq(characters.projectId, params.projet), ne(characters.id, params.personnage)))
		.orderBy(asc(characters.name));

	// Répliques attribuées à ce personnage — [SPEC-5 cross-link]
	const characterLines = await db
		.select({ id: lines.id, content: lines.content, status: lines.status })
		.from(lines)
		.where(eq(lines.characterId, params.personnage))
		.orderBy(asc(lines.createdAt));

	// Scènes où ce personnage apparaît — [SPEC-4 cross-link]
	const characterScenes = await db
		.select({
			sceneId: scenes.id,
			sceneNumber: scenes.number,
			sceneTitle: scenes.title,
			actId: acts.id,
			actNumber: acts.number,
			actTitle: acts.title,
		})
		.from(sceneCharacters)
		.innerJoin(scenes, eq(sceneCharacters.sceneId, scenes.id))
		.innerJoin(acts, eq(scenes.actId, acts.id))
		.where(eq(sceneCharacters.characterId, params.personnage))
		.orderBy(asc(acts.position), asc(scenes.position));

	// Distribution : comédiens assignés à ce personnage [SPEC-COMEDIENS cross-link]
	const characterDistributions = await db
		.select({
			id: distributions.id,
			comedianId: distributions.comedianId,
			comedianName: comedians.name,
			status: distributions.status,
			notes: distributions.notes,
		})
		.from(distributions)
		.innerJoin(comedians, eq(distributions.comedianId, comedians.id))
		.where(eq(distributions.characterId, params.personnage))
		.orderBy(asc(comedians.name));

	return { character, relations, otherCharacters, characterLines, characterScenes, characterDistributions };
};

export const actions: Actions = {
	update: async ({ request, params }) => {
		const data = await request.formData();
		const str = (key: string) => (data.get(key) as string)?.trim() || null;

		await db
			.update(characters)
			.set({
				name: (data.get('name') as string)?.trim() || 'Sans nom',
				aliases: str('aliases'),
				role: str('role'),
				age: str('age'),
				physicalDescription: str('physicalDescription'),
				psychology: str('psychology'),
				desire: str('desire'),
				need: str('need'),
				arc: str('arc'),
				actorName: str('actorName'),
				notes: str('notes'),
				updatedAt: new Date(),
			})
			.where(eq(characters.id, params.personnage));
	},

	addRelation: async ({ request, params }) => {
		const data = await request.formData();
		const targetId = data.get('targetCharacterId') as string;
		const type = (data.get('relationshipType') as string)?.trim();

		if (!targetId || !type) return;

		await db.insert(characterRelationships).values({
			characterId: params.personnage,
			targetCharacterId: targetId,
			relationshipType: type,
			description: (data.get('description') as string)?.trim() || null,
		});
	},

	deleteRelation: async ({ request }) => {
		const data = await request.formData();
		await db
			.delete(characterRelationships)
			.where(eq(characterRelationships.id, data.get('id') as string));
	},

	delete: async ({ params }) => {
		await db.delete(characters).where(eq(characters.id, params.personnage));
		redirect(303, `/${params.projet}/personnages`);
	},
};
