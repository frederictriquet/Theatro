// Vue d'ensemble — [SPEC-1]
import type { PageServerLoad, Actions } from './$types';
import { db } from '$lib/server/db';
import { projects, ideas, lines, characters, acts, scenes } from '$lib/server/db/schema';
import { eq, and, asc, desc } from 'drizzle-orm';

export const load: PageServerLoad = async ({ params }) => {
	// 5 dernières idées non archivées
	const recentIdeas = await db
		.select({ id: ideas.id, content: ideas.content, createdAt: ideas.createdAt })
		.from(ideas)
		.where(and(eq(ideas.projectId, params.projet), eq(ideas.archived, false)))
		.orderBy(desc(ideas.createdAt))
		.limit(5);

	// 5 dernières répliques
	const recentLines = await db
		.select({ id: lines.id, content: lines.content, createdAt: lines.createdAt })
		.from(lines)
		.where(eq(lines.projectId, params.projet))
		.orderBy(desc(lines.createdAt))
		.limit(5);

	// Personnages (nom + rôle + id)
	const charsData = await db
		.select({ id: characters.id, name: characters.name, role: characters.role })
		.from(characters)
		.where(eq(characters.projectId, params.projet))
		.orderBy(asc(characters.name));

	// Actes
	const actsData = await db
		.select({ id: acts.id, number: acts.number, title: acts.title, position: acts.position })
		.from(acts)
		.where(eq(acts.projectId, params.projet))
		.orderBy(asc(acts.position));

	// Scènes (pour la progression)
	const scenesData = await db
		.select({ id: scenes.id, actId: scenes.actId, number: scenes.number, status: scenes.status })
		.from(scenes)
		.where(eq(scenes.projectId, params.projet))
		.orderBy(asc(scenes.position));

	return { recentIdeas, recentLines, characters: charsData, acts: actsData, scenes: scenesData };
};

export const actions: Actions = {
	update: async ({ request, params }) => {
		const data = await request.formData();
		const str = (key: string) => (data.get(key) as string)?.trim() || null;

		await db
			.update(projects)
			.set({
				title: (data.get('title') as string)?.trim() || 'Sans titre',
				synopsis: str('synopsis'),
				status: (data.get('status') as string) || 'En développement',
				notes: str('notes'),
				updatedAt: new Date(),
			})
			.where(eq(projects.id, params.projet));
	},
};
