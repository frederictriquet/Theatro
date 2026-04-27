# Revue de code — Theatro

> Revue effectuée le 2026-04-12 sur la branche `master` (79f0e90).
> Périmètre : tous les fichiers sous `src/`.

---

## 1. Exceptions catchées silencieusement ⛔

### 1.1 `src/lib/server/ai.ts:86-88` — violation directe des règles projet

```typescript
} catch {
    // Fallback silencieux — pas d'erreur bloquante
}
```

Le `catch` dans `parseAiResponse` avale toute exception de `JSON.parse` sans la logger.
Le commentaire "fallback silencieux" ne constitue pas une justification valable : si le modèle renvoie du JSON malformé, c'est un bug à diagnostiquer, pas à ignorer.

**Correction** : `console.warn('[ai] parseAiResponse: JSON invalide :', err)`

---

### 1.2 `src/routes/[projet]/brainstorming/+page.server.ts:71-74` — violation directe des règles projet

```typescript
try {
    await db.insert(ideaTags).values({ ideaId, tag });
} catch {
    // Doublon ignoré (contrainte de clé primaire)
}
```

Le `catch` suppose que **toute** exception est une violation de contrainte de clé primaire. En réalité, toute erreur SQLite (connexion, FK invalide, etc.) sera silencieusement absorbée. Le code devrait :
1. Inspecter `err.code === 'SQLITE_CONSTRAINT_PRIMARYKEY'` pour confirmer que c'est bien un doublon
2. Logger toute autre erreur inattendue

**Correction** :
```typescript
} catch (err: unknown) {
    const code = (err as { code?: string }).code;
    if (code !== 'SQLITE_CONSTRAINT_PRIMARYKEY') {
        console.error('[brainstorming] addTag inattendu :', err);
        throw err;
    }
}
```

---

## 2. Duplication de code

### 2.1 Type `AiResult` redéfini 6 fois ⚠️

Le type est défini canoniquement dans `src/lib/server/ai.ts` et **re-défini quasi-identiquement** dans :

| Fichier | Lignes |
|---|---|
| `[projet]/vue-ensemble/+page.svelte` | 63–66 |
| `[projet]/brainstorming/+page.svelte` | 125–128 |
| `[projet]/repliques/+page.svelte` | 108–111 |
| `[projet]/structure/+page.svelte` | 163–166 |
| `[projet]/personnages/[personnage]/+page.svelte` | 43–46 |
| `[projet]/redaction/+page.svelte` | 236–239 |

**Correction** : Créer `src/lib/types.ts` avec les types exportés `AiResult`, `AiListItem`, `AiScriptBlock`, importés dans chaque composant. Les composants Svelte 5 peuvent importer depuis `$lib`.

---

### 2.2 Fonction `callAi` copiée 6 fois ⚠️

La fonction est identique dans 6 composants (seul le paramètre `context` par défaut varie) :

| Fichier | Lignes |
|---|---|
| `vue-ensemble/+page.svelte` | 73–92 |
| `brainstorming/+page.svelte` | 159–178 |
| `repliques/+page.svelte` | 119–138 |
| `structure/+page.svelte` | 174–193 |
| `personnages/[personnage]/+page.svelte` | 52–71 |
| `redaction/+page.svelte` | 245–265 |

**Correction** : Extraire dans `src/lib/ai-client.ts` une fonction (ou un Svelte store réactif) :
```typescript
export function createAiCaller(projectId: string) {
    let aiLoading = $state<string | null>(null);
    let aiResult = $state<AiResult | null>(null);
    let aiError = $state<string | null>(null);
    async function callAi(action: string, context: Record<string, string> = {}) { ... }
    return { get aiLoading() { return aiLoading; }, ... callAi };
}
```

---

### 2.3 Logique de navigation de scènes dupliquée (Rédaction ↔ Conducteur)

`redaction/+page.svelte:10-35` et `conducteur/+page.svelte:10-33` sont **bit-à-bit identiques** :
- Calcul `orderedScenes`
- IIFE `_initialSceneId`
- Dérivés `currentScene`, `currentAct`, `currentIdx`, `prevScene`, `nextScene`

