// Structure — Actes & Scènes [SPEC-4]
import type { PageServerLoad, Actions } from './$types';
import { db } from '$lib/server/db';
import { acts, scenes, sceneCharacters, characters } from '$lib/server/db/schema';
import { eq, asc, count, and } from 'drizzle-orm';

export const load: PageServerLoad = async ({ params, depends }) => {
	depends('app:structure');

	const actsData = await db
		.select()
		.from(acts)
		.where(eq(acts.projectId, params.projet))
		.orderBy(asc(acts.position));

	const scenesData = await db
		.select()
		.from(scenes)
		.where(eq(scenes.projectId, params.projet))
		.orderBy(asc(scenes.position));

	// Personnages par scène (join pour récupérer les noms)
	const sceneCharsData = await db
		.select({
			sceneId: sceneCharacters.sceneId,
			characterId: sceneCharacters.characterId,
			characterName: characters.name,
		})
		.from(sceneCharacters)
		.innerJoin(characters, eq(sceneCharacters.characterId, characters.id))
		.innerJoin(scenes, eq(sceneCharacters.sceneId, scenes.id))
		.where(eq(scenes.projectId, params.projet));

	// Tous les personnages du projet (pour l'interface d'assignation)
	const projectChars = await db
		.select({ id: characters.id, name: characters.name })
		.from(characters)
		.where(eq(characters.projectId, params.projet))
		.orderBy(asc(characters.name));

	return { acts: actsData, scenes: scenesData, sceneChars: sceneCharsData, projectChars };
};

export const actions: Actions = {
	createAct: async ({ params }) => {
		const [{ total }] = await db
			.select({ total: count() })
			.from(acts)
			.where(eq(acts.projectId, params.projet));

		const n = total + 1;
		await db.insert(acts).values({
			projectId: params.projet,
			number: n,
			position: n - 1,
		});
	},

	updateAct: async ({ request, params }) => {
		const data = await request.formData();
		const id = data.get('id') as string | null;
		if (!id) return;
		const str = (key: string) => (data.get(key) as string)?.trim() || null;

		await db
			.update(acts)
			.set({ title: str('title'), description: str('description'), tone: str('tone') })
			.where(and(eq(acts.id, id), eq(acts.projectId, params.projet)));
	},

	deleteAct: async ({ request, params }) => {
		const data = await request.formData();
		const id = data.get('id') as string | null;
		if (!id) return;
		await db.delete(acts).where(and(eq(acts.id, id), eq(acts.projectId, params.projet)));
	},

	createScene: async ({ request, params }) => {
		const data = await request.formData();
		const actId = data.get('actId') as string;

		const [{ total }] = await db
			.select({ total: count() })
			.from(scenes)
			.where(eq(scenes.actId, actId));

		const n = total + 1;
		await db.insert(scenes).values({
			actId,
			projectId: params.projet,
			number: n,
			position: n - 1,
		});
	},

	updateScene: async ({ request, params }) => {
		const data = await request.formData();
		const id = data.get('id') as string | null;
		if (!id) return;
		const str = (key: string) => (data.get(key) as string)?.trim() || null;

		await db
			.update(scenes)
			.set({
				title: str('title'),
				location: str('location'),
				timeOfDay: str('timeOfDay'),
				summary: str('summary'),
				dramaticStakes: str('dramaticStakes'),
				status: (data.get('status') as string) || 'Idée',
			})
			.where(and(eq(scenes.id, id), eq(scenes.projectId, params.projet)));
	},

	deleteScene: async ({ request, params }) => {
		const data = await request.formData();
		const id = data.get('id') as string | null;
		if (!id) return;
		await db.delete(scenes).where(and(eq(scenes.id, id), eq(scenes.projectId, params.projet)));
	},

	reorderActs: async ({ request }) => {
		const data = await request.formData();
		const ids = JSON.parse(data.get('ids') as string) as string[];

		await Promise.all(
			ids.map((id, i) =>
				db.update(acts).set({ position: i, number: i + 1 }).where(eq(acts.id, id))
			)
		);
	},

	reorderScenes: async ({ request }) => {
		const data = await request.formData();
		const items = JSON.parse(data.get('items') as string) as {
			id: string;
			actId: string;
			position: number;
			number: number;
		}[];

		await Promise.all(
			items.map((item) =>
				db
					.update(scenes)
					.set({ actId: item.actId, position: item.position, number: item.number })
					.where(eq(scenes.id, item.id))
			)
		);
	},

	updateSceneCharacters: async ({ request }) => {
		const data = await request.formData();
		const sceneId = data.get('sceneId') as string;
		const characterIds = data.getAll('characterId') as string[];

		await db.delete(sceneCharacters).where(eq(sceneCharacters.sceneId, sceneId));

		if (characterIds.length > 0) {
			await db.insert(sceneCharacters).values(
				characterIds.map((cid) => ({ sceneId, characterId: cid }))
			);
		}
	},
};
