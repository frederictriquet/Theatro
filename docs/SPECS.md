# Atelier Dramatique — Spécification de l'application

## Vue d'ensemble du projet

Une application web locale dédiée à l'écriture de pièces de théâtre, combinant prise de notes structurée, organisation narrative et assistance par intelligence artificielle optionnelle. L'application est autonome, indépendante de tout service tiers pour fonctionner, et tourne sur la machine de l'utilisateur.

---

## Stack technique

### Framework et langage

- **SvelteKit** — framework full-stack qui gère à la fois le frontend (interface) et le backend (API routes), dans un seul projet cohérent
- **TypeScript** — utilisé partout, frontend et backend, pour la robustesse et la maintenabilité du code
- **Node.js** — environnement d'exécution côté serveur (requis pour SvelteKit en mode SSR/local)

### Base de données

- **SQLite** — base de données embarquée, stockée dans un fichier `.db` local sur le disque de l'utilisateur
- Accès via **Drizzle ORM** (ou `better-sqlite3` directement) pour des requêtes typées en TypeScript
- Le fichier de base de données est portable : il peut être copié, sauvegardé, versionné avec Git

### Structure du projet

```
atelier-dramatique/
├── src/
│   ├── lib/
│   │   ├── db/             # Schéma SQLite, migrations, helpers
│   │   ├── components/     # Composants Svelte réutilisables
│   │   └── types/          # Types TypeScript partagés
│   ├── routes/
│   │   ├── +page.svelte    # Page d'accueil (liste des projets)
│   │   ├── [projet]/       # Routes par projet
│   │   │   ├── vue-ensemble/
│   │   │   ├── brainstorming/
│   │   │   ├── repliques/
│   │   │   ├── structure/
│   │   │   ├── personnages/
│   │   │   └── redaction/
│   │   └── api/
│   │       └── ia/         # Routes API pour les appels IA (côté serveur)
├── static/
├── drizzle/                # Migrations de base de données
├── database.db             # Fichier SQLite (créé au premier lancement)
├── .env                    # Variables d'environnement (clé API Anthropic)
├── svelte.config.js
├── vite.config.ts
└── package.json
```

### Lancement de l'application

```bash
# Installation des dépendances (une seule fois)
npm install

# Initialisation de la base de données (une seule fois)
npm run db:migrate

# Lancement en mode développement
npm run dev

# L'application est accessible sur http://localhost:5173
```

### Prérequis IA (optionnel)

L'assistance IA repose sur la **CLI Claude** (`claude`), qui doit être installée et authentifiée sur la machine de l'utilisateur. Aucune clé API n'est nécessaire — l'authentification est gérée par l'abonnement Claude existant.

```bash
# Vérifier que la CLI est disponible et authentifiée
claude --version
```

Si la CLI est absente ou non authentifiée, l'application fonctionne intégralement en mode dégradé (toutes les fonctionnalités hors IA restent actives).

---

## Architecture générale

### Gestion multi-projets

- L'écran d'accueil est une **liste de projets** (pièces en cours ou archivées)
- Chaque projet peut être **créé**, **renommé**, **dupliqué** ou **archivé**
- Un indicateur visuel de statut est associé à chaque projet : *En développement*, *En cours d'écriture*, *En révision*, *Terminée*
- On entre dans un projet en cliquant dessus, ce qui ouvre le **tableau de bord de la pièce**

### Navigation interne à chaque pièce

La navigation se fait via une **barre latérale** avec accès aux 6 sections :

1. Vue d'ensemble
2. Brainstorming
3. Répliques
4. Structure
5. Personnages
6. Rédaction

Un bouton de retour permet de revenir à la liste de projets à tout moment.

---

## Schéma de base de données

```sql
-- Projets
projects (id, title, synopsis, status, notes, created_at, updated_at, archived)

-- Brainstorming
ideas (id, project_id, content, tags, archived, created_at, updated_at)

-- Répliques isolées
lines (id, project_id, character_id?, scene_id?, content, context, status, created_at)

-- Structure
acts (id, project_id, number, title, description, tone, order)
scenes (id, act_id, project_id, number, title, location, time, summary, dramatic_stakes, status, order)
scene_characters (scene_id, character_id)

-- Personnages
characters (id, project_id, name, aliases, role, age, physical_description, psychology,
            desire, need, arc, notes, created_at, updated_at)
character_relationships (id, character_id, target_character_id, relationship_type, description)

-- Script (Rédaction)
script_blocks (id, scene_id, project_id, type, character_id?, content, order, created_at)
-- type : 'line' | 'stage_direction'

-- Échanges IA
ai_history (id, project_id, section, prompt, response, created_at)

-- Préférences utilisateur
preferences (key, value)
```