Il s'agit de ~25 lignes copiées pour la même logique.

**Correction** : Extraire dans `src/lib/scene-nav.svelte.ts` (Svelte 5 runes compatible).

---

### 2.4 Fonction `formatDate` copiée 3 fois

Identique dans :
- `vue-ensemble/+page.svelte:95-99`
- `brainstorming/+page.svelte:181-186`
- `repliques/+page.svelte:100-104`

**Correction** : Exporter depuis `src/lib/utils.ts`.

---

### 2.5 Pattern debounced save (`scheduleSave`) copié 4 fois

Le pattern `Map<string, ReturnType<typeof setTimeout>>` + `scheduleSave` est dupliqué dans :
- `brainstorming/+page.svelte:88-97`
- `repliques/+page.svelte:70-79`
- `structure/+page.svelte:135-141`
- `redaction/+page.svelte:198-206`

---

### 2.6 `silentEnhance` copié 3 fois

```typescript
// brainstorming :
const silentEnhance = () => async () => {};
// repliques, structure, redaction :
function silentEnhance() { return async () => {}; }
```

---

### 2.7 `statusSlug` / `statusClass` — deux implémentations incohérentes

Fonction copiée dans 5 fichiers avec deux variantes différentes :

| Fichier | Implémentation |
|---|---|
| `+page.svelte` (index) | `statusClass` — retire `'`, garde les accents |
| `vue-ensemble`, `repliques`, `personnages/[personnage]`, `structure` | `statusSlug` — retire les accents (NFD), **garde `'`** |

---

## 3. Bug — `statusSlug` et apostrophe dans les classes CSS

**Fichier** : `[projet]/vue-ensemble/+page.svelte:15-17` (et autres fichiers utilisant `statusSlug`)

Pour le statut `"En cours d'écriture"` :

```
statusSlug("En cours d'écriture")
  → "en cours d'écriture"       // toLowerCase()
  → "en cours d'ecriture"       // NFD + strip combining (retire accent sur é)
  → "en-cours-d'ecriture"       // replace spaces
```

Le résultat **contient une apostrophe**, ce qui produit un nom de classe CSS invalide. La règle CSS attendue est :
```css
.status-select--en-cours-decriture { ... }
```
mais la classe générée est `.status-select--en-cours-d'ecriture` → **les styles ne s'appliquent pas** pour ce statut.

**Correction** : Unifier en une seule fonction dans `src/lib/utils.ts` :
```typescript
export function statusSlug(s: string): string {
    return s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')  // accents
        .replace(/['\u2019]/g, '')         // apostrophes
        .replace(/\s+/g, '-');
}
```

---

## 4. Validation d'entrées côté serveur

### 4.1 Paramètre `id` non vérifié dans de nombreuses actions

`data.get('id') as string` retourne `null` si le champ est absent — le cast TypeScript masque ce `null`. SQLite exécute alors `WHERE id = null`, qui ne correspond à aucune ligne (silencieux et non signalé).

Fichiers concernés :
- `+page.server.ts` (index) : `rename`, `updateStatus`, `archive` (l. 27–56)
- `brainstorming/+page.server.ts` : `update`, `delete`, `archive`, `removeTag`, `promote`
- `structure/+page.server.ts` : `updateAct`, `deleteAct`, `updateScene`, `deleteScene`
- `redaction/+page.server.ts` : `updateBlock`, `deleteBlock`
- `conducteur/+page.server.ts` : `updateCue`, `deleteCue`, `toggleStatus`
- `distribution/+page.server.ts` : `updateStatus`, `updateNotes`, `delete`
- `comediens/+page.server.ts` : `delete`
- `comediens/[comedien]/+page.server.ts` : `update`

---

### 4.2 Absence de vérification d'appartenance au projet (IDOR potentiel)

Les actions qui opèrent sur une entité par son `id` (ex: `delete`, `update`) **ne vérifient pas que cet `id` appartient au projet courant** de la route.

