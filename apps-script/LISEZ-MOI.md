# Script Apps Script de FollHome

Le script fait le lien entre l'application et les deux classeurs Google Sheets. Il tourne sur les serveurs de Google, avec le compte du propriétaire des classeurs. Personne d'autre que vous n'a besoin d'un compte Google : c'est le **jeton** qui protège l'accès.

| Fichier           | Rôle                                                                                                                                                  |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Code.gs`         | Points d'entrée (lecture, écriture, ajout, diagnostic), jeton, cache, fonctions à lancer depuis l'éditeur.                                            |
| `Noyau.gs`        | **Généré** par `npm run script:noyau` à partir de `src/noyau/` : lecture des onglets, confidentialité, dates, urgences. Ne pas le modifier à la main. |
| `appsscript.json` | Manifeste : fuseau Europe/Paris, publication web, autorisations.                                                                                      |

> Aucun identifiant de classeur, aucune adresse ni aucun jeton ne doit être écrit dans ces fichiers. Tout ce qui est privé va dans les **propriétés du script** (étape 3).

## Première installation (environ 15 minutes)

Faites-le sur un ordinateur, avec le compte Google **propriétaire des deux classeurs**.

### 1. Créer le projet

1. Ouvrez le classeur principal dans Google Sheets.
2. Menu **Extensions → Apps Script**. Un éditeur s'ouvre dans un nouvel onglet.
3. En haut à gauche, cliquez sur « Projet sans titre » et renommez-le **FollHome**.

### 2. Copier les trois fichiers

Le contenu des fichiers se copie depuis GitHub : ouvrez le fichier dans le dépôt, puis le bouton **Copy raw file** (icône de copie en haut à droite du fichier).

1. **Code.gs** : dans l'éditeur, le fichier `Code.gs` existe déjà. Effacez tout son contenu et collez celui de `apps-script/Code.gs`.
2. **Noyau.gs** : à gauche, **+ → Script**, nommez-le `Noyau` (l'extension `.gs` est ajoutée seule). Collez le contenu de `apps-script/Noyau.gs`.
3. **appsscript.json** : roue dentée à gauche (**Paramètres du projet**), cochez **Afficher le fichier manifeste « appsscript.json » dans l'éditeur**. Revenez à l'éditeur (icône `< >`), ouvrez `appsscript.json`, remplacez son contenu par celui de `apps-script/appsscript.json`.
4. Enregistrez (icône disquette ou Ctrl+S).

### 3. Renseigner les propriétés du script

**Paramètres du projet → Propriétés du script → Ajouter une propriété du script**.

| Propriété         | Valeur                                                                                        | Quand             |
| ----------------- | --------------------------------------------------------------------------------------------- | ----------------- |
| `ID_PRINCIPAL`    | identifiant du classeur principal : la partie de son adresse entre `/d/` et `/edit`           | maintenant        |
| `ID_TRAVAUX`      | identifiant du classeur des travaux, même principe                                            | maintenant        |
| `URL_APPLICATION` | adresse de l'application, par exemple `https://<compte>.github.io/follhome/`                  | maintenant        |
| `BLOQUER_REVENUS` | `true` pour interdire revenus et « Charges » même si l'application les demande, sinon `false` | créée à l'étape 4 |
| `JETON`           | créé automatiquement à l'étape 4                                                              | étape 4           |
| `DESTINATAIRES`   | adresses des rappels, séparées par des virgules                                               | étape des rappels |
| `AGENDA_ID`       | identifiant de l'agenda dédié                                                                 | étape de l'agenda |

Cliquez sur **Enregistrer les propriétés du script**.

### 4. Créer le jeton et autoriser le script

1. Revenez à l'éditeur, ouvrez `Code.gs`.
2. Dans la barre d'outils, choisissez la fonction **initialiser** dans la liste, puis **Exécuter**.
3. Google demande une autorisation :
   - **Examiner les autorisations**, choisissez votre compte ;
   - l'écran « Google n'a pas validé cette application » est normal pour un script personnel : **Paramètres avancés → Accéder à FollHome (non sécurisé)** ;
   - **Autoriser**. Le script demande l'accès aux feuilles de calcul, à l'envoi de courriels (rappels), aux déclencheurs (rappel quotidien) et à l'agenda (option agenda). Il n'agit qu'avec votre compte.
4. Le journal d'exécution affiche « Jeton créé ». Le jeton lui-même n'est jamais affiché dans le journal : retrouvez-le dans **Paramètres du projet → Propriétés du script → JETON**.
5. Choisissez la fonction **testerLecture**, puis **Exécuter**. Le journal liste chaque onglet avec la ligne d'en-têtes repérée. Tout doit être trouvé ; sinon voir « Dépannage ».

### 5. Publier en application web

1. En haut à droite : **Déployer → Nouveau déploiement**.
2. Roue dentée à côté de « Sélectionner le type » : **Application Web**.
3. Description : `FollHome`. **Exécuter en tant que : Moi**. **Qui a accès : Tout le monde**.
4. **Déployer**. Copiez l'**URL de l'application Web** : elle commence par `https://script.google.com/macros/s/` et se termine par `/exec`.

« Tout le monde » est nécessaire pour que le téléphone puisse appeler le script sans compte Google. Sans le jeton, le script ne renvoie qu'une erreur.

### 6. Configurer l'application

