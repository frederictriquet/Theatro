// Route API IA — [SPEC-8]
import type { RequestHandler } from './$types';
import { json, error } from '@sveltejs/kit';
import { callClaude, parseAiResponse, saveAiExchange } from '$lib/server/ai';
import type { AiFormat } from '$lib/server/ai';
import { db } from '$lib/server/db';
import {
	preferences, projects, characters, acts, scenes, ideas, lines,
	scriptBlocks, sceneCharacters, characterRelationships,
} from '$lib/server/db/schema';
import { eq, and, asc, inArray } from 'drizzle-orm';

// ─── Config par action ────────────────────────────────────────────────────────

const ACTION_FORMAT: Record<string, AiFormat> = {
	ov_analyze: 'text',   ov_gaps: 'text',
	bs_develop: 'text',   bs_connections: 'text',  bs_generate: 'list',  bs_group: 'text',
	li_next: 'list',      li_rewrite: 'list',      li_coherent: 'text',  li_context: 'text',
	st_balance: 'text',   st_missing: 'text',       st_alternative: 'list', st_develop: 'text',
	ch_deepen: 'text',    ch_contradiction: 'text', ch_arc: 'text',       ch_tensions: 'text',
	rd_continue: 'script_blocks', rd_rewrite: 'list', rd_stage_dir: 'list',
	rd_coherent: 'text',  rd_rhythm: 'text',
};


const ACTION_SECTION: Record<string, string> = {
	ov_analyze: 'vue-ensemble', ov_gaps: 'vue-ensemble',
	bs_develop: 'brainstorming', bs_connections: 'brainstorming',
	bs_generate: 'brainstorming', bs_group: 'brainstorming',
	li_next: 'repliques', li_rewrite: 'repliques', li_coherent: 'repliques', li_context: 'repliques',
	st_balance: 'structure', st_missing: 'structure',
	st_alternative: 'structure', st_develop: 'structure',
	ch_deepen: 'personnages', ch_contradiction: 'personnages',
	ch_arc: 'personnages', ch_tensions: 'personnages',
	rd_continue: 'redaction', rd_rewrite: 'redaction', rd_stage_dir: 'redaction',
	rd_coherent: 'redaction', rd_rhythm: 'redaction',
};

// ─── Construction des prompts ─────────────────────────────────────────────────

