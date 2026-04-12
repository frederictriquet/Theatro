// Redirige vers Vue d'ensemble par défaut
import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';

export const load: PageServerLoad = async ({ params }) => {
	redirect(303, `/${params.projet}/vue-ensemble`);
};
