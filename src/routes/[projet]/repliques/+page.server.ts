// Répliques — [SPEC-3]
import type { PageServerLoad, Actions } from './$types';
import { db } from '$lib/server/db';
import { lines, characters, scenes, acts } from '$lib/server/db/schema';
import { eq, asc, desc } from 'drizzle-orm';

export const load: PageServerLoad = async ({ params, depends }) => {
	depends('app:repliques');

	const linesData = await db
		.select()
		.from(lines)
		.where(eq(lines.projectId, params.projet))
		.orderBy(desc(lines.createdAt));

	const charsData = await db
		.select({ id: characters.id, name: characters.name })
		.from(characters)
		.where(eq(characters.projectId, params.projet))
		.orderBy(asc(characters.name));

	const scenesData = await db
		.select({ id: scenes.id, title: scenes.title, number: scenes.number, actId: scenes.actId })
		.from(scenes)
		.where(eq(scenes.projectId, params.projet))
		.orderBy(asc(scenes.position));

	const actsData = await db
		.select({ id: acts.id, title: acts.title, number: acts.number })
		.from(acts)
		.where(eq(acts.projectId, params.projet))
		.orderBy(asc(acts.position));

	return { lines: linesData, characters: charsData, scenes: scenesData, acts: actsData };
};

export const actions: Actions = {
	create: async ({ params }) => {
		await db.insert(lines).values({ projectId: params.projet, content: '' });
	},

	update: async ({ request }) => {
		const data = await request.formData();
		const id = data.get('id') as string;
		const str = (key: string) => (data.get(key) as string)?.trim() || null;

		// Destination : "scene:{id}" | "act:{id}" | ""
		const dest = data.get('destination') as string;
		let sceneId: string | null = null;
		let actId: string | null = null;

		if (dest?.startsWith('scene:')) {
			sceneId = dest.slice(6);
			const [s] = await db
				.select({ actId: scenes.actId })
				.from(scenes)
				.where(eq(scenes.id, sceneId));
			actId = s?.actId ?? null;
		} else if (dest?.startsWith('act:')) {
			actId = dest.slice(4);
		}

		await db
			.update(lines)
			.set({
				content: (data.get('content') as string) ?? '',
				characterId: str('characterId'),
				sceneId,
				actId,
				context: str('context'),
				status: (data.get('status') as string) || 'Brouillon',
			})
			.where(eq(lines.id, id));
	},

	delete: async ({ request }) => {
		const data = await request.formData();
		await db.delete(lines).where(eq(lines.id, data.get('id') as string));
	},
};