async function buildPrompt(
	action: string,
	projectId: string,
	ctx: Record<string, string>
): Promise<string> {
	// Helpers
	const notEmpty = (v: string | null | undefined, label: string) =>
		v ? `${label} : ${v}\n` : '';

	switch (action) {

		// ── Vue d'ensemble ─────────────────────────────────────────────
		case 'ov_analyze': {
			const [proj] = await db.select().from(projects).where(eq(projects.id, projectId));
			const chars = await db.select({ name: characters.name, role: characters.role })
				.from(characters).where(eq(characters.projectId, projectId));
			const scenesData = await db.select({ status: scenes.status })
				.from(scenes).where(eq(scenes.projectId, projectId));
			const described = scenesData.filter((s) => s.status !== 'Idée').length;
			const charList = chars.map((c) => `${c.name}${c.role ? ` (${c.role})` : ''}`).join(', ');
			return `Analyse cette pièce de théâtre en cours d'écriture.

TITRE : ${proj.title}
STATUT : ${proj.status}
${notEmpty(proj.synopsis, 'SYNOPSIS')}
PERSONNAGES (${chars.length}) : ${charList || 'Aucun'}
STRUCTURE : ${scenesData.length} scènes dont ${described} décrites.
${notEmpty(proj.notes, 'NOTES')}
Donne une analyse synthétique de l'état du projet : forces, potentiel dramatique, cohérence d'ensemble. Prose, 3-5 paragraphes maximum.`;
		}

		case 'ov_gaps': {
			const [proj] = await db.select().from(projects).where(eq(projects.id, projectId));
			const chars = await db.select({ name: characters.name, psychology: characters.psychology,
				desire: characters.desire, need: characters.need })
				.from(characters).where(eq(characters.projectId, projectId));
			const actsData = await db.select({ id: acts.id, number: acts.number, title: acts.title, description: acts.description })
				.from(acts).where(eq(acts.projectId, projectId)).orderBy(asc(acts.position));
			const scenesData = await db.select({ number: scenes.number, title: scenes.title,
				actId: scenes.actId, summary: scenes.summary, status: scenes.status })
				.from(scenes).where(eq(scenes.projectId, projectId));

			const structureLines = actsData.map((a) => {
				const scList = scenesData.filter((s) => s.actId === a.id)
					.map((s) => `  Scène ${s.number}${s.title ? ' — ' + s.title : ''} [${s.status}]${s.summary ? ' : ' + s.summary : ''}`)
					.join('\n');
				return `Acte ${a.number}${a.title ? ' — ' + a.title : ''}${a.description ? ' (' + a.description + ')' : ''}\n${scList}`;
			}).join('\n');

			const charLines = chars.map((c) => {
				const gaps = [];
				if (!c.psychology) gaps.push('psychologie manquante');
				if (!c.desire) gaps.push('désir non défini');
				if (!c.need) gaps.push('besoin non défini');
				return `${c.name}${gaps.length ? ' [' + gaps.join(', ') + ']' : ''}`;
			}).join('\n');

			return `Identifie les zones encore floues ou incomplètes dans cette pièce.

TITRE : ${proj.title}
${notEmpty(proj.synopsis, 'SYNOPSIS')}
PERSONNAGES :
${charLines || 'Aucun'}

STRUCTURE :
${structureLines || 'Aucune scène définie'}

Quelles sont les lacunes les plus importantes ? Qu'est-ce qui manque pour que la pièce soit cohérente ? Sois précis et constructif.`;
		}

		// ── Brainstorming ──────────────────────────────────────────────
		case 'bs_develop': {
			const [proj] = await db.select({ title: projects.title, synopsis: projects.synopsis })
				.from(projects).where(eq(projects.id, projectId));
			return `Développe cette idée pour une pièce de théâtre.

PIÈCE : ${proj.title}
${notEmpty(proj.synopsis, 'SYNOPSIS')}
IDÉE : ${ctx.ideaContent}

Propose des pistes de développement, des angles dramatiques, des implications narratives ou thématiques pour cette idée. Prose, 2-4 paragraphes.`;
		}

		case 'bs_connections': {
			const [proj] = await db.select({ title: projects.title, synopsis: projects.synopsis })
				.from(projects).where(eq(projects.id, projectId));
			const chars = await db.select({ name: characters.name, role: characters.role })
				.from(characters).where(eq(characters.projectId, projectId));
			const charList = chars.map((c) => `${c.name}${c.role ? ` (${c.role})` : ''}`).join(', ');
			return `Analyse les connexions entre cette idée et les éléments existants de la pièce.

PIÈCE : ${proj.title}
${notEmpty(proj.synopsis, 'SYNOPSIS')}
PERSONNAGES : ${charList || 'Aucun'}

IDÉE À ANALYSER : ${ctx.ideaContent}

Quels liens fais-tu avec les personnages, la structure, les thèmes ? Comment cette idée s'insère-t-elle dans l'ensemble ?`;
		}

		case 'bs_generate': {
			const [proj] = await db.select({ title: projects.title, synopsis: projects.synopsis })
				.from(projects).where(eq(projects.id, projectId));
			const ideasData = await db.select({ content: ideas.content })
				.from(ideas).where(and(eq(ideas.projectId, projectId), eq(ideas.archived, false)));
			const existingList = ideasData.slice(0, 10).map((i) => `- ${i.content}`).join('\n');
			return `Génère 5 nouvelles idées pour cette pièce de théâtre.

TITRE : ${proj.title}
${notEmpty(proj.synopsis, 'SYNOPSIS')}
IDÉES EXISTANTES :
${existingList || 'Aucune'}

Propose 5 idées originales qui enrichissent la pièce. Chaque idée doit être brève (1-2 phrases).

Réponds UNIQUEMENT avec un tableau JSON valide, sans texte avant ni après :
[{"content": "Première idée"}, {"content": "Deuxième idée"}, ...]`;
		}

		case 'bs_group': {
			const [proj] = await db.select({ title: projects.title }).from(projects).where(eq(projects.id, projectId));
			const ideasData = await db.select({ content: ideas.content })
				.from(ideas).where(and(eq(ideas.projectId, projectId), eq(ideas.archived, false)));
			const ideasList = ideasData.map((i, n) => `${n + 1}. ${i.content}`).join('\n');
			return `Regroupe et synthétise ces idées de brainstorming.

PIÈCE : ${proj.title}

IDÉES :
${ideasList || 'Aucune idée'}

Identifie les thèmes communs, les motifs récurrents, les tensions productives. Propose une synthèse organisée.`;
		}

		// ── Répliques ──────────────────────────────────────────────────
		case 'li_next': {
			const [proj] = await db.select({ title: projects.title }).from(projects).where(eq(projects.id, projectId));
			const [line] = await db.select().from(lines).where(eq(lines.id, ctx.lineId));
			const char = line.characterId
				? (await db.select({ name: characters.name, psychology: characters.psychology })
					.from(characters).where(eq(characters.id, line.characterId)))[0]
				: null;
			return `Propose 3 répliques qui pourraient suivre celle-ci dans une pièce de théâtre.

PIÈCE : ${proj.title}
${char ? `PERSONNAGE : ${char.name}\n` : ''}${notEmpty(char?.psychology, 'PSYCHOLOGIE DU PERSONNAGE')}${notEmpty(line.context, 'CONTEXTE')}
RÉPLIQUE : ${line.content}

Réponds UNIQUEMENT avec un tableau JSON valide, sans texte avant ni après :
[{"content": "Première réplique"}, {"content": "Deuxième réplique"}, {"content": "Troisième réplique"}]`;
		}

		case 'li_rewrite': {
			const [line] = await db.select().from(lines).where(eq(lines.id, ctx.lineId));
			const char = line.characterId
				? (await db.select({ name: characters.name }).from(characters).where(eq(characters.id, line.characterId)))[0]
				: null;
			return `Propose 3 variantes de cette réplique dans des registres différents (plus lyrique, plus abrupt, plus ironique…).

${char ? `PERSONNAGE : ${char.name}\n` : ''}RÉPLIQUE ORIGINALE : ${line.content}

Réponds UNIQUEMENT avec un tableau JSON valide, sans texte avant ni après :
[{"content": "Variante 1 — plus lyrique : ..."}, {"content": "Variante 2 — plus abrupt : ..."}, {"content": "Variante 3 — plus ironique : ..."}]`;
		}

		case 'li_coherent': {
			const [line] = await db.select().from(lines).where(eq(lines.id, ctx.lineId));
			const char = line.characterId
				? (await db.select().from(characters).where(eq(characters.id, line.characterId)))[0]
				: null;
			return `Cette réplique est-elle cohérente avec le personnage qui la dit ?

${char ? `PERSONNAGE : ${char.name}\n${notEmpty(char.role, 'RÔLE')}${notEmpty(char.psychology, 'PSYCHOLOGIE')}${notEmpty(char.desire, 'DÉSIR')}${notEmpty(char.need, 'BESOIN')}` : 'Personnage non défini.'}
RÉPLIQUE : ${line.content}

Analyse brièvement la cohérence ou les tensions entre cette réplique et la personnalité du personnage.`;
		}

		case 'li_context': {
			const [proj] = await db.select({ title: projects.title }).from(projects).where(eq(projects.id, projectId));
			return `À partir de cette réplique isolée, imagine la situation dramatique qui pourrait l'entourer.

PIÈCE : ${proj.title}
RÉPLIQUE : ${ctx.lineContent}

Décris la situation dramatique probable : qui parle, à qui, dans quel contexte, avec quel enjeu ?`;
		}

		// ── Structure ──────────────────────────────────────────────────
		case 'st_balance':
		case 'st_missing': {
			const [proj] = await db.select({ title: projects.title, synopsis: projects.synopsis })
				.from(projects).where(eq(projects.id, projectId));
			const actsData = await db.select().from(acts).where(eq(acts.projectId, projectId)).orderBy(asc(acts.position));
			const scenesData = await db.select().from(scenes).where(eq(scenes.projectId, projectId));
			const structureLines = actsData.map((a) => {
				const sc = scenesData.filter((s) => s.actId === a.id)
					.map((s) => `  Sc.${s.number}${s.title ? ' ' + s.title : ''} [${s.status}]${s.summary ? ' — ' + s.summary : ''}`)
					.join('\n');
				return `Acte ${a.number}${a.title ? ' — ' + a.title : ''}${a.tone ? ' (ton : ' + a.tone + ')' : ''}\n${sc || '  (aucune scène)'}`;
			}).join('\n');

			if (action === 'st_balance') {
				return `Analyse l'équilibre dramatique de cette pièce.

TITRE : ${proj.title}
${notEmpty(proj.synopsis, 'SYNOPSIS')}
STRUCTURE :
${structureLines || 'Aucune structure définie'}

Commente la répartition des tensions, le rythme, les ruptures de ton, les crescendos dramatiques. La structure est-elle équilibrée ?`;
			} else {
				return `Quelles étapes narratives manquent dans cette pièce ?

TITRE : ${proj.title}
${notEmpty(proj.synopsis, 'SYNOPSIS')}
STRUCTURE :
${structureLines || 'Aucune structure définie'}

Identifie les étapes dramatiques potentiellement absentes : exposition, nœud, péripéties, crise, dénouement, etc.`;
			}
		}

		case 'st_alternative': {
			const [proj] = await db.select({ title: projects.title, synopsis: projects.synopsis })
				.from(projects).where(eq(projects.id, projectId));
			const actsData = await db.select().from(acts).where(eq(acts.projectId, projectId)).orderBy(asc(acts.position));
			const scenesData = await db.select({ number: scenes.number, title: scenes.title,
				actId: scenes.actId, summary: scenes.summary })
				.from(scenes).where(eq(scenes.projectId, projectId));
			const structureLines = actsData.map((a) => {
				const sc = scenesData.filter((s) => s.actId === a.id)
					.map((s) => `  Sc.${s.number}${s.title ? ' ' + s.title : ''}${s.summary ? ' : ' + s.summary : ''}`)
					.join('\n');
				return `Acte ${a.number}${a.title ? ' — ' + a.title : ''}\n${sc || '  (aucune scène)'}`;
			}).join('\n');

			return `Propose un découpage alternatif pour cette pièce.

TITRE : ${proj.title}
${notEmpty(proj.synopsis, 'SYNOPSIS')}
STRUCTURE ACTUELLE :
${structureLines || 'Aucune'}

Suggère 3 façons différentes de découper cette pièce (actes, scènes, séquences).

Réponds UNIQUEMENT avec un tableau JSON valide, sans texte avant ni après :
[{"content": "Proposition 1 : ..."}, {"content": "Proposition 2 : ..."}, {"content": "Proposition 3 : ..."}]`;
		}

		case 'st_develop': {
			const [proj] = await db.select({ title: projects.title }).from(projects).where(eq(projects.id, projectId));
			const [scene] = await db.select().from(scenes).where(eq(scenes.id, ctx.sceneId));
			const [act] = await db.select({ number: acts.number }).from(acts).where(eq(acts.id, scene.actId));
			const charIds = await db.select({ characterId: sceneCharacters.characterId })
				.from(sceneCharacters).where(eq(sceneCharacters.sceneId, ctx.sceneId));
			const ids = charIds.map((c) => c.characterId);
			const charRows = ids.length > 0
				? await db.select({ id: characters.id, name: characters.name }).from(characters).where(inArray(characters.id, ids))
				: [];
			const nameMap = new Map(charRows.map((c) => [c.id, c.name]));
			const charNames = ids.map((id) => nameMap.get(id));
			return `Développe cette scène pour enrichir son contenu dramatique.

PIÈCE : ${proj.title}
ACTE ${act?.number ?? '?'} — SCÈNE ${scene.number}${scene.title ? ' : ' + scene.title : ''}
${notEmpty(scene.location, 'LIEU')}${notEmpty(scene.summary, 'RÉSUMÉ ACTUEL')}${notEmpty(scene.dramaticStakes, 'ENJEU DRAMATIQUE')}PERSONNAGES : ${charNames.filter(Boolean).join(', ') || 'Non définis'}

Propose des idées d'action, de dialogue, de tensions pour développer cette scène.`;
		}

		// ── Personnages ────────────────────────────────────────────────
		case 'ch_deepen':
		case 'ch_contradiction': {
			const [char] = await db.select().from(characters).where(eq(characters.id, ctx.characterId));
			if (action === 'ch_deepen') {
				return `Approfondis la psychologie de ce personnage de théâtre.

NOM : ${char.name}
${notEmpty(char.role, 'RÔLE')}${notEmpty(char.psychology, 'PSYCHOLOGIE')}${notEmpty(char.desire, 'DÉSIR')}${notEmpty(char.need, 'BESOIN')}${notEmpty(char.arc, 'ARC NARRATIF')}${notEmpty(char.notes, 'NOTES')}
Propose des pistes d'intériorité, de complexité, de contradictions qui enrichiraient ce personnage.`;
			} else {
				return `Quelle est la contradiction principale de ce personnage ?

NOM : ${char.name}
${notEmpty(char.role, 'RÔLE')}${notEmpty(char.psychology, 'PSYCHOLOGIE')}${notEmpty(char.desire, 'DÉSIR')}${notEmpty(char.need, 'BESOIN')}
Identifie le conflit interne fondamental — la tension entre ce qu'il veut et ce dont il a besoin, entre sa façade et son intérieur.`;
			}
		}

		case 'ch_arc': {
			const [char] = await db.select().from(characters).where(eq(characters.id, ctx.characterId));
			const charScenes = await db
				.select({ number: scenes.number, title: scenes.title, actNumber: acts.number })
				.from(sceneCharacters)
				.innerJoin(scenes, eq(sceneCharacters.sceneId, scenes.id))
				.innerJoin(acts, eq(scenes.actId, acts.id))
				.where(eq(sceneCharacters.characterId, ctx.characterId))
				.orderBy(asc(acts.position), asc(scenes.position));
			const scenesLine = charScenes
				.map((s) => `Acte ${s.actNumber} · Sc.${s.number}${s.title ? ' — ' + s.title : ''}`)
				.join(', ');
			return `Comment ce personnage pourrait-il évoluer scène par scène ?

NOM : ${char.name}
${notEmpty(char.psychology, 'PSYCHOLOGIE')}${notEmpty(char.desire, 'DÉSIR')}${notEmpty(char.need, 'BESOIN')}${notEmpty(char.arc, 'ARC DÉCLARÉ')}
SCÈNES OÙ IL APPARAÎT : ${scenesLine || 'Aucune'}

Trace un arc narratif possible, scène par scène, montrant l'évolution intérieure du personnage.`;
		}

		case 'ch_tensions': {
			const [char] = await db.select().from(characters).where(eq(characters.id, ctx.characterId));
			const rels = await db
				.select({ type: characterRelationships.relationshipType,
					desc: characterRelationships.description, targetId: characterRelationships.targetCharacterId })
				.from(characterRelationships)
				.where(eq(characterRelationships.characterId, ctx.characterId));
			const targetIds = rels.map((r) => r.targetId);
			const targetRows = targetIds.length > 0
				? await db.select({ id: characters.id, name: characters.name }).from(characters).where(inArray(characters.id, targetIds))
				: [];
			const targetMap = new Map(targetRows.map((t) => [t.id, t.name]));
			const relLines = rels.map((r) => `- ${targetMap.get(r.targetId) ?? '?'} (${r.type})${r.desc ? ' : ' + r.desc : ''}`);
			return `Analyse les tensions entre ce personnage et les autres.

NOM : ${char.name}
${notEmpty(char.psychology, 'PSYCHOLOGIE')}${notEmpty(char.desire, 'DÉSIR')}${notEmpty(char.need, 'BESOIN')}
RELATIONS :
${relLines.join('\n') || 'Aucune relation définie'}

Quelles dynamiques conflictuelles ou complémentaires existent ? Quelles tensions pourraient alimenter des scènes fortes ?`;
		}

		// ── Rédaction ──────────────────────────────────────────────────
		case 'rd_continue':
		case 'rd_coherent':
		case 'rd_rhythm': {
			const [proj] = await db.select({ title: projects.title }).from(projects).where(eq(projects.id, projectId));
			const [scene] = await db.select().from(scenes).where(eq(scenes.id, ctx.sceneId));
			const [act] = await db.select({ number: acts.number, tone: acts.tone }).from(acts).where(eq(acts.id, scene.actId));
			const blocks = await db.select().from(scriptBlocks)
				.where(eq(scriptBlocks.sceneId, ctx.sceneId))
				.orderBy(asc(scriptBlocks.position));
			const charIds = await db.select({ characterId: sceneCharacters.characterId })
				.from(sceneCharacters).where(eq(sceneCharacters.sceneId, ctx.sceneId));
			// Tous les characterIds uniques : scène + blocs
			const allCharIds = [
				...charIds.map((c) => c.characterId),
				...blocks.filter((b) => b.characterId).map((b) => b.characterId!),
			];
			const uniqueCharIds = [...new Set(allCharIds)];
			const charRows = uniqueCharIds.length > 0
				? await db.select({ id: characters.id, name: characters.name, psychology: characters.psychology })
					.from(characters).where(inArray(characters.id, uniqueCharIds))
				: [];
			const charMap = new Map(charRows.map((c) => [c.id, c]));
			const sceneCharsData = charIds.map(({ characterId }) => charMap.get(characterId)).filter(Boolean);
			const sceneCharNames = sceneCharsData.map((c) => c!.name);

			const blocksText = blocks.map((b) => {
				if (b.type === 'line') {
					const name = b.characterId ? (charMap.get(b.characterId)?.name ?? 'PERSONNAGE') : 'PERSONNAGE';
					return `${name.toUpperCase()} : ${b.content}`;
				}
				return `(${b.content})`;
			}).join('\n');

			const sceneName = `Acte ${act?.number ?? '?'} · Sc.${scene.number}${scene.title ? ' — ' + scene.title : ''}`;

			if (action === 'rd_continue') {
				return `Continue ce dialogue de pièce de théâtre.

PIÈCE : ${proj.title}
SCÈNE : ${sceneName}
${notEmpty(scene.dramaticStakes, 'ENJEU')}${act?.tone ? `TON DE L'ACTE : ${act.tone}\n` : ''}PERSONNAGES EN SCÈNE : ${sceneCharNames.join(', ') || 'Non définis'}

DIALOGUE ACTUEL :
${blocksText || '(vide)'}

Propose la suite naturelle (3-5 échanges).

Réponds UNIQUEMENT avec un tableau JSON valide, sans texte avant ni après :
[{"type": "line", "character": "NOM", "content": "Réplique"}, {"type": "stage_direction", "content": "(didascalie)"}]`;
			} else if (action === 'rd_coherent') {
				const charsContext = sceneCharsData.map((c) =>
					`${c!.name}${c!.psychology ? ' — ' + c!.psychology : ''}`
				).join('\n');
				return `Vérifie la cohérence de ce dialogue avec les personnages.

PERSONNAGES EN SCÈNE :
${charsContext || 'Non définis'}

DIALOGUE :
${blocksText || '(vide)'}

Le dialogue est-il cohérent avec les psychologies des personnages ? Signale les ruptures de ton ou d'intention.`;
			} else {
				return `Analyse le rythme de cette scène.

SCÈNE : ${sceneName}
PERSONNAGES : ${sceneCharNames.join(', ') || 'Non définis'}

DIALOGUE :
${blocksText || '(vide)'}

Analyse la longueur des répliques, les silences (didascalies), le tempo dramatique, les accélérations et ralentissements.`;
			}
		}

		case 'rd_rewrite': {
			const [block] = await db.select().from(scriptBlocks).where(eq(scriptBlocks.id, ctx.blockId));
			const [scene] = await db.select({ number: scenes.number, title: scenes.title, dramaticStakes: scenes.dramaticStakes })
				.from(scenes).where(eq(scenes.id, block.sceneId));
			const charName = block.characterId
				? (await db.select({ name: characters.name }).from(characters).where(eq(characters.id, block.characterId)))[0]?.name
				: null;
			return `Propose 3 façons de réécrire cette réplique.

${charName ? `PERSONNAGE : ${charName}\n` : ''}RÉPLIQUE ORIGINALE : ${block.content}
SCÈNE : Sc.${scene.number}${scene.title ? ' — ' + scene.title : ''}${notEmpty(scene.dramaticStakes, 'ENJEU')}
Réponds UNIQUEMENT avec un tableau JSON valide, sans texte avant ni après :
[{"content": "Version 1"}, {"content": "Version 2"}, {"content": "Version 3"}]`;
		}

		case 'rd_stage_dir': {
			const [proj] = await db.select({ title: projects.title }).from(projects).where(eq(projects.id, projectId));
			const [scene] = await db.select().from(scenes).where(eq(scenes.id, ctx.sceneId));
			const blocks = await db.select().from(scriptBlocks)
				.where(eq(scriptBlocks.sceneId, ctx.sceneId))
				.orderBy(asc(scriptBlocks.position));
			const charMap = new Map<string, string>();
			for (const b of blocks) {
				if (b.characterId && !charMap.has(b.characterId)) {
					const [c] = await db.select({ name: characters.name }).from(characters).where(eq(characters.id, b.characterId));
					if (c) charMap.set(b.characterId, c.name);
				}
			}
			const blocksText = blocks.slice(-6).map((b) => {
				if (b.type === 'line') {
					const name = b.characterId ? (charMap.get(b.characterId) ?? 'PERSONNAGE') : 'PERSONNAGE';
					return `${name.toUpperCase()} : ${b.content}`;
				}
				return `(${b.content})`;
			}).join('\n');

			return `Suggère 3 didascalies pour ce moment de la pièce.

PIÈCE : ${proj.title}
SCÈNE : Sc.${scene.number}${scene.title ? ' — ' + scene.title : ''}

CONTEXTE RÉCENT :
${blocksText || '(début de scène)'}

Propose des indications scéniques pertinentes (gestes, déplacements, tons, silences, lumière).

Réponds UNIQUEMENT avec un tableau JSON valide, sans texte avant ni après :
[{"content": "(Didascalie 1)"}, {"content": "(Didascalie 2)"}, {"content": "(Didascalie 3)"}]`;
		}

		default:
			throw new Error(`Action inconnue : ${action}`);
	}
}

// ─── Handler ──────────────────────────────────────────────────────────────────

export const POST: RequestHandler = async ({ request, params }) => {
	// Vérification désactivation globale
	const [disabledPref] = await db.select().from(preferences)
		.where(eq(preferences.key, 'ai_disabled'));
	if (disabledPref?.value === '1') {
		error(403, 'IA désactivée');
	}

	const body = await request.json() as { action: string; context: Record<string, string> };
	const { action, context } = body;

	if (!ACTION_FORMAT[action]) {
		error(400, `Action inconnue : ${action}`);
	}

	const projectId = params.projet;

	try {
		const prompt = await buildPrompt(action, projectId, context ?? {});
		const raw = await callClaude(prompt);
		const result = parseAiResponse(raw, ACTION_FORMAT[action]);

		// Persistance asynchrone (non bloquant pour la réponse)
		void saveAiExchange(projectId, ACTION_SECTION[action], prompt, raw).catch(console.error);

		return json({ result });
	} catch (err) {
		const msg = err instanceof Error ? err.message : String(err);
		error(502, `Erreur IA : ${msg}`);
	}
};
