// Helper IA serveur — [SPEC-8]
import { spawn } from 'node:child_process';
import { db } from '$lib/server/db';
import { aiHistory, preferences } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';

// ─── Types ────────────────────────────────────────────────────────────────────

export type AiFormat = 'text' | 'list' | 'script_blocks';

export interface AiListItem { content: string }
export interface AiScriptBlock {
	type: 'line' | 'stage_direction';
	character?: string;
	content: string;
}
export type AiResult =
	| { format: 'text'; content: string }
	| { format: 'list'; items: AiListItem[] }
	| { format: 'script_blocks'; blocks: AiScriptBlock[] };

// ─── Détection (avec cache 30s) ───────────────────────────────────────────────

let _cachedAvailable: boolean | null = null;
let _cacheExpiry = 0;

export async function detectClaude(): Promise<boolean> {
	if (_cachedAvailable !== null && Date.now() < _cacheExpiry) {
		return _cachedAvailable;
	}
	const result = await new Promise<boolean>((resolve) => {
		const proc = spawn('claude', ['--version'], { stdio: 'ignore' });
		proc.on('error', () => resolve(false));
		proc.on('close', (code) => resolve(code === 0));
	});
	_cachedAvailable = result;
	_cacheExpiry = Date.now() + 30_000;
	return result;
}

// ─── Appel CLI ────────────────────────────────────────────────────────────────

export async function callClaude(prompt: string): Promise<string> {
	return new Promise((resolve, reject) => {
		const proc = spawn(
			'claude',
			['--print', '--output-format', 'text'],
			{ stdio: ['pipe', 'pipe', 'pipe'] }
		);

		let stdout = '';
		let stderr = '';

		proc.stdout.on('data', (chunk: Buffer) => { stdout += chunk.toString('utf8'); });
		proc.stderr.on('data', (chunk: Buffer) => { stderr += chunk.toString('utf8'); });

		proc.stdin.write(prompt, 'utf8');
		proc.stdin.end();

		proc.on('error', (err) => reject(err));
		proc.on('close', (code) => {
			if (code !== 0) reject(new Error(`claude exited ${code}: ${stderr.slice(0, 200)}`));
			else resolve(stdout.trim());
		});
	});
}

// ─── Parsing réponse ──────────────────────────────────────────────────────────

export function parseAiResponse(raw: string, expectedFormat: AiFormat): AiResult {
	if (expectedFormat === 'text') return { format: 'text', content: raw };

	// Extraire un tableau JSON même entouré de texte (fallback robuste)
	const jsonMatch = raw.match(/\[[\s\S]*\]/);
	if (jsonMatch) {
		try {
			const parsed = JSON.parse(jsonMatch[0]);
			if (Array.isArray(parsed) && parsed.length > 0) {
				if (expectedFormat === 'list') {
					return { format: 'list', items: parsed as AiListItem[] };
				}
				if (expectedFormat === 'script_blocks') {
					return { format: 'script_blocks', blocks: parsed as AiScriptBlock[] };
				}
			}
		} catch (err) {
			console.warn('[ai] parseAiResponse: JSON invalide :', err);
		}
	}

	return { format: 'text', content: raw };
}

// ─── Persistance ──────────────────────────────────────────────────────────────

export async function saveAiExchange(
	projectId: string,
	section: string,
	prompt: string,
	response: string
): Promise<void> {
	await db.insert(aiHistory).values({ projectId, section, prompt, response });

	// Compteur d'appels (incrémental, clé globale)
	const key = 'ai_call_count';
	const [existing] = await db.select().from(preferences).where(eq(preferences.key, key));
	const next = String((existing ? Number(existing.value) : 0) + 1);
	await db
		.insert(preferences)
		.values({ key, value: next })
		.onConflictDoUpdate({ target: preferences.key, set: { value: next } });
}
