# Magic Deck Builder

Site pour visualiser un deck Magic: The Gathering dans la langue de son choix, à partir de l'API [Scryfall](https://scryfall.com/docs/api).

## Prérequis

- [Node.js](https://nodejs.org/) 20.19 ou plus récent (ou 22.12+)
- npm (installé avec Node)

## Lancer le projet

```bash
npm install     # une seule fois, installe les dépendances
npm run dev     # démarre le serveur de développement
```

Ouvrir ensuite l'adresse affichée dans le terminal (par défaut http://localhost:5173).

## Autres commandes

| Commande          | Rôle                                                     |
| ----------------- | -------------------------------------------------------- |
| `npm run build`   | Génère la version de production dans le dossier `dist/`  |
| `npm run preview` | Sert localement le contenu de `dist/` pour le vérifier   |

## Utilisation

1. **Ajouter une carte** : saisir son nom **en anglais** (des suggestions s'affichent) et une quantité.
2. **Importer une liste** : coller une carte par ligne dans la zone « Importer une liste » :

   ```
   4 Lightning Bolt
   2x Counterspell
   1 Fire // Ice
   Island

   Sideboard
   2 Pyroblast
   ```

   Les codes d'édition (`(M10) 123`) et marqueurs foil (`*F*`) sont ignorés. Une ligne `Sideboard` ou le préfixe `SB:` place les cartes en réserve.
3. **Choisir la langue** dans le menu en haut à droite. Si une carte n'existe pas dans cette langue, elle s'affiche en anglais avec un badge « EN ».
4. **Cliquer sur une carte** pour l'afficher en grand avec son texte.
5. **Rechercher** une carte du deck par son nom anglais ou traduit.
6. **Marqueurs** : créer des marqueurs de couleur (panneau « Marqueurs »), puis poser une ou plusieurs pastilles sur une carte avec le bouton ● sous la carte (ou depuis la vue agrandie). Les filtres au-dessus du deck affichent les cartes d'un marqueur, ou celles sans marqueur — pratique pour préparer plusieurs versions du deck et voir quelles cartes remplacer.
7. **Derniers ajouts** : dans le menu de tri, « Derniers ajouts » affiche les cartes de la plus récente à la plus ancienne, groupées par jour (la date d'ajout s'affiche au survol d'une carte). Combiné au filtre « Sans marqueur », c'est pratique pour retrouver une carte ajoutée sans lui avoir mis de marqueur.
8. **Comparer avec une liste** : coller une liste de référence (par exemple votre deck réel) dans le panneau « Comparer avec une liste ». Le site affiche les cartes en plus dans le deck du site, celles qui y manquent, et permet de poser un marqueur sur toutes les cartes en plus d'un seul clic. Seul le deck principal est comparé : la réserve est ignorée, dans le site comme dans la liste collée.

9. **Plusieurs decks** : le menu « Deck » en haut de la page permet de passer d'un deck à l'autre, d'en créer (+), de renommer (✎), de dupliquer (⧉) ou de supprimer (🗑) le deck actif. Chaque deck a ses propres cartes, réserve, marqueurs et alternatives.
10. **Alternatives** : dans la vue agrandie d'une carte (clic sur la carte), l'onglet « Alternatives » liste les alternatives ; le bouton « + » permet d'en lier une nouvelle en filtrant les cartes du deck et de la réserve par leur nom (anglais ou traduit), avec une description optionnelle expliquant pourquoi c'est une alternative. Une carte peut avoir plusieurs alternatives. La liaison est à sens unique : la carte alternative affiche, dans la section « Alternative de », les cartes qu'elle peut remplacer. Un clic sur une miniature ouvre la carte liée. Un badge ⇄ sur la carte indique son nombre d'alternatives.

11. **Description** : l'onglet « Description » de la vue agrandie permet d'écrire un texte libre pour la carte (bouton « Ajouter » / « Modifier »). Une ✕ rouge dans le nom de l'onglet signale qu'il n'y en a pas encore.

12. **Export / import complets** : « Exporter le deck » (ou « Exporter la sélection » si un filtre est actif) avec l'option « Marqueurs, alternatives et descriptions » produit une liste réimportable via « Importer une liste » :

    ```
    4 Lightning Bolt [Optionnel] [Non Possédé]
    2 Counterspell

    Sideboard
    2 Pyroblast [Optionnel]

    Marqueurs
    Optionnel #e5484d
    Non Possédé #3e8ed0

    Alternatives
    Lightning Bolt => Counterspell : description

    Descriptions
    Lightning Bolt : Ligne 1
Ligne 2
    ```

    À l'import, les marqueurs sont retrouvés par leur nom (ou créés avec leur couleur) et les alternatives sont recréées si les deux cartes sont dans le deck. Dans les descriptions, `
` représente un retour à la ligne. Sans l'option, la liste reste simple et compatible Arena / Moxfield.

Les decks (cartes, réserve, marqueurs, alternatives, descriptions), la langue et le tri sont sauvegardés dans le navigateur (`localStorage`). Une sauvegarde d'une version précédente (un seul deck) est reprise automatiquement sous le nom « Mon deck ».

## Déploiement sur Render (site statique)

Le fichier `render.yaml` décrit le déploiement : Render → **New → Blueprint** → choisir ce dépôt.

Ou en manuel (Render → **New → Static Site**) :

| Champ               | Valeur                         |
| ------------------- | ------------------------------ |
| Branch              | `master`                       |
| Root Directory      | *(vide)*                       |
| Build Command       | `npm ci && npm run build`      |
| Publish Directory   | `dist`                         |
| Variables d'env.    | *(aucune)*                     |

La version de Node est fixée par le fichier `.node-version` (Vite 8 demande Node 20.19+ ou 22.12+).
Aucune variable d'environnement ni clé d'API n'est nécessaire : Scryfall est appelé directement depuis le navigateur.

## Structure

```
src/
  App.jsx               page principale
  hooks/useDeck.js      état du deck, import, traductions, sauvegarde
  components/           ImportPanel, DeckView, CardTile, CardViewer
  lib/scryfall.js       appels à l'API Scryfall (limités à ~10 requêtes/s)
  lib/parseList.js      lecture d'une liste de cartes
  lib/cards.js          utilitaires (noms traduits, images, groupes)
```
