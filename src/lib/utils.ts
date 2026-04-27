// Utilitaires partagés
export function statusSlug(s: string): string {
	return s
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/['\u2019]/g, '')
		.replace(/\s+/g, '-');
}

export function formatDate(date: Date | null): string {
	if (!date) return '';
	return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(new Date(date));
}

export const silentEnhance = () => async () => {};
