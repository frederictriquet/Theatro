// Comédiens — liste globale [SPEC-COMEDIENS]
import type { PageServerLoad, Actions } from './$types';
import { db } from '$lib/server/db';
import { comedians, distributions } from '$lib/server/db/schema';
import { eq, asc, sql } from 'drizzle-orm';

export const load: PageServerLoad = async () => {
	const comediansData = await db
		.select()
		.from(comedians)
		.orderBy(asc(comedians.name));

	// Nombre de pièces par comédien
	const projectCounts = await db
		.select({
			comedianId: distributions.comedianId,
			total: sql<number>`count(distinct ${distributions.projectId})`,
		})
		.from(distributions)
		.groupBy(distributions.comedianId);

	const countMap = Object.fromEntries(projectCounts.map((r) => [r.comedianId, r.total]));

	return {
		comedians: comediansData.map((c) => ({ ...c, projectCount: countMap[c.id] ?? 0 })),
	};
};

export const actions: Actions = {
	create: async ({ request }) => {
		const data = await request.formData();
		const name = (data.get('name') as string)?.trim();
		if (!name) return;
		await db.insert(comedians).values({ name });
	},

	delete: async ({ request }) => {
		const data = await request.formData();
		await db.delete(comedians).where(eq(comedians.id, data.get('id') as string));
	},
};