---

## Section 1 — Vue d'ensemble

### Objectif

Offrir un aperçu synthétique et rapide de l'état de la pièce à un instant donné.

### Contenu affiché

- **Titre de la pièce** (éditable en ligne)
- **Synopsis court** (zone de texte libre, quelques lignes)
- **Statut du projet** (menu déroulant)
- **Dernières idées ajoutées** : liste des 3 à 5 dernières entrées dans Brainstorming ou Répliques, avec date et section d'origine
- **Aperçu des personnages** : liste des noms + rôles, avec lien vers leur fiche
- **Progression de la structure** : représentation visuelle du découpage (actes et scènes créés), avec indicateur d'avancement (ex : 3 scènes décrites sur 7 créées)
- **Notes générales** : champ libre pour des remarques globales sur la pièce (intentions d'auteur, contraintes de mise en scène, etc.)

### Interactions IA

- **"Analyser la pièce"** : l'IA génère un résumé de l'état actuel du projet à partir de toutes les informations disponibles (synopsis, personnages, structure, idées)
- **"Quelles sont les zones encore floues ?"** : l'IA identifie les sections incomplètes ou les incohérences potentielles

---

## Section 2 — Brainstorming

### Objectif

Un espace de pensée libre, sans contrainte de forme, pour capturer toutes les idées au vol.

### Contenu et fonctionnement

- Les idées sont saisies sous forme de **notes individuelles** (cartes)
- Chaque note contient : un **texte libre** (court ou long), une **date de création**, et un **tag optionnel** (ex : *ambiance*, *thème*, *contrainte*, *coup de théâtre*, *dialogue*, *mise en scène*, etc.)
- Les tags sont libres (l'utilisateur les crée) avec possibilité de filtrer par tag
- Les notes peuvent être **réorganisées** (drag & drop ou ordre manuel)
- Une note peut être **promue** vers une autre section (ex : transformer une idée de réplique en entrée dans la section Répliques)
- Possibilité d'**archiver** une note sans la supprimer

### Interactions IA

- **"Développe cette idée"** : l'IA propose des pistes à partir d'une note sélectionnée
- **"Quelles connexions avec ma pièce ?"** : l'IA met en relation une idée avec les personnages, la structure et le thème global
- **"Génère de nouvelles idées"** : l'IA propose 5 idées en rapport avec le thème ou l'ambiance de la pièce
- **"Regroupe et synthétise"** : l'IA identifie des thèmes communs parmi les notes existantes

---

## Section 3 — Répliques

### Objectif

Collecter des fragments de dialogue, des formules, des tirades ou de simples amorces de phrases, sans les ancrer forcément dans une scène précise.

### Contenu et fonctionnement

- Chaque entrée contient :
  - Le **texte de la réplique** (une ligne ou un bloc de dialogue)
  - Le **personnage** associé (optionnel, sélectionnable depuis la liste des personnages créés)
  - La **scène ou l'acte** de destination (optionnel, sélectionnable depuis la structure)
  - Un **contexte dramatique** (note libre : dans quelle situation cette réplique est-elle dite ?)
  - Un **statut** : *Brouillon*, *À intégrer*, *Intégrée*, *Abandonnée*
- Les répliques peuvent être **filtrées** par personnage, par scène, ou par statut
- Possibilité d'afficher les répliques d'un seul personnage pour avoir une vue de sa "voix"

### Interactions IA

- **"Propose une suite"** : l'IA génère une ou plusieurs répliques qui pourraient suivre celle sélectionnée
- **"Réécris dans un autre registre"** : l'IA propose des variantes (plus lyrique, plus abrupt, plus ironique, etc.)
- **"Est-ce cohérent avec ce personnage ?"** : l'IA compare la réplique avec la fiche du personnage et commente
- **"Imagine le contexte"** : à partir d'une réplique isolée, l'IA suggère la situation dramatique qui pourrait l'entourer

---

## Section 4 — Structure

### Objectif

Modéliser l'architecture dramatique de la pièce, du plus global au plus précis.

### Hiérarchie

```
Pièce
└── Acte 1
    ├── Scène 1
    ├── Scène 2
    └── Scène 3
└── Acte 2
    ├── Scène 1
    └── ...
```

### Contenu de chaque nœud

**Pour un Acte :**
- Titre ou numéro
- Description globale (enjeu dramatique de l'acte, évolution des personnages)
- Ton dominant (ex : *tendu*, *comique*, *mélancolique*)

**Pour une Scène :**
- Titre ou numéro
- Lieu et temps (décor, moment de la journée ou de l'histoire)
- Personnages présents (sélectionnables depuis la liste)
- Résumé de l'action
- Enjeu dramatique (ce qui se joue dans cette scène)
- Statut : *Idée*, *Esquissée*, *Développée*, *Finalisée*
- Lien vers les répliques associées à cette scène

### Fonctionnement

- Ajout d'actes et de scènes par boutons dédiés
- Réorganisation par drag & drop
- Vue condensée (liste) ou vue détaillée (une scène développée à la fois)

### Interactions IA

- **"Analyse l'équilibre dramatique"** : l'IA commente la répartition des tensions, le rythme, les ruptures
- **"Que manque-t-il ?"** : l'IA identifie des étapes narratives potentiellement absentes (exposition, nœud, dénouement, etc.)
- **"Propose un découpage alternatif"** : à partir du synopsis, l'IA suggère une autre architecture possible
- **"Développe cette scène"** : l'IA propose un résumé détaillé ou des idées d'action pour une scène peu remplie

---

## Section 5 — Personnages

### Objectif

Maintenir des fiches de référence pour chaque personnage, accessibles depuis toutes les autres sections.

### Contenu de chaque fiche

- **Nom** (et éventuels pseudonymes ou surnoms)
- **Rôle dans la pièce** (protagoniste, antagoniste, personnage secondaire, etc.)
- **Âge / époque** (si pertinent)
- **Description physique** (champ libre)
- **Psychologie** : traits de caractère, motivations profondes, contradictions internes
- **Désir** : ce que le personnage veut (objectif conscient)
- **Besoin** : ce dont il a réellement besoin (enjeu inconscient ou thématique)
- **Arc narratif** : comment il évolue du début à la fin
- **Relations avec les autres personnages** : tableau ou liste des liens (ex : *ennemi de*, *amoureux de*, *dépendant de*, etc.)
- **Notes libres** : tout ce qui ne rentre pas dans les cases
- **Répliques associées** : lien automatique vers les répliques attribuées à ce personnage
- **Scènes où il apparaît** : lien automatique depuis la structure

### Interactions IA

- **"Approfondis la psychologie"** : l'IA propose des pistes d'intériorité à partir des éléments existants
- **"Quelle est sa contradiction principale ?"** : l'IA analyse le conflit interne du personnage
- **"Comment évolue-t-il scène par scène ?"** : l'IA trace un arc narratif possible
- **"Quelles tensions avec les autres personnages ?"** : l'IA analyse les dynamiques relationnelles à partir des fiches existantes

---

## Section 6 — Rédaction

### Objectif

Un espace dédié à l'écriture continue du script théâtral, scène par scène, au format dramatique réel (personnage + réplique + didascalies), avec accès simultané à toutes les informations de la pièce.

### Disposition de l'écran

- L'écran est divisé en **deux panneaux redimensionnables**, séparés par un **diviseur déplaçable** à la souris
- La disposition est **flexible et mémorisée** : l'utilisateur choisit si l'éditeur est à gauche, à droite, en haut ou en bas
- Chaque panneau peut être **agrandi temporairement** en plein écran (mode focus), puis réduit pour retrouver la vue divisée

### Panneau Éditeur de script

- Affiche et permet de rédiger le script de la **scène en cours**
- Format théâtral :
  - **Nom du personnage** (en majuscules, sélectionnable depuis la liste des personnages de la pièce)
  - **Réplique** (texte libre)
  - **Didascalie** (indication scénique, visuellement différenciée — italique, couleur atténuée)
- Ajout d'un bloc (réplique ou didascalie) par raccourci clavier ou bouton
- Réorganisation des blocs par drag & drop
- **Navigation entre scènes** : flèches ou liste déroulante pour passer d'une scène à l'autre sans quitter l'éditeur
- Indicateur de la scène en cours (acte, numéro, titre)
- **Import depuis Répliques** : les fragments de la section Répliques assignés à cette scène apparaissent comme disponibles et peuvent être glissés directement dans l'éditeur

### Panneau Informations — 4 onglets

#### Onglet Personnages
- Fiches synthétiques des personnages **présents dans la scène en cours**
- Informations visibles : nom, rôle, psychologie résumée, désir, besoin, arc narratif
- Lien vers la fiche complète dans la section Personnages

#### Onglet Répliques
- Liste des fragments de la section Répliques **associés à cette scène** ou non encore assignés
- Statut visible (Brouillon, À intégrer, etc.)
- Possibilité de **glisser une réplique** directement dans l'éditeur pour l'intégrer au script
- Une fois intégrée, son statut passe automatiquement à *Intégrée*

#### Onglet Structure
- Rappel de l'**enjeu dramatique** de la scène en cours
- Résumé de la **scène précédente** et de la **scène suivante** pour maintenir la continuité
- Ton dominant de l'acte
- Personnages attendus dans la scène

#### Onglet Brainstorming
- Affichage des idées de la section Brainstorming **taguées comme liées à cette scène ou à la pièce en général**
- Lecture seule, pour s'en inspirer sans quitter l'éditeur

### Interactions IA

- **"Continue ce dialogue"** : l'IA propose la prochaine réplique ou échange à partir du contexte du script en cours
- **"Réécris cette réplique"** : propose des variantes stylistiques pour une réplique sélectionnée
- **"Ajoute une didascalie"** : l'IA suggère une indication scénique pertinente à l'endroit du curseur
- **"Est-ce cohérent ?"** : l'IA vérifie la cohérence du dialogue avec les fiches personnages et l'enjeu de la scène
- **"Quel est le rythme de cette scène ?"** : l'IA analyse la longueur des répliques, les silences, le tempo dramatique

---

## Persistance des données

- Toutes les données sont stockées dans un **fichier SQLite local** (`database.db`) sur le disque de l'utilisateur
- La sauvegarde est **automatique et immédiate** à chaque modification, via les API routes SvelteKit
- Le fichier `.db` est **portable** : il peut être copié, sauvegardé sur un disque externe, ou versionné avec Git
- Aucune donnée ne transite vers un serveur distant (sauf les appels IA via la CLI Claude, qui passe par les serveurs Anthropic)

---

## Intégration IA — Principes généraux

- L'IA a accès en **contexte complet** à toutes les informations de la pièce en cours (synopsis, personnages, structure, idées, répliques)
- Les appels IA sont effectués **côté serveur** (API routes SvelteKit) via la **CLI Claude** (`claude --print`) invoquée en sous-processus Node.js — aucune clé API, aucun secret ne transite dans le navigateur
- Les réponses de l'IA s'affichent dans un **panneau latéral ou modal**, sans remplacer le contenu existant
- L'utilisateur peut **copier**, **intégrer directement** dans la section concernée, ou **ignorer** la réponse
- Un **historique des échanges IA** est conservé en base de données, par section et par projet
- Le modèle utilisé est `claude-sonnet-4-6` (passé via `--model claude-sonnet-4-6`)
- L'authentification est portée par l'installation locale de la CLI Claude (abonnement utilisateur)

### Formats de réponse

Chaque interaction IA a un format de réponse attendu, qui détermine comment le résultat est affiché et intégrable :

| Format | Description | Utilisation |
|---|---|---|
| `text` | Prose libre | Lu par l'utilisateur, copie manuelle |
| `list` | Tableau JSON `[{"content": "..."}]` | Items affichés séparément, chacun intégrable individuellement |
| `script_blocks` | Tableau JSON `[{"type": "line"\|"stage_direction", "character"?: "...", "content": "..."}]` | Insertion directe dans l'éditeur de script |

**Tableau des interactions par format :**

| Interaction | Section | Format |
|---|---|---|
| Analyser la pièce | Vue d'ensemble | `text` |
| Quelles zones floues ? | Vue d'ensemble | `text` |
| Développe cette idée | Brainstorming | `text` |
| Quelles connexions ? | Brainstorming | `text` |
| Génère de nouvelles idées | Brainstorming | `list` |
| Regroupe et synthétise | Brainstorming | `text` |
| Propose une suite | Répliques | `list` |
| Réécris dans un autre registre | Répliques | `list` |
| Est-ce cohérent avec ce personnage ? | Répliques | `text` |
| Imagine le contexte | Répliques | `text` |
| Analyse l'équilibre dramatique | Structure | `text` |
| Que manque-t-il ? | Structure | `text` |
| Propose un découpage alternatif | Structure | `list` |
| Développe cette scène | Structure | `text` |
| Approfondis la psychologie | Personnages | `text` |
| Quelle est sa contradiction principale ? | Personnages | `text` |
| Comment évolue-t-il scène par scène ? | Personnages | `text` |
| Quelles tensions avec les autres ? | Personnages | `text` |
| Continue ce dialogue | Rédaction | `script_blocks` |
| Réécris cette réplique | Rédaction | `list` |
| Ajoute une didascalie | Rédaction | `list` |
| Est-ce cohérent ? | Rédaction | `text` |
| Quel est le rythme de cette scène ? | Rédaction | `text` |

Le prompt système de chaque route API inclut les instructions de format. En cas d'échec de parsing JSON, la réponse est traitée comme `text` (fallback silencieux, jamais d'erreur bloquante).

### Maîtrise des coûts

- Le contexte envoyé à l'IA est **limité au strict nécessaire** pour chaque type de requête (pas d'envoi systématique de toute la pièce)
- Le paramètre `--max-tokens` est **plafonné** selon le type de réponse attendue (suggestion courte vs analyse longue), passé directement à la CLI
- La CLI ne retourne pas de métadonnées de tokens — le compteur n'est pas disponible dans cette configuration ; un simple **compteur d'appels IA** (nombre de requêtes par session) est affiché à la place
- L'IA peut être **désactivée globalement** depuis les paramètres, sans affecter aucune autre fonctionnalité

### Mode dégradé — fonctionnement sans IA

L'application est conçue pour fonctionner **intégralement sans recours à l'IA**. L'IA est un enrichissement optionnel, jamais un prérequis.

**Principe de séparation stricte :**
- Toutes les fonctionnalités de saisie, d'organisation, de navigation et de consultation sont **indépendantes de l'IA**
- Aucun flux de travail essentiel ne passe par un appel IA
- Les zones et boutons IA sont **visuellement distincts** du reste de l'interface (icône dédiée, zone séparée) pour que leur absence soit immédiatement lisible

**Gestion de l'indisponibilité :**
- Si la CLI Claude est absente ou non authentifiée, l'IA est automatiquement désactivée au démarrage (détecté par `claude --version`)
- Si l'IA est indisponible (erreur réseau, quota dépassé), un indicateur discret le signale dans l'interface
- Les boutons IA sont **désactivés gracieusement** — ils restent visibles mais inactifs, avec un message explicatif au survol
- Aucun message d'erreur bloquant, aucune interruption du flux de travail
- Dès que l'IA redevient disponible, les boutons se réactivent automatiquement

---

## Design et expérience utilisateur

### Identité visuelle

- Ambiance **sobre et littéraire**, en cohérence avec le monde du théâtre
- Typographie expressive et lisible (polices distinctives, pas de fontes génériques)
- Palette de couleurs restreinte et intentionnelle
- Interface **dark ou semi-sombre** pour favoriser la concentration lors de longues sessions d'écriture

### Principes d'UX

- Navigation rapide entre sections sans perte de contexte
- Possibilité de **travailler en plein écran** sur n'importe quelle section
- Pas de friction inutile : les champs sont éditables en ligne, sans formulaires complexes
- Les liens entre sections (personnages ↔ répliques ↔ scènes) sont **cliquables et bidirectionnels**

---

## Résumé des fonctionnalités

| Fonctionnalité | Section |
|---|---|
| Gestion multi-projets | Accueil |
| Vue synthétique de la pièce | Vue d'ensemble |
| Notes libres avec tags | Brainstorming |
| Fragments de dialogue avec statut | Répliques |
| Découpage hiérarchique actes/scènes | Structure |
| Fiches personnages complètes | Personnages |
| Éditeur de script au format théâtral | Rédaction |
| Écran divisé ajustable (éditeur + infos) | Rédaction |
| Onglets contextuels pendant la rédaction | Rédaction |
| Import de répliques isolées dans le script | Rédaction |
| Assistance IA contextuelle (optionnelle) | Toutes les sections |
| Appels IA via CLI Claude (pas de clé API) | Global |
| Maîtrise des coûts IA (contexte limité, compteur d'appels) | Global |
| Mode dégradé sans IA | Global |
| Persistance SQLite locale | Global |
| Liens croisés entre sections | Global |