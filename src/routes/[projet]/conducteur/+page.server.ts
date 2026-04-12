// Conducteur — script + cues techniques [SPEC-conducteur]
import type { PageServerLoad, Actions } from './$types';
import { db } from '$lib/server/db';
import { acts, scenes, scriptBlocks, characters, cues, preferences } from '$lib/server/db/schema';
import { eq, asc, count } from 'drizzle-orm';

export const load: PageServerLoad = async ({ params, depends }) => {
	depends('app:conducteur');

	const [actsData, scenesData, allBlocks, projectChars, allCues] = await Promise.all([
		db.select().from(acts).where(eq(acts.projectId, params.projet)).orderBy(asc(acts.position)),
		db.select().from(scenes).where(eq(scenes.projectId, params.projet)).orderBy(asc(scenes.position)),
		db.select().from(scriptBlocks).where(eq(scriptBlocks.projectId, params.projet)).orderBy(asc(scriptBlocks.position)),
		db.select({ id: characters.id, name: characters.name })
			.from(characters).where(eq(characters.projectId, params.projet)).orderBy(asc(characters.name)),
		db.select().from(cues).where(eq(cues.projectId, params.projet)).orderBy(asc(cues.position)),
	]);

	// Préférence de layout (colonne | intercalé)
	const [layoutPref] = await db
		.select({ value: preferences.value })
		.from(preferences)
		.where(eq(preferences.key, `conducteur_layout_${params.projet}`));

	return {
		acts: actsData,
		scenes: scenesData,
		blocks: allBlocks,
		characters: projectChars,
		cues: allCues,
		layout: (layoutPref?.value as 'colonne' | 'intercalé') ?? 'colonne',
	};
};

export const actions: Actions = {
	addCue: async ({ params, request }) => {
		const data = await request.formData();
		const scriptBlockId = data.get('scriptBlockId') as string;
		const sceneId = data.get('sceneId') as string;
		if (!scriptBlockId || !sceneId) return;

		const [{ total }] = await db
			.select({ total: count() })
			.from(cues)
			.where(eq(cues.scriptBlockId, scriptBlockId));

		await db.insert(cues).values({
			projectId: params.projet,
			sceneId,
			scriptBlockId,
			type: (data.get('type') as string)?.trim() || 'LX',
			number: (data.get('number') as string)?.trim() || '',
			description: (data.get('description') as string)?.trim() || null,
			notes: (data.get('notes') as string)?.trim() || null,
			hasStandby: data.get('hasStandby') === '1',
			status: 'à vérifier',
			position: total,
		});
	},

	updateCue: async ({ request }) => {
		const data = await request.formData();
		const id = data.get('id') as string;
		await db.update(cues).set({
			type: (data.get('type') as string)?.trim() || 'LX',
			number: (data.get('number') as string)?.trim() || '',
			description: (data.get('description') as string)?.trim() || null,
			notes: (data.get('notes') as string)?.trim() || null,
			hasStandby: data.get('hasStandby') === '1',
		}).where(eq(cues.id, id));
	},

	toggleStatus: async ({ request }) => {
		const data = await request.formData();
		const id = data.get('id') as string;
		const [cue] = await db.select({ status: cues.status }).from(cues).where(eq(cues.id, id));
		if (!cue) return;
		const next = cue.status === 'prêt' ? 'à vérifier' : 'prêt';
		await db.update(cues).set({ status: next }).where(eq(cues.id, id));
	},

	deleteCue: async ({ request }) => {
		const data = await request.formData();
		await db.delete(cues).where(eq(cues.id, data.get('id') as string));
	},

	saveLayout: async ({ params, request }) => {
		const data = await request.formData();
		const value = data.get('value') as string;
		const key = `conducteur_layout_${params.projet}`;
		await db.insert(preferences)
			.values({ key, value })
			.onConflictDoUpdate({ target: preferences.key, set: { value } });
	},
};
