# Script Apps Script de FollHome

Le script fait le lien entre l'application et les deux classeurs Google Sheets. Il tourne sur les serveurs de Google, avec le compte du propriétaire des classeurs. Personne d'autre que vous n'a besoin d'un compte Google : c'est le **jeton** qui protège l'accès.

| Fichier           | Rôle                                                                                                                                                  |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Code.gs`         | Points d'entrée (lecture, écriture, ajout, diagnostic, photos et 3D), jeton, cache, fonctions à lancer depuis l'éditeur.                              |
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
   - **Autoriser**. Le script demande l'accès aux feuilles de calcul, à l'envoi de courriels (rappels), aux déclencheurs (rappel quotidien), à l'agenda (option agenda), à Google Drive et aux appels vers un service externe (photos et 3D, voir plus bas). Il n'agit qu'avec votre compte.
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

## Photos et 3D (version 1.4.0)

Les photos et les maquettes 3D sont rangées dans votre Google Drive, **à côté des classeurs** (dans le dossier qui contient le classeur principal) :

```
<dossier du classeur principal>/
  follhome/
    medias/
      photos-avant/     photos de la maison à l'achat : jpg, jpeg, png, webp, heic, heif (40 Mo au plus)
      photos-travaux/   inspirations, plans, photos des travaux : mêmes formats (40 Mo au plus)
      3d/               maquettes 3D au format .glb uniquement (300 Mo au plus)
```

- Les fichiers **ne sont jamais partagés par lien**. Le script les lit avec votre compte et les transmet à l'application seulement avec le jeton.
- Le script ne touche qu'aux fichiers de ces trois dossiers : il refuse tout autre identifiant de fichier.
- « Supprimer » dans l'application met le fichier dans la **corbeille de Drive** : il reste récupérable 30 jours (Drive → Corbeille → Restaurer).
- Les identifiants des trois dossiers sont mémorisés automatiquement dans les propriétés du script (`DOSSIER_MEDIAS_PHOTOS_AVANT`, `DOSSIER_MEDIAS_PHOTOS_TRAVAUX`, `DOSSIER_MEDIAS_3D`). Les dossiers sont retrouvés par ces identifiants : les renommer ou les déplacer ne casse rien. Un dossier mis à la corbeille est recréé au prochain appel, sous `follhome/medias` à côté du classeur.

### Mise en service (une fois, sur l'ordinateur)

1. Recopiez `Code.gs`, `Noyau.gs` **et** `appsscript.json` dans l'éditeur (le manifeste ajoute deux autorisations : Google Drive et les appels externes, avec lesquels le script interroge l'API de Drive).
2. Choisissez la fonction **initialiserMedias**, puis **Exécuter**. Google redemande les autorisations : acceptez-les comme à l'étape 4 (« Paramètres avancés → Accéder à FollHome »).
3. Le journal affiche trois lignes « Dossier prêt : follhome/medias/… ». Les dossiers sont visibles dans Drive à côté du classeur.
4. Mettez à jour le déploiement (voir « Mettre à jour le script » : **Gérer les déploiements → Nouvelle version**). Sans cette étape, l'application reçoit « action_inconnue ».
5. Dans l'application, **Réglages → Diagnostic** : la rubrique « Médias » doit indiquer les trois dossiers trouvés.

Tant que `initialiserMedias` n'a pas été lancé, l'application peut renvoyer une page d'erreur de Google à la place du JSON : les nouvelles autorisations n'ont pas encore été accordées.

### Déposer beaucoup de fichiers d'un coup

Depuis le téléphone, l'application envoie les fichiers un par un, par morceaux de 4 Mo. Pour un grand nombre de photos ou une grosse maquette, passez plutôt par l'ordinateur :

1. Ouvrez [drive.google.com](https://drive.google.com) avec le compte propriétaire des classeurs, puis le dossier `follhome/medias/photos-avant` (ou `photos-travaux`, ou `3d`).
2. **Glissez** les fichiers depuis l'explorateur Windows dans la fenêtre du navigateur (ou **Nouveau → Importer des fichiers**). Vous pouvez aussi utiliser Google Drive pour ordinateur et copier les fichiers dans le dossier synchronisé.
3. Dans l'application, **Actualiser** : les fichiers apparaissent. Seules les extensions acceptées par la catégorie sont affichées (un `.txt` ou un `.gltf` déposé dans ces dossiers est ignoré ; pour la 3D, exportez en `.glb`).
4. Les vignettes sont calculées par Drive : juste après un dépôt, une photo (surtout HEIC) peut s'afficher quelques minutes sans vignette.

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
| Photos : « fichier_interdit »                      | Le fichier n'est pas directement dans un des trois dossiers `follhome/medias/…`, ou son extension n'est pas acceptée.                                    |
| Photos : « action_inconnue » ou page d'erreur      | Script pas mis à jour en 1.4.0 ou `initialiserMedias` pas lancé : voir « Photos et 3D ».                                                                 |
| Données anciennes après une modification à la main | Le script garde les lectures 5 minutes en cache : patientez, puis **Actualiser**.                                                                        |

## Notes partagées entre appareils (version 1.5.0)

Les coches et les réponses de l'écran « Compromis » sont synchronisées entre le téléphone et le PC.
Le script les garde dans Google Drive, dans `follhome/notes/compromis.json` (à côté des classeurs,
jamais partagé par lien), et fusionne ce que chaque appareil envoie : pour chaque question, la
modification la plus récente l'emporte, et rien de ce qui a été saisi avant la mise à jour n'est perdu.

Mise à jour : recopier `Code.gs` et `Noyau.gs`, puis « Déployer → Gérer les déploiements → Modifier →
Nouvelle version ». Aucune nouvelle autorisation n'est nécessaire (l'accès à Drive date de la version 1.4.0).

### Version 1.6.0

Toute liste de questions de l'application (compromis, courtier, et les suivantes) est synchronisée
dans `follhome/notes/<nom>.json`, sans nouveau déploiement pour les listes à venir.

## Visite, vidéos, mémos vocaux, dessins (version 1.7.0)

Nouvelle rubrique « Visite » : un dossier `follhome/medias/visite`, créé tout seul au premier appel,
qui reçoit photos, vidéos (mp4, mov, webm…, 500 Mo au plus), mémos vocaux (m4a, webm, mp3…) et
panoramas. Les rubriques de photos acceptent en plus les fichiers `.dessin` : le dessin modifiable
qui accompagne une image annotée (« Salon – annotée.jpg » et « Salon – annotée.dessin »).
La liste des médias renvoie aussi la durée des vidéos.

Pour passer en 1.7.0 : recopier `Code.gs` **et** `Noyau.gs`, enregistrer, puis
**Déployer → Gérer les déploiements → crayon → Nouvelle version → Déployer** (l'adresse ne change pas).
Avec l'ancien script, l'application garde les prises de vue de la visite sur l'appareil et signale
« Rubrique inconnue du script » ; elles partent d'elles-mêmes après la mise à jour (bouton « Réessayer »).

Une vidéo passe par le script en morceaux de 4 Mo : 100 Mo, c'est environ 25 allers-retours, soit
quelques minutes en 4G. L'envoi reprend où il s'était arrêté si le réseau coupe (dans les 6 h).
