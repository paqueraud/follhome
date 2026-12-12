# FollHome

Application web installable (PWA) pour suivre, surtout sur smartphone, un projet immobilier familial : achat d'une maison, vente de la maison actuelle avec un prêt relais, démarches, échéances, finances et travaux.

Les données vivent dans deux classeurs Google Sheets, qui restent la seule source de vérité. L'application les lit et y écrit quelques champs par l'intermédiaire d'un script Google Apps Script protégé par un jeton.

> **Confidentialité.** Ce dépôt est public. Il ne contient aucune donnée réelle : ni identifiant de classeur, ni adresse de script, ni jeton, ni courriel, ni montant. Les jeux d'essai de `fixtures/` sont inventés. Un garde-fou (`npm run verifier`) bloque tout commit qui contiendrait un tel élément.

## Démarrage

Prérequis : Node.js 24 et Git.

```bash
npm install        # installe les dépendances et branche le hook pre-commit
npm run dev        # serveur de développement
```

## Commandes

| Commande            | Rôle                                                         |
| ------------------- | ------------------------------------------------------------ |
| `npm run dev`       | serveur de développement (adresse affichée dans le terminal) |
| `npm test`          | tests Vitest                                                 |
| `npm run lint`      | ESLint                                                       |
| `npm run format`    | mise en forme Prettier                                       |
| `npm run typecheck` | vérification TypeScript                                      |
| `npm run verifier`  | garde-fou de confidentialité                                 |
| `npm run build`     | construction dans `dist/`                                    |
| `npm run preview`   | aperçu de la construction                                    |

### Liste privée de mots interdits (facultatif)

Créez `prive/mots-interdits.txt` (dossier ignoré par Git) avec un mot ou une expression par ligne : noms propres, adresse, montants réels… Le garde-fou les refusera aussi dans les fichiers du dépôt. Ce contrôle ne tourne que sur votre ordinateur.

## Déploiement

À chaque envoi sur la branche `main`, GitHub Actions lance le garde-fou, le lint, les tests et la construction, puis publie le site sur GitHub Pages.

Réglage à faire une fois sur GitHub : **Settings → Pages → Build and deployment → Source : GitHub Actions**.

La suite de ce document (script Apps Script, configuration du téléphone, dépannage) sera complétée au fil des étapes.
