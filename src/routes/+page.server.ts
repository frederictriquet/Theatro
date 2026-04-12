// Page d'accueil — gestion multi-projets [SPEC-1]
import type { PageServerLoad, Actions } from './$types';
import { db } from '$lib/server/db';
import { projects } from '$lib/server/db/schema';
import { eq, desc } from 'drizzle-orm';
import { fail, redirect } from '@sveltejs/kit';

export const load: PageServerLoad = async () => {
	const allProjects = await db
		.select()
		.from(projects)
		.orderBy(desc(projects.updatedAt));

	return { projects: allProjects };
};

export const actions: Actions = {
	create: async ({ request }) => {
		const data = await request.formData();
		const title = (data.get('title') as string)?.trim();
		if (!title) return fail(400, { error: 'Titre requis' });

		const [project] = await db.insert(projects).values({ title }).returning();
		redirect(303, `/${project.id}/vue-ensemble`);
	},

	rename: async ({ request }) => {
		const data = await request.formData();
		const id = data.get('id') as string;
		const title = (data.get('title') as string)?.trim();
		if (!title) return fail(400, { error: 'Titre requis' });

		await db.update(projects)
			.set({ title, updatedAt: new Date() })
			.where(eq(projects.id, id));
	},

	updateStatus: async ({ request }) => {
		const data = await request.formData();
		const id = data.get('id') as string;
		const status = data.get('status') as string;

		await db.update(projects)
			.set({ status, updatedAt: new Date() })
			.where(eq(projects.id, id));
	},

	archive: async ({ request }) => {
		const data = await request.formData();
		const id = data.get('id') as string;
		const archived = data.get('archived') === 'true';

		await db.update(projects)
			.set({ archived, updatedAt: new Date() })
			.where(eq(projects.id, id));
	},

	duplicate: async ({ request }) => {
		const data = await request.formData();
		const id = data.get('id') as string;

		const [source] = await db.select().from(projects).where(eq(projects.id, id));
		if (!source) return fail(404, { error: 'Projet introuvable' });

		const [copy] = await db.insert(projects).values({
			title: `${source.title} (copie)`,
			synopsis: source.synopsis,
			status: source.status,
			notes: source.notes,
		}).returning();

		redirect(303, `/${copy.id}/vue-ensemble`);
	},
};
