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

## Script Apps Script

Le script qui lit les classeurs est dans [`apps-script/`](apps-script/). Sa procédure d'installation pas à pas, sa mise à jour et son dépannage sont dans [`apps-script/LISEZ-MOI.md`](apps-script/LISEZ-MOI.md).

`apps-script/Noyau.gs` est généré à partir de `src/noyau/` (le même code sert à l'application et au script) :

```bash
npm run script:noyau            # régénère Noyau.gs après une modification de src/noyau/
```

L'intégration continue échoue si `Noyau.gs` n'est pas à jour.

## Configuration du téléphone

1. Ouvrir l'application dans le navigateur du téléphone, puis l'ajouter à l'écran d'accueil (Android : menu ⋮ → « Ajouter à l'écran d'accueil » ; iPhone : Partager → « Sur l'écran d'accueil »).
2. **Plus → Réglages** : coller l'adresse du script (se termine par `/exec`) et le jeton, puis **Enregistrer** et **Diagnostic**.
3. Pour un autre téléphone : **Copier le lien de configuration** et l'envoyer par un canal privé ; il contient le jeton.

Sans adresse ni jeton, l'application fonctionne en **mode démonstration**, sur des données inventées.

Les dernières données lues restent sur le téléphone : hors connexion, elles s'affichent avec leur date de lecture.

La suite de ce document (écritures, rappels, dépannage de l'application) sera complétée au fil des étapes.