Exemple dans `brainstorming/+page.server.ts` :
```typescript
delete: async ({ request }) => {
    const data = await request.formData();
    await db.delete(ideas).where(eq(ideas.id, data.get('id') as string));
},
```

Un utilisateur peut passer n'importe quel UUID d'`idea` d'un autre projet et le supprimer. Même logique pour les `lines`, `scriptBlocks`, `cues`, `characters`, etc.

**Note** : Dans ce contexte mono-utilisateur local, le risque est limité. Mais si le projet évolue vers un contexte multi-utilisateurs, ce sera critique.

---

## 5. Requêtes N+1

### 5.1 `[projet]/ia/+server.ts` — `ch_tensions` (l. 359–364)

```typescript
const relLines = await Promise.all(rels.map(async (r) => {
    const [target] = await db.select({ name: characters.name })
        .from(characters).where(eq(characters.id, r.targetId));
    return `- ${target?.name ?? '?'} ...`;
}));
```

1 requête DB par relation. Devrait être une jointure sur `characterRelationships`.

---

### 5.2 `[projet]/ia/+server.ts` — `st_develop` (l. 296–302)

```typescript
const charNames = await Promise.all(
    charIds.map(async ({ characterId }) => {
        const [c] = await db.select({ name: characters.name })
            .from(characters).where(eq(characters.id, characterId));
        return c?.name;
    })
);
```

1 requête par personnage de scène.

---

### 5.3 `[projet]/ia/+server.ts` — `rd_continue/rd_coherent/rd_rhythm` (l. 397–401)

```typescript
for (const b of blocks) {
    if (b.characterId && !charMap.has(b.characterId)) {
        const [c] = await db.select({ name: characters.name })
            .from(characters).where(eq(characters.id, b.characterId));
        if (c) charMap.set(b.characterId, c.name);
    }
}
```

Requêtes séquentielles en boucle (pire cas que `Promise.all`). Devrait collecter tous les IDs uniques et faire `WHERE id IN (...)`.

---

## 6. Code mort

### 6.1 `.fiche-section--muted` — règle CSS sans usage

**Fichier** : `personnages/[personnage]/+page.svelte:427`
```css
.fiche-section--muted { opacity: 0.5; }
```
Cette classe n'est appliquée nulle part dans ce composant ni dans les templates.

---

### 6.2 `.ai-result-insert-btn` dans `app.css` (l. 278–284)

```css
.ai-result-insert-btn { ... }
```
La classe utilisée dans les composants est `.ai-item-note-btn` (brainstorming) et `.ai-result-blocks-insert` (redaction). `.ai-result-insert-btn` n'est référencée dans aucun template.

---

### 6.3 Variables `prevSceneData` et `nextSceneData` dans `redaction/+page.svelte` (l. 75–80)

```typescript
let prevSceneData = $derived(
    prevScene ? data.scenes.find((s) => s.id === prevScene!.id) ?? null : null
);
let nextSceneData = $derived(
    nextScene ? data.scenes.find((s) => s.id === nextScene!.id) ?? null : null
);
```

Ces dérivés résolvent les scènes par leur `id`, alors que `prevScene` et `nextScene` **sont déjà** des objets scène complets (issus de `orderedScenes` qui est dérivé de `data.scenes`). `prevSceneData === prevScene` dans tous les cas. Ces deux variables ne sont jamais utilisées dans le template.

---

### 6.4 `src/lib/index.ts` — fichier vide

```typescript
// place files you want to import through the `$lib` alias in this folder.
```
Commentaire auto-généré. Peut être supprimé ou utilisé comme point d'export.

---

### 6.5 `--font-lit` et `--font-ui` — variable CSS sans distinction sémantique

**Fichier** : `src/app.css:23-24`
```css
--font-ui: 'Inter', system-ui, sans-serif;
--font-lit: 'Inter', system-ui, sans-serif;
```
Les deux variables pointent vers la même valeur. `--font-lit` (police "littéraire") était probablement destinée à une police serif différente (Garamond, Georgia…) mais n'a jamais été différenciée. Elle est utilisée dans des dizaines d'endroits. Soit la différencier, soit l'unifier en une seule variable.

