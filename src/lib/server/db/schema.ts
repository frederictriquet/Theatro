// Schéma complet — [SPEC-DB]
import { integer, sqliteTable, text, primaryKey } from 'drizzle-orm/sqlite-core';

// ─── Projets ─────────────────────────────────────────────────────────────────

export const projects = sqliteTable('projects', {
	id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
	title: text('title').notNull(),
	synopsis: text('synopsis'),
	status: text('status').notNull().default('En développement'),
	notes: text('notes'),
	createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
	updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
	archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
});

// ─── Personnages ─────────────────────────────────────────────────────────────

export const characters = sqliteTable('characters', {
	id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
	projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	aliases: text('aliases'), // Chaîne séparée par des virgules ("surnom1, surnom2")
	role: text('role'),
	age: text('age'),
	physicalDescription: text('physical_description'),
	psychology: text('psychology'),
	desire: text('desire'),
	need: text('need'),
	arc: text('arc'),
	notes: text('notes'),
	actorName: text('actor_name'),
	createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
	updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const characterRelationships = sqliteTable('character_relationships', {
	id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
	characterId: text('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
	targetCharacterId: text('target_character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
	relationshipType: text('relationship_type').notNull(),
	description: text('description'),
});

// ─── Structure ───────────────────────────────────────────────────────────────

export const acts = sqliteTable('acts', {
	id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
	projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
	number: integer('number').notNull(),
	title: text('title'),
	description: text('description'),
	tone: text('tone'),
	position: integer('position').notNull().default(0),
});

export const scenes = sqliteTable('scenes', {
	id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
	actId: text('act_id').notNull().references(() => acts.id, { onDelete: 'cascade' }),
	projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
	number: integer('number').notNull(),
	title: text('title'),
	location: text('location'),
	timeOfDay: text('time_of_day'),
	summary: text('summary'),
	dramaticStakes: text('dramatic_stakes'),
	status: text('status').notNull().default('Idée'),
	position: integer('position').notNull().default(0),
});

export const sceneCharacters = sqliteTable('scene_characters', {
	sceneId: text('scene_id').notNull().references(() => scenes.id, { onDelete: 'cascade' }),
	characterId: text('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
}, (t) => [primaryKey({ columns: [t.sceneId, t.characterId] })]);

// ─── Brainstorming ───────────────────────────────────────────────────────────

export const ideas = sqliteTable('ideas', {
	id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
	projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
	content: text('content').notNull(),
	archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
	position: integer('position').notNull().default(0),
	createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
	updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

// Table séparée pour les tags (filtrage efficace) — [SPEC-DB note analyse]
export const ideaTags = sqliteTable('idea_tags', {
	ideaId: text('idea_id').notNull().references(() => ideas.id, { onDelete: 'cascade' }),
	tag: text('tag').notNull(),
}, (t) => [primaryKey({ columns: [t.ideaId, t.tag] })]);

// ─── Répliques ───────────────────────────────────────────────────────────────

export const lines = sqliteTable('lines', {
	id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
	projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
	characterId: text('character_id').references(() => characters.id, { onDelete: 'set null' }),
	// Destination optionnelle : scène OU acte
	sceneId: text('scene_id').references(() => scenes.id, { onDelete: 'set null' }),
	actId: text('act_id').references(() => acts.id, { onDelete: 'set null' }),
	content: text('content').notNull(),
	context: text('context'),
	status: text('status').notNull().default('Brouillon'),
	createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

// ─── Script (Rédaction) ──────────────────────────────────────────────────────

export const scriptBlocks = sqliteTable('script_blocks', {
	id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
	sceneId: text('scene_id').notNull().references(() => scenes.id, { onDelete: 'cascade' }),
	projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
	type: text('type').notNull(), // 'line' | 'stage_direction'
	characterId: text('character_id').references(() => characters.id, { onDelete: 'set null' }),
	content: text('content').notNull(),
	position: integer('position').notNull().default(0),
	// Traçabilité import depuis Répliques — [SPEC-DB note analyse]
	sourceLineId: text('source_line_id').references(() => lines.id, { onDelete: 'set null' }),
	createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

// ─── Échanges IA ─────────────────────────────────────────────────────────────

export const aiHistory = sqliteTable('ai_history', {
	id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
	projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
	section: text('section').notNull(),
	prompt: text('prompt').notNull(),
	response: text('response').notNull(),
	createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

// ─── Préférences ─────────────────────────────────────────────────────────────

export const preferences = sqliteTable('preferences', {
	key: text('key').primaryKey(),
	value: text('value').notNull(),
});

// ─── Conducteur — Cues techniques ────────────────────────────────────────────

export const cues = sqliteTable('cues', {
	id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
	projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
	sceneId: text('scene_id').notNull().references(() => scenes.id, { onDelete: 'cascade' }),
	// Ancre "go" : bloc de script auquel le cue est attaché
	scriptBlockId: text('script_block_id').notNull().references(() => scriptBlocks.id, { onDelete: 'cascade' }),
	type: text('type').notNull().default('LX'), // 'LX' | 'SQ' | texte libre
	number: text('number').notNull().default(''),
	description: text('description'),
	notes: text('notes'),
	// Stand-by = simple flag d'affichage, pas une seconde position [SPEC-conducteur]
	hasStandby: integer('has_standby', { mode: 'boolean' }).notNull().default(false),
	status: text('status').notNull().default('à vérifier'), // 'à vérifier' | 'prêt'
	position: integer('position').notNull().default(0),
	createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

// ─── Comédiens (entité globale, hors projet) ──────────────────────────────────

export const comedians = sqliteTable('comedians', {
	id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
	name: text('name').notNull(),
	ageRange: text('age_range'),
	physique: text('physique'),
	preferredRoles: text('preferred_roles'),
	training: text('training'),
	notes: text('notes'),
	createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

// ─── Distribution (comédien × projet × personnage) ────────────────────────────

export const distributions = sqliteTable('distributions', {
	id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
	comedianId: text('comedian_id').notNull().references(() => comedians.id, { onDelete: 'cascade' }),
	projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
	// Null si le comédien est dans la pièce sans rôle assigné
	characterId: text('character_id').references(() => characters.id, { onDelete: 'set null' }),
	status: text('status').notNull().default('envisagé'), // 'confirmé' | 'envisagé'
	notes: text('notes'),
	createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});
