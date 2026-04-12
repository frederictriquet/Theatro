# Roadmap — Atelier Dramatique

Phases ordonnées selon les dépendances du schéma de données.
Format des statuts : `[ ]` TODO · `[~]` IN_PROGRESS · `[x]` DONE

---

## Phase 0 — Initialisation du projet

**Objectif :** projet exécutable avec base de données opérationnelle.

- [x] Créer le projet SvelteKit + TypeScript (`npm create svelte@latest`)
- [x] Configurer Drizzle ORM + `better-sqlite3`
- [x] Écrire le schéma complet (`src/lib/server/db/schema.ts`) — tables : `projects`, `ideas`, `idea_tags`, `lines`, `acts`, `scenes`, `scene_characters`, `characters`, `character_relationships`, `script_blocks`, `ai_history`, `preferences`
- [x] Générer et exécuter la migration initiale (`npm run db:migrate`)
- [x] Vérifier que `npm run dev` démarre sans erreur sur `localhost:5173`

---

## Phase 1 — Gestion multi-projets (Accueil)

**Objectif :** page d'accueil fonctionnelle, projets persistés en base.  
**Réf. spec :** Architecture générale — Gestion multi-projets

- [x] Page d'accueil `/` : liste des projets actifs
- [x] Créer un projet (titre + statut initial)
- [x] Renommer un projet (édition en ligne)
- [x] Dupliquer un projet
- [x] Archiver un projet (toggle actif/archivé)
- [x] Afficher les projets archivés (section repliable)
- [x] Indicateur visuel de statut (*En développement*, *En cours d'écriture*, *En révision*, *Terminée*)
- [x] Cliquer sur un projet → tableau de bord (`/[projet]/`)
- [x] Barre latérale avec les 6 sections + bouton retour accueil

---

## Phase 2 — Personnages

**Objectif :** fiches personnages disponibles avant d'en avoir besoin dans les autres sections.  
**Réf. spec :** Section 5 — Personnages

- [x] Liste des personnages d'un projet
- [x] Créer / supprimer un personnage
- [x] Fiche personnage : nom, pseudonymes, rôle, âge, description physique
- [x] Fiche personnage : psychologie, désir, besoin, arc narratif, notes libres
- [x] Relations entre personnages (`character_relationships`) : ajouter / supprimer un lien typé
- [x] Vue "Répliques associées" (lien automatique, implémenté en Phase 5)
- [x] Vue "Scènes où il apparaît" (lien automatique, implémenté en Phase 3)

---

## Phase 3 — Structure (Actes & Scènes)

**Objectif :** ossature dramatique navigable, référencée par Répliques et Rédaction.  
**Réf. spec :** Section 4 — Structure

- [x] Créer / supprimer un acte (titre, description, ton dominant)
- [x] Créer / supprimer une scène dans un acte (titre, lieu, temps, résumé, enjeu dramatique)
- [x] Assigner des personnages à une scène (table `scene_characters`)
- [x] Statut de scène (*Idée*, *Esquissée*, *Développée*, *Finalisée*)
- [x] Réorganisation actes et scènes par drag & drop
- [x] Vue condensée (liste) / vue détaillée (une scène à la fois)
- [x] Lien vers les répliques associées à une scène

---

## Phase 4 — Brainstorming

**Objectif :** espace de capture d'idées libre et filtrable.  
**Réf. spec :** Section 2 — Brainstorming

- [x] Créer une note (texte libre + tag optionnel)
- [x] Modifier / supprimer une note
- [x] Tags libres : création à la volée, liste des tags existants du projet
- [x] Filtrer les notes par tag
- [x] Réorganisation par drag & drop
- [x] Archiver une note (sans suppression)
- [x] Promouvoir une note vers la section Répliques

---

## Phase 5 — Répliques

**Objectif :** collecter des fragments de dialogue avant leur intégration dans le script.  
**Réf. spec :** Section 3 — Répliques

- [x] Créer une réplique (texte, personnage optionnel, scène optionnelle, contexte dramatique)
- [x] Modifier / supprimer une réplique
- [x] Statuts : *Brouillon*, *À intégrer*, *Intégrée*, *Abandonnée*
- [x] Filtrer par personnage / scène / statut
- [x] Vue "voix d'un personnage" : toutes ses répliques regroupées
- [x] Lien retour vers la fiche personnage et vers la scène

---

## Phase 6 — Vue d'ensemble

**Objectif :** tableau de bord synthétique d'un projet, agrège les données des autres sections.  
**Réf. spec :** Section 1 — Vue d'ensemble

- [x] Titre de la pièce éditable en ligne
- [x] Synopsis (zone de texte libre)
- [x] Statut du projet (menu déroulant)
- [x] Notes générales (champ libre)
- [x] Dernières idées ajoutées (3–5 dernières entrées Brainstorming/Répliques avec date et section)
- [x] Aperçu des personnages (nom + rôle + lien vers fiche)
- [x] Progression de la structure (actes/scènes créés vs décrits, indicateur visuel)

---

## Phase 7 — Rédaction

**Objectif :** éditeur de script théâtral complet avec contexte en panneau latéral.  
**Réf. spec :** Section 6 — Rédaction

### Éditeur de script
- [x] Afficher les `script_blocks` d'une scène (lignes + didascalies)
- [x] Ajouter un bloc "réplique" (personnage en majuscules + texte)
- [x] Ajouter un bloc "didascalie" (visuellement différencié — italique, couleur atténuée)
- [x] Modifier / supprimer un bloc
- [x] Réorganisation des blocs par drag & drop
- [x] Navigation entre scènes (flèches / liste déroulante)
- [x] Indicateur de scène en cours (acte, numéro, titre)

### Panneau informations (4 onglets)
- [x] Onglet Personnages : fiches synthétiques des personnages de la scène
- [x] Onglet Répliques : fragments assignés à la scène + glisser-déposer vers l'éditeur → statut *Intégrée* (`source_line_id` dans `script_blocks`)
- [x] Onglet Structure : enjeu de la scène, résumé scène précédente/suivante, ton de l'acte
- [x] Onglet Brainstorming : idées liées à la scène (lecture seule)

### Layout
- [x] Split view : deux panneaux séparés par un diviseur déplaçable
- [x] Mode focus : agrandir un panneau en plein écran temporairement
- [x] Mémorisation de la disposition (table `preferences`)

---

## Phase 8 — Intégration IA

**Objectif :** couche IA optionnelle, sans impact sur le flux de travail principal.  
**Réf. spec :** Intégration IA — Principes généraux + Formats de réponse

### Infrastructure
- [x] Détecter la CLI Claude au démarrage (`claude --version`) → état global `aiAvailable`
- [x] Helper serveur `callClaude(prompt, maxTokens)` via `child_process.spawn`
- [x] Parser de réponse : `text` (prose), `list` (JSON array), `script_blocks` (JSON array typé)
- [x] Fallback silencieux si JSON invalide → traitement comme `text`
- [x] Persistance des échanges dans `ai_history` (section, prompt, réponse)
- [x] Compteur d'appels IA par session (table `preferences`)
- [x] Désactivation globale depuis les paramètres (clé `ai_disabled` dans preferences)
- [x] Boutons IA désactivés gracieusement si `aiAvailable = false` (message au survol)

### IA par section
- [x] **Vue d'ensemble** — "Analyser la pièce" (`text`), "Zones floues" (`text`)
- [x] **Brainstorming** — "Développe cette idée" (`text`), "Connexions" (`text`), "Génère des idées" (`list`), "Regroupe" (`text`)
- [x] **Répliques** — "Propose une suite" (`list`), "Réécris" (`list`), "Cohérence personnage" (`text`), "Imagine le contexte" (`text`)
- [x] **Structure** — "Équilibre dramatique" (`text`), "Que manque-t-il" (`text`), "Découpage alternatif" (`list`), "Développe la scène" (`text`)
- [x] **Personnages** — "Approfondis" (`text`), "Contradiction" (`text`), "Arc scène par scène" (`text`), "Tensions relationnelles" (`text`)
- [x] **Rédaction** — "Continue ce dialogue" (`script_blocks`), "Réécris réplique" (`list`), "Didascalie" (`list`), "Cohérence" (`text`), "Rythme" (`text`)

---

## Phase 9 — Finitions

**Objectif :** design, polish UX, robustesse.

### Design
- [x] Thème dark/semi-sombre, palette restreinte
- [x] Typographie expressive (polices non génériques)
- [x] Différenciation visuelle des éléments IA (icône dédiée ✦, zone séparée `.ai-panel`)

### UX
- [x] Debounce sur la sauvegarde automatique (éviter une requête par keystroke)
- [x] Liens croisés cliquables et bidirectionnels (personnages ↔ répliques ↔ scènes)
- [x] Mode plein écran sur toutes les sections (bouton dans la barre latérale) + mode focus par panneau en Rédaction
- [x] Indicateur discret si IA indisponible (point coloré dans la barre latérale)
- [x] Réactivation automatique des boutons IA dès retour de disponibilité (polling 30s via `invalidate('app:ai')`)

---

---

## Phase 10 — Comédiens & Distribution

**Objectif :** gérer la troupe de comédiens indépendamment des pièces, et la distribution au sein de chaque pièce.

### Schéma

- [x] Ajouter la table `comedians` : `id`, `name`, `age_range`, `physique`, `preferred_roles`, `training`, `notes`, `created_at`
- [x] Ajouter la table `distributions` : `id`, `comedian_id` → `comedians`, `project_id` → `projects`, `character_id` → `characters` (nullable), `status` (`confirmé` | `envisagé`), `notes`, `created_at`
- [x] Générer et exécuter la migration

### Section globale — Comédiens (`/comediens`)

- [x] Lien "Comédiens" sur la page d'accueil (`/`), à côté de la liste des pièces
- [x] Liste de tous les comédiens (nom + aperçu rôles + nombre de pièces)
- [x] Créer / supprimer un comédien
- [x] Fiche comédien (`/comediens/[comedien]`) : nom, tranche d'âge, physique, rôles de prédilection, formation/expérience, notes libres
- [x] Fiche comédien : section "Pièces et rôles" — tableau projet → personnage → statut (`confirmé` / `envisagé`), calculé depuis `distributions`

### Section par pièce — Distribution (`/[projet]/distribution`)

- [x] Ajouter "Distribution" comme 7e section dans la barre latérale du projet
- [x] Vue *par comédien* : comédien → rôle(s) assignés dans la pièce + statut + notes
- [x] Vue *par rôle* : personnage → comédien(s) assignés + statut
- [x] Ajouter une entrée de distribution (choisir comédien + personnage optionnel + statut)
- [x] Modifier le statut d'une entrée (`confirmé` ↔ `envisagé`)
- [x] Supprimer une entrée de distribution
- [x] Un comédien peut avoir plusieurs rôles dans la même pièce
- [x] Plusieurs comédiens peuvent être envisagés sur le même rôle (doublures, remplacement)

### Informations croisées

- [x] Fiche personnage (`/[projet]/personnages/[personnage]`) : section "Distribution" → liste des comédiens avec statut
- [x] Fiche comédien : section "Pièces et rôles" (cf. ci-dessus)

---

---

## Phase 11 — Conducteur

**Objectif :** vue régisseur combinant le texte du script et les cues techniques, par scène.

### Schéma

- [x] Ajouter la table `cues` : `id`, `project_id` → `projects`, `scene_id` → `scenes`, `script_block_id` → `script_blocks` (ancre go), `type` (texte libre, typiquement `LX` ou `SQ`), `number` (texte libre, ex. `L1`), `description`, `notes`, `has_standby` (booléen — flag d'affichage, pas une seconde position), `status` (`à vérifier` | `prêt`), `position` (ordre si plusieurs cues sur le même bloc)
- [x] Générer et exécuter la migration

### Page `/[projet]/conducteur`

- [x] Ajouter "Conducteur" comme 8e section dans la barre latérale du projet
- [x] Navigation par scène : même sélecteur (flèches + liste déroulante) que la Rédaction
- [x] Afficher les blocs du script dans l'ordre (répliques et didascalies, visuellement différenciés)
- [x] Afficher les cues attachés à chaque bloc (type + numéro + description)
- [x] Si `has_standby = true` : afficher les deux marqueurs au niveau du même bloc (`[STBY LX 5]` `[GO LX 5]`)
- [x] Badge de statut sur chaque cue (`à vérifier` / `prêt`)
- [x] Ajouter un cue : bouton `+` à côté de chaque bloc → formulaire inline (type, numéro, description, notes, stand-by on/off)
- [x] Modifier un cue en inline (description, notes, stand-by, statut)
- [x] Supprimer un cue
- [x] Bascule de layout : **colonne latérale** (script ~60% à gauche, cues alignés à droite) ↔ **intercalé** (cues insérés entre les blocs)
- [x] Mémorisation du layout choisi (table `preferences`)

---

## Hors scope (v1)

- Export du script (PDF, FDX, texte brut) — décision explicite : non implémenté en v1
- Recherche globale dans le projet
- Collaboration multi-utilisateurs
- Synchronisation cloud
