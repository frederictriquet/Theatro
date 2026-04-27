// Brainstorming — [SPEC-2]
import type { PageServerLoad, Actions } from './$types';
import { db } from '$lib/server/db';
import { ideas, ideaTags, lines } from '$lib/server/db/schema';
import { eq, asc, and, count } from 'drizzle-orm';

export const load: PageServerLoad = async ({ params, depends }) => {
	depends('app:brainstorming');

	const ideasData = await db
		.select()
		.from(ideas)
		.where(eq(ideas.projectId, params.projet))
		.orderBy(asc(ideas.position));

	// Tags de toutes les idées du projet
	const tagsData = await db
		.select({ ideaId: ideaTags.ideaId, tag: ideaTags.tag })
		.from(ideaTags)
		.innerJoin(ideas, eq(ideaTags.ideaId, ideas.id))
		.where(eq(ideas.projectId, params.projet))
		.orderBy(asc(ideaTags.tag));

	return { ideas: ideasData, tags: tagsData };
};

export const actions: Actions = {
	create: async ({ params, request }) => {
		const data = await request.formData();
		const content = (data.get('content') as string)?.trim() || '';

		const [{ total }] = await db
			.select({ total: count() })
			.from(ideas)
			.where(eq(ideas.projectId, params.projet));

		await db.insert(ideas).values({
			projectId: params.projet,
			content,
			position: total,
		});
	},

	update: async ({ request, params }) => {
		const data = await request.formData();
		const id = data.get('id') as string | null;
		if (!id) return;
		await db
			.update(ideas)
			.set({ content: (data.get('content') as string) ?? '', updatedAt: new Date() })
			.where(and(eq(ideas.id, id), eq(ideas.projectId, params.projet)));
	},

	delete: async ({ request, params }) => {
		const data = await request.formData();
		const id = data.get('id') as string | null;
		if (!id) return;
		await db.delete(ideas).where(and(eq(ideas.id, id), eq(ideas.projectId, params.projet)));
	},

	archive: async ({ request, params }) => {
		const data = await request.formData();
		const id = data.get('id') as string | null;
		if (!id) return;
		const archived = data.get('archived') === '1';
		await db
			.update(ideas)
			.set({ archived })
			.where(and(eq(ideas.id, id), eq(ideas.projectId, params.projet)));
	},

	addTag: async ({ request }) => {
		const data = await request.formData();
		const ideaId = data.get('id') as string;
		const tag = (data.get('tag') as string)?.trim().toLowerCase();
		if (!tag) return;
		try {
			await db.insert(ideaTags).values({ ideaId, tag });
		} catch (err: unknown) {
			const code = (err as { code?: string }).code;
			if (code !== 'SQLITE_CONSTRAINT_PRIMARYKEY') {
				console.error('[brainstorming] addTag inattendu :', err);
				throw err;
			}
		}
	},

	removeTag: async ({ request }) => {
		const data = await request.formData();
		const id = data.get('id') as string | null;
		const tag = data.get('tag') as string | null;
		if (!id || !tag) return;
		await db.delete(ideaTags).where(and(eq(ideaTags.ideaId, id), eq(ideaTags.tag, tag)));
	},

	reorder: async ({ request }) => {
		const data = await request.formData();
		const ids = JSON.parse(data.get('ids') as string) as string[];
		await Promise.all(
			ids.map((id, i) => db.update(ideas).set({ position: i }).where(eq(ideas.id, id)))
		);
	},

	promote: async ({ request, params }) => {
		const data = await request.formData();
		const ideaId = data.get('id') as string | null;
		if (!ideaId) return;
		const [idea] = await db.select().from(ideas).where(eq(ideas.id, ideaId));
		if (!idea || !idea.content) return;

		// Créer une réplique depuis le contenu de l'idée
		await db.insert(lines).values({
			projectId: params.projet,
			content: idea.content,
			status: 'Brouillon',
		});

		// Archiver l'idée d'origine
		await db.update(ideas).set({ archived: true }).where(eq(ideas.id, ideaId));
	},
};