---

## 7. Qualité et conventions

### 7.1 Champ `aliases` — JSON non typé dans SQLite

**Fichier** : `src/lib/server/db/schema.ts:23`
```typescript
aliases: text('aliases'), // JSON array de strings
```

Le champ est commenté "JSON array de strings" mais manipulé partout comme une simple chaîne (le formulaire de la fiche personnage l'envoie comme `"séparés par des virgules"`). Il n'y a aucun helper de sérialisation/désérialisation. Le commentaire et la réalité du code sont contradictoires.

---

### 7.2 Types de statut sans enum TypeScript

Les valeurs de statut (`'En développement'`, `'Idée'`, `'Brouillon'`, `'LX'`, etc.) sont des chaînes littérales dans le schéma Drizzle mais **pas de type union TypeScript dédié**. Des typos (ex: `'à verifier'` vs `'à vérifier'`) passent silencieusement à la compilation.

Plusieurs constantes existent dans les composants (`STATUSES`, `LINE_STATUSES`, `SCENE_STATUSES`) mais ne sont pas partagées avec la couche serveur.

---

### 7.3 Promesse flottante dans `[projet]/ia/+server.ts:534`

```typescript
saveAiExchange(projectId, ACTION_SECTION[action], prompt, raw).catch(console.error);
```

La persistance est volontairement non-bloquante, ce qui est une décision valide. Cependant, si `saveAiExchange` lève une exception synchrone (avant le premier `await`), elle ne sera pas catchée. Avec la syntaxe `void saveAiExchange(...).catch(console.error)`, le `void` rend l'intention explicite et évite les avertissements ESLint.

---

### 7.4 `app.d.ts` — Namespace App entièrement commenté

```typescript
namespace App {
    // interface Error {}
    // interface Locals {}
    // interface PageData {}
    // interface PageState {}
}
```

SvelteKit permet d'étendre ces interfaces pour typer `event.locals`, les erreurs custom, etc. L'absence de typage de `App.Error` notamment signifie que les messages d'erreur ne sont pas typés.

---

## Récapitulatif par priorité

| Priorité | Problème | Fichier(s) |
|---|---|---|
| 🔴 **Bloquant** | Catch silencieux (règle projet) | `ai.ts:86`, `brainstorming/server:71` |
| 🔴 **Bloquant** | Bug CSS `statusSlug` + apostrophe | `vue-ensemble/+page.svelte:15` et 4 autres |
| 🟠 **Élevé** | IDOR : pas de vérification d'appartenance au projet | Toutes les actions `delete`/`update` |
| 🟠 **Élevé** | Duplication `callAi` × 6 | 6 composants |
| 🟠 **Élevé** | Duplication `AiResult` type × 6 | 6 composants |
| 🟠 **Élevé** | Duplication logique navigation scènes | `redaction`, `conducteur` |
| 🟡 **Moyen** | Requêtes N+1 dans `buildPrompt` | `ia/+server.ts:296,359,397` |
| 🟡 **Moyen** | Paramètre `id` non vérifié (`null` casté) | Toutes les actions server |
| 🟡 **Moyen** | `prevSceneData`/`nextSceneData` — variables mortes | `redaction/+page.svelte:75` |
| 🟡 **Moyen** | `--font-lit` == `--font-ui` — variable CSS sans sens | `app.css:23` |
| 🟢 **Bas** | `.fiche-section--muted` — CSS mort | `personnages/[personnage]/+page.svelte:427` |
| 🟢 **Bas** | `.ai-result-insert-btn` — CSS mort | `app.css:278` |
| 🟢 **Bas** | `aliases` — type incohérent avec l'usage | `schema.ts:23` |
| 🟢 **Bas** | `src/lib/index.ts` — fichier vide | `lib/index.ts` |
| 🟢 **Bas** | Statuts sans type union partagé | Schéma + composants |