1. Sur le téléphone, ouvrez l'application, **Plus → Réglages**.
2. Collez l'adresse `/exec` et le jeton, **Enregistrer**. Le bandeau « Mode démonstration » disparaît.
3. **Diagnostic** : chaque tableau doit être coché. La section « Synthèse » indique les lignes de revenus masquées (par numéro de ligne) : vérifiez dans le classeur que ce sont bien les bonnes.
4. Pour le second téléphone : **Copier le lien de configuration**, envoyez-le par un canal privé (SMS, messagerie chiffrée), ouvrez-le sur l'autre téléphone. L'adresse et le jeton y sont enregistrés puis effacés de la barre d'adresse.

## Mettre à jour le script

Quand `Code.gs` ou `Noyau.gs` change dans le dépôt :

1. Recopiez le ou les fichiers dans l'éditeur, enregistrez.
2. **Déployer → Gérer les déploiements**, crayon sur le déploiement existant, **Version : Nouvelle version**, **Déployer**.

L'adresse `/exec` ne change pas. Ne créez pas de « Nouveau déploiement » : cela change l'adresse et oblige à reconfigurer les téléphones.

## Ce que le script modifie dans les classeurs

- **Écriture** : seulement les colonnes de la liste fermée (statuts, « Fait le », notes, et les colonnes de suivi des travaux). Une cellule qui contient une formule n'est jamais écrasée.
- **Ajout** (version 1.2.0) : une nouvelle ligne dans « Jalons », « À faire » (avec sa ligne « Planification ») ou « Points de vigilance ».
  - Elle est insérée au bon endroit : ordre des dates pour les jalons et la vigilance, fin de la catégorie pour une démarche.
  - La ligne voisine est copiée : formules, listes déroulantes et mises en forme suivent. Ses valeurs sont effacées.
  - La date d'un jalon ou d'un point de vigilance devient une formule calée sur un repère de « DATES CLÉS CALCULÉES » (par exemple `=$B$11-2`), ou une date fixe.
  - Une démarche reçoit son repère et son décalage dans « Planification » : les formules existantes calculent ses dates.
  - Aucune formule déjà présente n'est modifiée. Pour annuler un ajout, supprimez la ligne dans le classeur.
- **Données d'entrée** (version 1.3.0) : les valeurs du bloc « 1. DONNÉES D'ENTRÉE » de « Synthèse » et des « HYPOTHÈSES DE CALENDRIER » de « Jalons ».
  - Jamais une cellule qui contient une formule.
  - Les lignes de revenus et charges seulement si l'option est activée dans l'application et que `BLOQUER_REVENUS` ne vaut pas `true`.
  - Les listes déroulantes du classeur sont reprises dans l'application.
- À vérifier une fois : si une formule du classeur compte les lignes d'un tableau sur une plage fermée (par exemple `E46:E90`), une ligne ajoutée **après la dernière** n'y entre pas. Préférez des plages ouvertes (`E46:E`).

## Avec clasp (facultatif)

[clasp](https://github.com/google/clasp) envoie les fichiers depuis l'ordinateur au lieu de les copier.

```bash
npm install -g @google/clasp
clasp login
cd apps-script
clasp clone <identifiant du script>   # Paramètres du projet → Identifiants → ID du script
# clasp clone crée .clasp.json, ignoré par Git : il reste sur votre ordinateur.
clasp push                            # envoie Code.gs, Noyau.gs, appsscript.json
clasp deployments                     # repère l'identifiant du déploiement web
clasp deploy -i <identifiant du déploiement> -d "mise à jour"
```

Attention : `clasp clone` télécharge aussi les fichiers du projet en ligne. Si vous l'avez lancé dans `apps-script/`, vérifiez avec `git status` qu'il n'a rien modifié avant de committer.

## Changer le jeton

En cas de doute (lien de configuration envoyé au mauvais endroit, téléphone perdu) : remplacez la valeur de `JETON` dans les propriétés du script (ou supprimez-la et relancez `initialiser`), puis reconfigurez les téléphones. L'ancien jeton cesse aussitôt de fonctionner, sans redéploiement.

## Dépannage

| Symptôme dans l'application                        | Cause probable et remède                                                                                                                                 |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| « n'a pas répondu en JSON »                        | Adresse `/dev` au lieu de `/exec`, accès qui n'est pas « Tout le monde », ou nouvelles autorisations à accepter : relancez `initialiser` dans l'éditeur. |
| « Jeton refusé »                                   | Jeton mal copié (espace en trop) ou changé depuis : recopiez-le depuis les propriétés du script.                                                         |
| « Le script n'a pas de jeton »                     | Lancez `initialiser` dans l'éditeur.                                                                                                                     |
| « Erreur dans le script (… Classeur introuvable) » | `ID_PRINCIPAL` ou `ID_TRAVAUX` erroné.                                                                                                                   |
| Diagnostic : « en-têtes introuvables »             | La première colonne du tableau n'est plus « N° » (ou « Lot ») : rétablir le libellé dans le classeur.                                                    |
| Diagnostic : « Colonne … introuvable »             | Un en-tête a été renommé. Rétablir le libellé, ou adapter `src/noyau/schemas.ts` puis régénérer `Noyau.gs`.                                              |
| Données anciennes après une modification à la main | Le script garde les lectures 5 minutes en cache : patientez, puis **Actualiser**.                                                                        |
