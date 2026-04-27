// Rédaction — [SPEC-6]
import type { PageServerLoad, Actions } from './$types';
import { db } from '$lib/server/db';
import {
	scriptBlocks, acts, scenes, sceneCharacters,
	characters, lines, ideas, preferences,
} from '$lib/server/db/schema';
import { eq, asc, and, count } from 'drizzle-orm';

export const load: PageServerLoad = async ({ params }) => {
	const [actsData, scenesData, allBlocks, projectChars] = await Promise.all([
		db.select().from(acts).where(eq(acts.projectId, params.projet)).orderBy(asc(acts.position)),
		db.select().from(scenes).where(eq(scenes.projectId, params.projet)).orderBy(asc(scenes.position)),
		db.select().from(scriptBlocks).where(eq(scriptBlocks.projectId, params.projet)).orderBy(asc(scriptBlocks.position)),
		db.select({
			id: characters.id, name: characters.name, role: characters.role,
			psychology: characters.psychology, desire: characters.desire, need: characters.need,
		}).from(characters).where(eq(characters.projectId, params.projet)).orderBy(asc(characters.name)),
	]);

	// Personnages par scène
	const sceneCharsData = await db
		.select({ sceneId: sceneCharacters.sceneId, characterId: sceneCharacters.characterId })
		.from(sceneCharacters)
		.innerJoin(scenes, eq(sceneCharacters.sceneId, scenes.id))
		.where(eq(scenes.projectId, params.projet));

	// Répliques du projet (pour l'onglet import)
	const linesData = await db
		.select({
			id: lines.id, content: lines.content, characterId: lines.characterId,
			sceneId: lines.sceneId, status: lines.status,
		})
		.from(lines)
		.where(eq(lines.projectId, params.projet));

	// Idées non archivées (onglet Brainstorming)
	const ideasData = await db
		.select({ id: ideas.id, content: ideas.content })
		.from(ideas)
		.where(and(eq(ideas.projectId, params.projet), eq(ideas.archived, false)));

	// Préférence split ratio
	const [splitPref] = await db
		.select({ value: preferences.value })
		.from(preferences)
		.where(eq(preferences.key, `split_${params.projet}`));

	return {
		acts: actsData,
		scenes: scenesData,
		blocks: allBlocks,
		sceneChars: sceneCharsData,
		characters: projectChars,
		lines: linesData,
		ideas: ideasData,
		splitRatio: splitPref ? Number(splitPref.value) : 55,
	};
};

export const actions: Actions = {
	addBlock: async ({ request, params }) => {
		const data = await request.formData();
		const sceneId = data.get('sceneId') as string;
		const type = data.get('type') as 'line' | 'stage_direction';

		const [{ total }] = await db
			.select({ total: count() })
			.from(scriptBlocks)
			.where(eq(scriptBlocks.sceneId, sceneId));

		const [block] = await db.insert(scriptBlocks).values({
			sceneId,
			projectId: params.projet,
			type,
			content: '',
			position: total,
		}).returning();

		return { block };
	},

	updateBlock: async ({ request, params }) => {
		const data = await request.formData();
		const id = data.get('id') as string | null;
		if (!id) return;
		await db.update(scriptBlocks).set({
			content: (data.get('content') as string) ?? '',
			characterId: (data.get('characterId') as string) || null,
		}).where(and(eq(scriptBlocks.id, id), eq(scriptBlocks.projectId, params.projet)));
	},

	deleteBlock: async ({ request, params }) => {
		const data = await request.formData();
		const id = data.get('id') as string | null;
		if (!id) return;
		await db.delete(scriptBlocks).where(and(eq(scriptBlocks.id, id), eq(scriptBlocks.projectId, params.projet)));
	},

	reorderBlocks: async ({ request }) => {
		const data = await request.formData();
		const items = JSON.parse(data.get('items') as string) as { id: string; position: number }[];
		await Promise.all(
			items.map((item) =>
				db.update(scriptBlocks).set({ position: item.position }).where(eq(scriptBlocks.id, item.id))
			)
		);
	},

	importLine: async ({ request, params }) => {
		const data = await request.formData();
		const lineId = data.get('lineId') as string;
		const sceneId = data.get('sceneId') as string;

		const [line] = await db.select().from(lines).where(eq(lines.id, lineId));
		if (!line) return;

		const [{ total }] = await db
			.select({ total: count() })
			.from(scriptBlocks)
			.where(eq(scriptBlocks.sceneId, sceneId));

		const [block] = await db.insert(scriptBlocks).values({
			sceneId,
			projectId: params.projet,
			type: 'line',
			characterId: line.characterId,
			content: line.content,
			position: total,
			sourceLineId: lineId,
		}).returning();

		await db.update(lines).set({ status: 'Intégrée' }).where(eq(lines.id, lineId));

		return { block };
	},

	savePreference: async ({ request, params }) => {
		const data = await request.formData();
		const value = data.get('value') as string;
		const key = `split_${params.projet}`;
		await db.insert(preferences)
			.values({ key, value })
			.onConflictDoUpdate({ target: preferences.key, set: { value } });
	},
};
