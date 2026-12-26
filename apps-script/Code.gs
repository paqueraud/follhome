/**
 * FollHome – script Apps Script qui sert d'API entre l'application et les deux classeurs.
 *
 * Points d'entrée (publié en « Application Web », exécuté en tant que le propriétaire,
 * accès « Tout le monde ») :
 *   GET  ?action=lire&jeton=…[&revenus=1]   → grilles des onglets utiles, filtrées
 *   GET  ?action=diagnostic&jeton=…          → onglets trouvés, en-têtes repérés, colonnes manquantes
 *   POST {action:"ecrire", jeton, tableau, cle, libelle, colonne, valeur[, maison]} → écrit un champ autorisé
 *   POST {action:"ajouterTravaux", jeton, ajout} → ajoute un poste ou une tâche (version 1.8.0,
 *        règles dans src/noyau/ajoutTravaux.ts)
 *   POST {action:"piecesTache", jeton, categorie} → photos et documents d'une tâche (version 1.10.0)
 *   POST {action:"modifierTravaux", jeton, modif} → renomme, change de poste ou supprime une tâche,
 *        renomme ou supprime un poste (version 1.9.0, règles dans src/noyau/modifTravaux.ts)
 *   Photos et maquettes 3D (version 1.4.0, contrat dans src/noyau/medias.ts) :
 *   GET  ?action=medias | vignette&id=… | morceau&id=…&debut=…&fin=…
 *   POST {action:"televerserDebut" | "televerserMorceau" | "corbeille", …}
 *
 * Tout ce qui est privé est dans les propriétés du script (Paramètres du projet →
 * Propriétés du script), jamais dans ce fichier : JETON, ID_PRINCIPAL, ID_TRAVAUX, ID_TRAVAUX_VENTE,
 * DESTINATAIRES, URL_APPLICATION, BLOQUER_REVENUS, AGENDA_ID, DOSSIER_TRAVAUX_ACHAT,
 * DOSSIER_TRAVAUX_VENTE (dossiers des pièces jointes des tâches, créés au besoin). Les identifiants des
 * dossiers de médias (DOSSIER_MEDIAS_…) y sont mémorisés automatiquement.
 *
 * La logique de lecture (repérage des tableaux, filtres de confidentialité, urgences)
 * est dans Noyau.gs, fichier généré à partir du code de l'application.
 */

var VERSION_SCRIPT = '1.10.1';
var DUREE_CACHE_S = 300;
var TAILLE_MORCEAU_CACHE = 90000;

// ---------------------------------------------------------------------------
// Points d'entrée
// ---------------------------------------------------------------------------

function doGet(e) {
  return repondre_(function () {
    var p = (e && e.parameter) || {};
    verifierJeton_(p.jeton);
    if (p.action === 'lire') return lire_(p.revenus === '1');
    if (p.action === 'diagnostic') return diagnostic_();
    if (p.action === 'medias') return medias_();
    if (p.action === 'vignette') return vignette_(p.id);
    if (p.action === 'morceau') return morceau_(p);
    throw erreur_('action_inconnue');
  });
}

function doPost(e) {
  return repondre_(function () {
    var corps;
    try {
      corps = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    } catch (x) {
      throw erreur_('corps_invalide');
    }
    verifierJeton_(corps.jeton);
    if (corps.action === 'ecrire') return ecrire_(corps);
    if (corps.action === 'ajouter') return ajouter_(corps);
    if (corps.action === 'ajouterTravaux') return ajouterTravaux_(corps);
    if (corps.action === 'modifierTravaux') return modifierTravaux_(corps);
    if (corps.action === 'saisir') return saisir_(corps);
    if (corps.action === 'televerserDebut') return televerserDebut_(corps);
    if (corps.action === 'televerserMorceau') return televerserMorceau_(corps);
    if (corps.action === 'corbeille') return corbeille_(corps);
    if (corps.action === 'notes') return notes_(corps);
    if (corps.action === 'piecesTache') return piecesTache_(corps);
    throw erreur_('action_inconnue');
  });
}

/** Renvoie toujours du JSON, même en cas d'erreur (Apps Script ne permet pas de choisir le code HTTP). */
function repondre_(traitement) {
  var objet;
  try {
    // Noyau.gs absent, vide, incomplet ou d'une version antérieure : message clair plutôt
    // qu'une erreur « Noyau is not defined ».
    if (typeof Noyau === 'undefined') throw erreur_('noyau_absent');
    if (typeof Noyau.lireIdTache !== 'function') throw erreur_('noyau_ancien');
    objet = traitement();
  } catch (x) {
    objet = { ok: false, erreur: x && x.code ? x.code : 'erreur_interne' };
    // Le message détaillé n'est renvoyé que pour les erreurs internes, sans jamais le jeton.
    if (!(x && x.code)) objet.detail = String((x && x.message) || x).slice(0, 300);
  }
  return ContentService.createTextOutput(JSON.stringify(objet)).setMimeType(ContentService.MimeType.JSON);
}

function erreur_(code) {
  var x = new Error(code);
  x.code = code;
  return x;
}

// ---------------------------------------------------------------------------
// Propriétés et jeton
// ---------------------------------------------------------------------------

function propriete_(cle) {
  var v = PropertiesService.getScriptProperties().getProperty(cle);
  return v === null ? '' : String(v).trim();
}

/** Comparaison en temps constant, pour ne rien laisser deviner du jeton. */
function egaliteSure_(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function verifierJeton_(jeton) {
  var attendu = propriete_('JETON');
  if (attendu.length < 24) throw erreur_('jeton_non_configure');
  if (!egaliteSure_(String(jeton || ''), attendu)) throw erreur_('jeton_invalide');
}

// ---------------------------------------------------------------------------
// Ouverture des classeurs et conversion des valeurs
// ---------------------------------------------------------------------------

function classeurPrincipal_() {
  var id = propriete_('ID_PRINCIPAL');
  if (id) return SpreadsheetApp.openById(id);
  var actif = SpreadsheetApp.getActiveSpreadsheet();
  if (!actif) throw erreur_('id_principal_manquant');
  return actif;
}

/** Classeur des travaux d'une maison : achetée (ID_TRAVAUX, par défaut) ou vendue (ID_TRAVAUX_VENTE). */
function classeurTravaux_(maison) {
  var id = propriete_(maison === 'vente' ? 'ID_TRAVAUX_VENTE' : 'ID_TRAVAUX');
  if (!id) return null;
  return SpreadsheetApp.openById(id);
}

function classeurTravauxVente_() {
  return classeurTravaux_('vente');
}

/**
 * Convertit une valeur de getValues() : date → aaaa-mm-jj (fuseau du classeur),
 * heure seule → HH:mm, vide → null, nombres et booléens tels quels.
 */
function convertirValeur_(v, fuseau) {
  if (v === '' || v === null || v === undefined) return null;
  if (Object.prototype.toString.call(v) === '[object Date]') {
    if (isNaN(v.getTime())) return null;
    // Les heures seules sont stockées le 30/12/1899.
    if (v.getFullYear() < 1900) return Utilities.formatDate(v, fuseau, 'HH:mm');
    return Utilities.formatDate(v, fuseau, 'yyyy-MM-dd');
  }
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  return String(v);
}

/** Lit un onglet en un seul appel, convertit les valeurs et retire les lignes et colonnes vides de fin. */
function lireGrille_(feuille, fuseau) {
  var valeurs = feuille.getDataRange().getValues();
  var grille = valeurs.map(function (ligne) {
    return ligne.map(function (v) {
      return convertirValeur_(v, fuseau);
    });
  });
  var hauteur = 0;
  var largeur = 0;
  grille.forEach(function (ligne, i) {
    for (var k = ligne.length - 1; k >= 0; k--) {
      if (ligne[k] !== null) {
        hauteur = i + 1;
        if (k + 1 > largeur) largeur = k + 1;
        break;
      }
    }
  });
  return grille.slice(0, hauteur).map(function (ligne) {
    return ligne.slice(0, largeur);
  });
}

function estIgnore_(nom) {
  return Noyau.ONGLETS_IGNORES.some(function (n) {
    return Noyau.memeLibelle(n, nom);
  });
}

/** Lit tous les onglets d'un classeur, sauf ceux à ignorer et, sans l'option, « Charges ». */
function lireClasseur_(classeur, avecCharges) {
  var fuseau = classeur.getSpreadsheetTimeZone();
  var onglets = {};
  classeur.getSheets().forEach(function (feuille) {
    var nom = feuille.getName();
    if (estIgnore_(nom)) return;
    if (!avecCharges && Noyau.memeLibelle(nom, Noyau.ONGLET_CHARGES)) return;
    onglets[nom] = lireGrille_(feuille, fuseau);
  });
  return onglets;
}

function revenusAutorises_(demandes) {
  return demandes && propriete_('BLOQUER_REVENUS').toLowerCase() !== 'true';
}

/** Retire les données de revenus, sauf si elles sont autorisées. */
function appliquerConfidentialite_(principal, revenus) {
  if (revenus) return;
  Object.keys(principal).forEach(function (nom) {
    if (Noyau.memeLibelle(nom, 'Synthèse')) principal[nom] = Noyau.filtrerSynthese(principal[nom]).grille;
    if (Noyau.memeLibelle(nom, 'Échéancier')) principal[nom] = Noyau.filtrerEcheancier(principal[nom]).grille;
    if (Noyau.memeLibelle(nom, Noyau.ONGLET_CHARGES)) delete principal[nom];
  });
}

function maintenantIso_() {
  return Utilities.formatDate(new Date(), 'Europe/Paris', "yyyy-MM-dd'T'HH:mm:ssXXX");
}

function aujourdhuiParis_() {
  return Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyy-MM-dd');
}

// ---------------------------------------------------------------------------
// Cache (vidé à chaque écriture en changeant de « génération »)
// ---------------------------------------------------------------------------

function cleCache_(variante) {
  var generation = propriete_('GENERATION_CACHE') || '0';
  return 'lire:' + generation + ':' + variante;
}

function lireCache_(cle) {
  var cache = CacheService.getScriptCache();
  var nb = cache.get(cle + ':n');
  if (!nb) return null;
  var cles = [];
  for (var i = 0; i < Number(nb); i++) cles.push(cle + ':' + i);
  var morceaux = cache.getAll(cles);
  var texte = '';
  for (var j = 0; j < cles.length; j++) {
    if (morceaux[cles[j]] === undefined || morceaux[cles[j]] === null) return null;
    texte += morceaux[cles[j]];
  }
  try {
    return JSON.parse(texte);
  } catch (x) {
    return null;
  }
}

function ecrireCache_(cle, objet) {
  var texte = JSON.stringify(objet);
  var valeurs = {};
  var n = 0;
  for (var i = 0; i < texte.length; i += TAILLE_MORCEAU_CACHE) {
    valeurs[cle + ':' + n] = texte.slice(i, i + TAILLE_MORCEAU_CACHE);
    n++;
  }
  valeurs[cle + ':n'] = String(n);
  try {
    CacheService.getScriptCache().putAll(valeurs, DUREE_CACHE_S);
  } catch (x) {
    // Cache plein ou trop gros : on s'en passe.
  }
}

/** À appeler après chaque écriture : les anciennes entrées du cache ne sont plus lues. */
function viderCache_() {
  var props = PropertiesService.getScriptProperties();
  props.setProperty('GENERATION_CACHE', String(Number(props.getProperty('GENERATION_CACHE') || '0') + 1));
}

// ---------------------------------------------------------------------------
// Lecture
// ---------------------------------------------------------------------------

function lire_(revenusDemandes) {
  var revenus = revenusAutorises_(revenusDemandes);
  var cle = cleCache_(revenus ? 'revenus' : 'standard');
  var enCache = lireCache_(cle);
  if (enCache) return enCache;

  var avertissements = [];
  if (revenusDemandes && !revenus) {
    avertissements.push('Revenus et charges bloqués par le propriétaire du script (BLOQUER_REVENUS).');
  }
  var principal = lireClasseur_(classeurPrincipal_(), revenus);
  appliquerConfidentialite_(principal, revenus);

  var travaux = {};
  var classeurTravaux = classeurTravaux_();
  var nomsTravaux = {};
  if (classeurTravaux) {
    travaux = lireClasseur_(classeurTravaux, false);
    nomsTravaux.achat = Noyau.nomDepuisTitre(classeurTravaux.getName());
  } else avertissements.push('Classeur des travaux non configuré (propriété ID_TRAVAUX).');
  // Maison vendue : facultative, sans avertissement si elle n'est pas configurée.
  var travauxVente = null;
  try {
    var classeurVente = classeurTravauxVente_();
    if (classeurVente) {
      travauxVente = lireClasseur_(classeurVente, false);
      nomsTravaux.vente = Noyau.nomDepuisTitre(classeurVente.getName());
    }
  } catch (x) {
    avertissements.push('Classeur des travaux de la maison vendue illisible (propriété ID_TRAVAUX_VENTE).');
  }

  var reponse = {
    ok: true,
    luLe: maintenantIso_(),
    revenus: revenus,
    version: VERSION_SCRIPT,
    principal: principal,
    travaux: travaux,
    nomsTravaux: nomsTravaux,
    avertissements: avertissements,
    saisies: metaSaisies_(classeurPrincipal_(), principal),
  };
  if (travauxVente) reponse.travauxVente = travauxVente;
  ecrireCache_(cle, reponse);
  return reponse;
}

// ---------------------------------------------------------------------------
// Écriture (liste fermée de colonnes, jamais dans une formule)
// ---------------------------------------------------------------------------

function trouverFeuille_(classeur, nom) {
  return (
    classeur.getSheets().filter(function (f) {
      return Noyau.memeLibelle(f.getName(), nom);
    })[0] || null
  );
}

var COLONNES_DATE_ = { faitLe: 1, datePrevue: 1, date: 1, dateCible: 1, echeance: 1 };

/** Valeur à écrire dans la cellule : date ISO → objet Date (minuit), null → vide. */
function valeurPourCellule_(colonne, valeur) {
  if (valeur === null) return '';
  if (COLONNES_DATE_[colonne] && typeof valeur === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valeur)) {
    var p = valeur.split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }
  return valeur;
}

function ecrire_(corps) {
  var demande = {
    tableau: corps.tableau,
    cle: corps.cle,
    libelle: corps.libelle,
    colonne: corps.colonne,
    valeur: corps.valeur === undefined ? null : corps.valeur,
  };
  if (corps.maison !== undefined) demande.maison = corps.maison;
  var validation = Noyau.validerEcriture(demande);
  if (!validation.ok) throw erreur_(validation.erreur);
  demande.valeur = validation.valeur;

  var schema = Noyau.SCHEMAS[demande.tableau];
  var classeur = schema.classeur === 'travaux' ? classeurTravaux_(demande.maison) : classeurPrincipal_();
  if (!classeur) throw erreur_('classeur_non_configure');

  var verrou = LockService.getScriptLock();
  if (!verrou.tryLock(10000)) throw erreur_('occupe');
  try {
    var feuille = trouverFeuille_(classeur, schema.onglet);
    if (!feuille) throw erreur_('onglet_introuvable');
    var fuseau = classeur.getSpreadsheetTimeZone();
    var grille = feuille
      .getDataRange()
      .getValues()
      .map(function (ligne) {
        return ligne.map(function (v) {
          return convertirValeur_(v, fuseau);
        });
      });
    var tableau = Noyau.lireTableau(grille, schema);
    if (!tableau) throw erreur_('entetes_introuvables');
    var ligne = Noyau.trouverLigne(tableau, demande.cle);
    // La ligne a pu être déplacée, supprimée ou renommée depuis la dernière lecture.
    if (
      !ligne ||
      Noyau.normaliser(ligne.valeurs[schema.colonneLibelle]) !== Noyau.normaliser(demande.libelle)
    ) {
      throw erreur_('ligne_modifiee');
    }

    var ecritures = Noyau.ecrituresDerivees(demande, aujourdhuiParis_());
    // Toutes les cellules sont contrôlées avant la moindre écriture.
    var cellules = [];
    ecritures.forEach(function (e, i) {
      var k = tableau.colonnes[e.colonne];
      if (k === undefined) {
        if (i === 0) throw erreur_('colonne_introuvable');
        return; // colonne dérivée absente (« Fait le ») : on l'ignore
      }
      var cellule = feuille.getRange(ligne.ligne, k + 1);
      if (cellule.getFormula()) {
        if (i === 0) throw erreur_('cellule_formule');
        return; // ne jamais écraser une formule, même pour une écriture dérivée
      }
      cellules.push({ cellule: cellule, colonne: e.colonne, valeur: e.valeur });
    });
    cellules.forEach(function (c) {
      c.cellule.setValue(valeurPourCellule_(c.colonne, c.valeur));
    });
    SpreadsheetApp.flush();
    viderCache_();

    var relue = {};
    cellules.forEach(function (c) {
      relue[c.colonne] = convertirValeur_(c.cellule.getValue(), fuseau);
    });
    return { ok: true, ligne: ligne.ligne, valeurs: relue };
  } finally {
    verrou.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// Ajout d'un jalon, d'une démarche ou d'un point de vigilance
// ---------------------------------------------------------------------------
// Une ligne est insérée au bon endroit du tableau par copie de la ligne voisine
// (formules, listes déroulantes, mises en forme). Les valeurs copiées sont effacées,
// les formules copiées sont gardées, sauf la date d'un jalon ou d'un point de vigilance,
// remplacée par « repère + décalage » ou par une date fixe. Aucune formule existante
// n'est modifiée.

function grilleConvertie_(feuille, fuseau) {
  return feuille
    .getDataRange()
    .getValues()
    .map(function (ligne) {
      return ligne.map(function (v) {
        return convertirValeur_(v, fuseau);
      });
    });
}

/**
 * Insère une ligne dans `feuille` selon `pos` ({apres} ou {avant}), copie la ligne voisine,
 * puis écrit les valeurs. `dateSpeciale` : {colonne, formule | valeur} qui remplace une formule copiée.
 * Renvoie le numéro de la ligne créée.
 */
function insererLigne_(feuille, tableau, pos, valeurs, dateSpeciale) {
  var nouvelle, modele;
  if (pos.apres !== undefined) {
    feuille.insertRowAfter(pos.apres);
    nouvelle = pos.apres + 1;
    modele = pos.apres;
  } else {
    feuille.insertRowBefore(pos.avant);
    nouvelle = pos.avant;
    modele = pos.avant + 1;
  }
  var largeur = feuille.getLastColumn();
  feuille.getRange(modele, 1, 1, largeur).copyTo(feuille.getRange(nouvelle, 1, 1, largeur));
  // Effacer les valeurs copiées, garder les formules.
  for (var c = 1; c <= largeur; c++) {
    var cellule = feuille.getRange(nouvelle, c);
    if (!cellule.getFormula()) cellule.setValue('');
  }
  Object.keys(valeurs).forEach(function (cle) {
    var k = tableau.colonnes[cle];
    if (k === undefined) return;
    var cel = feuille.getRange(nouvelle, k + 1);
    if (dateSpeciale && cle === dateSpeciale.colonne) {
      if (dateSpeciale.formule) cel.setFormula(dateSpeciale.formule);
      else cel.setValue(valeurPourCellule_('date', dateSpeciale.valeur));
      return;
    }
    if (cel.getFormula()) return; // calculée par le classeur (N°, date cible, statut repris…)
    var v = valeurs[cle];
    cel.setValue(v === null ? '' : valeurPourCellule_(cle, v));
  });
  return nouvelle;
}

function ajouter_(corps) {
  var classeur = classeurPrincipal_();
  if (!classeur) throw erreur_('classeur_non_configure');
  var verrou = LockService.getScriptLock();
  if (!verrou.tryLock(10000)) throw erreur_('occupe');
  try {
    var fuseau = classeur.getSpreadsheetTimeZone();
    var principal = lireClasseur_(classeur, false);
    var contexte = Noyau.contexteAjout(principal);
    var validation = Noyau.validerAjout(corps.ajout, contexte);
    if (!validation.ok) throw erreur_(validation.erreur);
    var demande = validation.demande;

    var schema = Noyau.SCHEMAS[Noyau.TABLEAU_AJOUT[demande.type]];
    var feuille = trouverFeuille_(classeur, schema.onglet);
    if (!feuille) throw erreur_('onglet_introuvable');
    var tableau = Noyau.lireTableau(grilleConvertie_(feuille, fuseau), schema);
    if (!tableau || tableau.lignes.length === 0) throw erreur_('entetes_introuvables');

    var feuillePlanif = null;
    var tPlanif = null;
    if (demande.type === 'demarche') {
      feuillePlanif = trouverFeuille_(classeur, Noyau.SCHEMAS.planification.onglet);
      if (!feuillePlanif) throw erreur_('onglet_introuvable');
      tPlanif = Noyau.lireTableau(grilleConvertie_(feuillePlanif, fuseau), Noyau.SCHEMAS.planification);
      if (!tPlanif) throw erreur_('entetes_introuvables');
    }

    var date = Noyau.dateDemande(demande.type, demande.date, contexte);
    var pos = Noyau.positionInsertion(tableau, demande, date);
    if (!pos) throw erreur_('position_introuvable');
    var numero = Noyau.prochainNumero(demande.type === 'demarche' ? [tableau, tPlanif] : [tableau]);
    var valeurs = Noyau.valeursAjout(demande, numero, date);

    // Date d'un jalon ou d'un point de vigilance : formule calée sur le repère, ou date fixe.
    var dateSpeciale = null;
    if (demande.type !== 'demarche') {
      var colonneDate = Noyau.COLONNE_DATE[demande.type];
      if (demande.date.mode === 'repere') {
        var repere = contexte.reperes.filter(function (r) {
          return Noyau.memeLibelle(r.libelle, demande.date.repere);
        })[0];
        var ongletReperes = trouverFeuille_(classeur, 'Jalons').getName();
        dateSpeciale = {
          colonne: colonneDate,
          formule: Noyau.formuleRepere(repere, demande.date.decalage, ongletReperes, feuille.getName()),
        };
      } else {
        dateSpeciale = { colonne: colonneDate, valeur: demande.date.valeur };
      }
    }

    // Planification d'abord : sa position se calcule sur « À faire » avant l'insertion.
    var lignePlanif = null;
    if (tPlanif) {
      var apres = Noyau.positionPlanification(tableau, tPlanif, pos);
      var posPlanif = tPlanif.lignes.length ? { apres: apres } : null;
      if (posPlanif)
        lignePlanif = insererLigne_(feuillePlanif, tPlanif, posPlanif, valeurs.planification, null);
    }
    var ligne = insererLigne_(feuille, tableau, pos, valeurs.principal, dateSpeciale);
    SpreadsheetApp.flush();
    viderCache_();
    return {
      ok: true,
      numero: numero,
      onglet: feuille.getName(),
      ligne: ligne,
      lignePlanification: lignePlanif,
      date: date,
    };
  } finally {
    verrou.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// Ajout d'un poste ou d'une tâche dans le classeur des travaux d'une maison
// ---------------------------------------------------------------------------
// Tâche : une ligne est insérée dans « Détail » après la dernière tâche du poste, par copie de la
// ligne voisine (formules de chiffrage gardées), puis remplie.
// Poste : dans « Synthèse » puis « Suivi », une ligne est insérée AVANT le dernier poste (les plages
// des totaux, qui finissent sur le dernier poste, s'agrandissent ainsi d'elles-mêmes), copiée depuis
// ce dernier poste ; la ligne du bas devient le nouveau poste. Les formules de « Suivi » qui
// renvoient à « Synthèse » suivent l'insertion. Aucune formule existante n'est modifiée.

/**
 * Insère une ligne avant `derniere` (dernier poste), y recopie ce poste, puis écrit dans la ligne du
 * bas les valeurs `valeurs` ({ colonne base 0: valeur }) hors cellules à formule.
 */
function insererAvantDernier_(feuille, derniere, valeurs) {
  var largeur = feuille.getLastColumn();
  feuille.insertRowBefore(derniere);
  feuille.getRange(derniere + 1, 1, 1, largeur).copyTo(feuille.getRange(derniere, 1, 1, largeur));
  Object.keys(valeurs).forEach(function (k) {
    var cellule = feuille.getRange(derniere + 1, Number(k) + 1);
    if (!cellule.getFormula()) cellule.setValue(valeurs[k] === null ? '' : valeurs[k]);
  });
  return derniere + 1;
}

function ajouterTravaux_(corps) {
  var maison = corps.ajout && corps.ajout.maison;
  if (!Noyau.estMaison(maison)) throw erreur_('maison_invalide');
  var classeur = classeurTravaux_(maison);
  if (!classeur) throw erreur_('classeur_non_configure');
  var verrou = LockService.getScriptLock();
  if (!verrou.tryLock(10000)) throw erreur_('occupe');
  try {
    var fuseau = classeur.getSpreadsheetTimeZone();
    var onglets = lireClasseur_(classeur, false);
    var validation = Noyau.validerAjoutTravaux(corps.ajout, Noyau.contexteAjoutTravaux(onglets));
    if (!validation.ok) throw erreur_(validation.erreur);
    var d = validation.demande;

    if (d.sorte === 'poste') {
      var feuilleDetail = trouverFeuille_(classeur, Noyau.SCHEMAS.detail.onglet);
      if (!feuilleDetail) throw erreur_('onglet_introuvable');
      var tDetail = Noyau.lireTableau(grilleConvertie_(feuilleDetail, fuseau), Noyau.SCHEMAS.detail);
      if (!tDetail) throw erreur_('entetes_introuvables');
      var pos = Noyau.positionTache(tDetail, d.lot);
      if (pos.erreur) throw erreur_(pos.erreur);
      var ligne = insererLigne_(feuilleDetail, tDetail, { apres: pos.apres }, Noyau.valeursTache(d), null);
      SpreadsheetApp.flush();
      viderCache_();
      return { ok: true, onglet: feuilleDetail.getName(), ligne: ligne };
    }

    // Poste : tout est vérifié avant la moindre insertion.
    var feuilleSynthese = trouverFeuille_(classeur, 'Synthèse');
    var feuilleSuivi = trouverFeuille_(classeur, Noyau.SCHEMAS.suiviLots.onglet);
    if (!feuilleSynthese || !feuilleSuivi) throw erreur_('onglet_introuvable');
    var grilleSynthese = grilleConvertie_(feuilleSynthese, fuseau);
    var posSynthese = Noyau.dernierLotSynthese(grilleSynthese);
    var tSuivi = Noyau.lireTableau(grilleConvertie_(feuilleSuivi, fuseau), Noyau.SCHEMAS.suiviLots);
    var derniereSuivi = tSuivi ? Noyau.dernierLotSuivi(tSuivi) : null;
    if (!posSynthese || !derniereSuivi) throw erreur_('structure_inattendue');
    // Le dernier poste doit être le même dans les deux onglets (Suivi le lit dans Synthèse).
    var nomSynthese = grilleSynthese[posSynthese.ligne - 1][posSynthese.colonne];
    var ligneSuivi = tSuivi.lignes.filter(function (l) {
      return l.ligne === derniereSuivi;
    })[0];
    if (!Noyau.memeLibelle(nomSynthese, ligneSuivi.valeurs.lot)) throw erreur_('structure_inattendue');

    var valeursSynthese = {};
    valeursSynthese[posSynthese.colonne] = d.nom;
    var nouvelleSynthese = insererAvantDernier_(feuilleSynthese, posSynthese.ligne, valeursSynthese);
    var valeursSuivi = {};
    valeursSuivi[tSuivi.colonnes.lot] = d.nom; // ignoré si la cellule renvoie à « Synthèse »
    if (tSuivi.colonnes.enveloppe !== undefined) valeursSuivi[tSuivi.colonnes.enveloppe] = d.enveloppe;
    var nouvelleSuivi = insererAvantDernier_(feuilleSuivi, derniereSuivi, valeursSuivi);
    SpreadsheetApp.flush();
    viderCache_();
    return { ok: true, ligneSynthese: nouvelleSynthese, ligneSuivi: nouvelleSuivi };
  } finally {
    verrou.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// Modification et suppression d'un poste ou d'une tâche de travaux
// ---------------------------------------------------------------------------
// Tout est vérifié avant la moindre écriture ; une cellule à formule n'est jamais écrasée.
// Les suppressions se font de bas en haut pour que les numéros de ligne restent justes.

/** Écrit une valeur si la cellule n'a pas de formule ; renvoie vrai si elle a été écrite. */
function ecrireSiValeur_(feuille, ligne, colonne0, valeur) {
  var cellule = feuille.getRange(ligne, colonne0 + 1);
  if (cellule.getFormula()) return false;
  cellule.setValue(valeur === null ? '' : valeur);
  return true;
}

function supprimerLignes_(feuille, lignes) {
  lignes
    .slice()
    .sort(function (a, b) {
      return b - a;
    })
    .forEach(function (n) {
      feuille.deleteRow(n);
    });
}

function modifierTravaux_(corps) {
  var maison = corps.modif && corps.modif.maison;
  if (!Noyau.estMaison(maison)) throw erreur_('maison_invalide');
  var classeur = classeurTravaux_(maison);
  if (!classeur) throw erreur_('classeur_non_configure');
  var verrou = LockService.getScriptLock();
  if (!verrou.tryLock(10000)) throw erreur_('occupe');
  try {
    var fuseau = classeur.getSpreadsheetTimeZone();
    var onglets = lireClasseur_(classeur, false);
    var validation = Noyau.validerModifTravaux(corps.modif, Noyau.contexteModifTravaux(onglets));
    if (!validation.ok) throw erreur_(validation.erreur);
    var d = validation.demande;

    var feuilleDetail = trouverFeuille_(classeur, Noyau.SCHEMAS.detail.onglet);
    if (!feuilleDetail) throw erreur_('onglet_introuvable');
    var tDetail = Noyau.lireTableau(grilleConvertie_(feuilleDetail, fuseau), Noyau.SCHEMAS.detail);
    if (!tDetail) throw erreur_('entetes_introuvables');
    var cLot = tDetail.colonnes.lot;
    var cPoste = tDetail.colonnes.poste;

    if (d.sorte === 'modifierTache' || d.sorte === 'supprimerTache') {
      var n = Noyau.ligneTache(tDetail, d.lot, d.poste);
      if (!n) throw erreur_('ligne_modifiee');
      if (d.sorte === 'supprimerTache') {
        feuilleDetail.deleteRow(n);
      } else {
        if (
          feuilleDetail.getRange(n, cLot + 1).getFormula() ||
          feuilleDetail.getRange(n, cPoste + 1).getFormula()
        ) {
          throw erreur_('cellule_formule');
        }
        feuilleDetail.getRange(n, cLot + 1).setValue(d.nouveauLot);
        feuilleDetail.getRange(n, cPoste + 1).setValue(d.nouveauPoste);
      }
      SpreadsheetApp.flush();
      viderCache_();
      if (d.sorte === 'modifierTache') suivreDossiersTravaux_(d);
      return { ok: true, ligne: n };
    }

    // Poste : lignes de « Synthèse » et de « Suivi » (absentes pour un groupe « Option : … »).
    var feuilleSynthese = trouverFeuille_(classeur, 'Synthèse');
    var feuilleSuivi = trouverFeuille_(classeur, Noyau.SCHEMAS.suiviLots.onglet);
    if (!feuilleSynthese || !feuilleSuivi) throw erreur_('onglet_introuvable');
    var posSynthese = Noyau.ligneLotSynthese(grilleConvertie_(feuilleSynthese, fuseau), d.lot);
    var tSuivi = Noyau.lireTableau(grilleConvertie_(feuilleSuivi, fuseau), Noyau.SCHEMAS.suiviLots);
    if (!tSuivi) throw erreur_('entetes_introuvables');
    var lSuivi = tSuivi.lignes.filter(function (l) {
      return Noyau.memeLibelle(l.valeurs.lot, d.lot);
    })[0];
    // Un poste du suivi doit être dans les deux onglets, sinon on ne touche à rien.
    if (!!posSynthese !== !!lSuivi) throw erreur_('structure_inattendue');
    var lignesDetail = Noyau.lignesTachesDuLot(tDetail, d.lot);

    if (d.sorte === 'supprimerLot') {
      supprimerLignes_(feuilleDetail, lignesDetail);
      // « Suivi » d'abord : ses formules renvoient à « Synthèse ».
      if (lSuivi) feuilleSuivi.deleteRow(lSuivi.ligne);
      if (posSynthese) feuilleSynthese.deleteRow(posSynthese.ligne);
      SpreadsheetApp.flush();
      viderCache_();
      return { ok: true, tachesSupprimees: lignesDetail.length };
    }

    // modifierLot
    var formules = lignesDetail.filter(function (n) {
      return feuilleDetail.getRange(n, cLot + 1).getFormula();
    });
    if (formules.length) throw erreur_('cellule_formule');
    if (posSynthese && feuilleSynthese.getRange(posSynthese.ligne, posSynthese.colonne + 1).getFormula())
      throw erreur_('cellule_formule');
    lignesDetail.forEach(function (n) {
      feuilleDetail.getRange(n, cLot + 1).setValue(d.nouveauNom);
    });
    if (posSynthese)
      feuilleSynthese.getRange(posSynthese.ligne, posSynthese.colonne + 1).setValue(d.nouveauNom);
    if (lSuivi) {
      ecrireSiValeur_(feuilleSuivi, lSuivi.ligne, tSuivi.colonnes.lot, d.nouveauNom); // formule : reprend « Synthèse »
      if (d.enveloppe !== undefined && tSuivi.colonnes.enveloppe !== undefined)
        ecrireSiValeur_(feuilleSuivi, lSuivi.ligne, tSuivi.colonnes.enveloppe, d.enveloppe);
    }
    SpreadsheetApp.flush();
    viderCache_();
    suivreDossiersTravaux_(d);
    return { ok: true, tachesRenommees: lignesDetail.length };
  } finally {
    verrou.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// Données d'entrée (bloc 1 de « Synthèse », hypothèses de calendrier de « Jalons »)
// ---------------------------------------------------------------------------

/** Valeurs permises par la liste déroulante d'une cellule, ou null. */
function choixValidation_(validation) {
  if (!validation) return null;
  try {
    var type = validation.getCriteriaType();
    var criteres = validation.getCriteriaValues();
    var valeurs = null;
    if (type === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST) valeurs = criteres[0];
    else if (type === SpreadsheetApp.DataValidationCriteria.VALUE_IN_RANGE) {
      valeurs = [].concat.apply([], criteres[0].getValues());
    }
    if (!valeurs) return null;
    var liste = valeurs
      .map(function (v) {
        return String(v).trim();
      })
      .filter(function (v) {
        return v !== '';
      });
    return liste.length ? liste.slice(0, 100) : null;
  } catch (x) {
    return null;
  }
}

/**
 * Formules, formats et listes des cellules de saisie. Trois lectures par onglet concerné.
 * En cas d'échec, renvoie ce qui a pu être lu : l'application considère alors les cellules
 * comme saisissables, et le script refera le contrôle de formule avant d'écrire.
 */
function metaSaisies_(classeur, principal) {
  var resultat = [];
  if (!classeur) return resultat;
  var entrees = Noyau.entreesModifiables(principal, undefined);
  var parOnglet = {};
  entrees.forEach(function (e) {
    (parOnglet[e.onglet] = parOnglet[e.onglet] || []).push(e);
  });
  Object.keys(parOnglet).forEach(function (nom) {
    try {
      var feuille = trouverFeuille_(classeur, nom);
      if (!feuille) return;
      var plage = feuille.getDataRange();
      var formules = plage.getFormulas();
      var formats = plage.getNumberFormats();
      var validations = plage.getDataValidations();
      parOnglet[nom].forEach(function (e) {
        var r = e.ligne - 1;
        var c = e.colonne - 1;
        resultat.push({
          onglet: nom,
          ligne: e.ligne,
          colonne: e.colonne,
          formule: !!(formules[r] && formules[r][c]),
          format: (formats[r] && formats[r][c]) || null,
          choix: choixValidation_(validations[r] && validations[r][c]),
        });
      });
    } catch (x) {
      // métadonnées facultatives
    }
  });
  return resultat;
}

function saisir_(corps) {
  var classeur = classeurPrincipal_();
  if (!classeur) throw erreur_('classeur_non_configure');
  var d = corps.entree || {};
  if (typeof d.cle !== 'string' || typeof d.libelle !== 'string') throw erreur_('cle_manquante');
  var revenus = revenusAutorises_(corps.revenus === true);
  var verrou = LockService.getScriptLock();
  if (!verrou.tryLock(10000)) throw erreur_('occupe');
  try {
    var fuseau = classeur.getSpreadsheetTimeZone();
    var principal = {};
    [Noyau.ONGLET_SYNTHESE, Noyau.ONGLET_JALONS].forEach(function (nom) {
      var f = trouverFeuille_(classeur, nom);
      if (f) principal[f.getName()] = grilleConvertie_(f, fuseau);
    });
    var entrees = Noyau.entreesModifiables(principal, metaSaisies_(classeur, principal));
    var e = entrees.filter(function (x) {
      return x.cle === d.cle;
    })[0];
    if (!e || !Noyau.memeLibelle(e.libelle, d.libelle)) throw erreur_('ligne_modifiee');
    var validation = Noyau.validerEntree(e, d.valeur === undefined ? null : d.valeur, revenus);
    if (!validation.ok) throw erreur_(validation.erreur);

    var cellule = trouverFeuille_(classeur, e.onglet).getRange(e.ligne, e.colonne);
    if (cellule.getFormula()) throw erreur_('cellule_formule'); // double contrôle
    var v = validation.valeur;
    if (v === null) cellule.setValue('');
    else if (e.genre === 'date') cellule.setValue(valeurPourCellule_('date', v));
    else cellule.setValue(v);
    SpreadsheetApp.flush();
    viderCache_();
    return { ok: true, cle: e.cle, valeur: convertirValeur_(cellule.getValue(), fuseau) };
  } finally {
    verrou.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// Photos et maquettes 3D (Google Drive)
// ---------------------------------------------------------------------------
// Rangement : <dossier parent du classeur principal>/follhome/medias/<catégorie>
// (voir src/noyau/medias.ts). Les identifiants du dossier follhome/medias et des quatre
// rubriques connues sont mémorisés dans les propriétés du script (DOSSIER_MEDIAS,
// DOSSIER_MEDIAS_VISITE, DOSSIER_MEDIAS_PHOTOS_AVANT, DOSSIER_MEDIAS_PHOTOS_TRAVAUX,
// DOSSIER_MEDIAS_3D). Tout autre sous-dossier de follhome/medias, créé à la main dans Drive,
// est une rubrique générique (photos, vidéos et PDF) : il est retrouvé à chaque lecture,
// sans rien mémoriser. Les fichiers ne sont jamais partagés par lien : le script les lit
// par l'API REST de Drive v3 avec le jeton OAuth du propriétaire. Ce jeton OAuth et les
// adresses de session de téléversement ne sortent jamais du script.

var API_DRIVE = 'https://www.googleapis.com/drive/v3/';
var API_TELEVERSEMENT = 'https://www.googleapis.com/upload/drive/v3/files';
var CHAMPS_MEDIA =
  'id,name,mimeType,size,modifiedTime,imageMediaMetadata(width,height),videoMediaMetadata(width,height,durationMillis)';
var DUREE_SESSION_S = 21600; // 6 h, durée maximale de CacheService
var DUREE_VIGNETTE_S = 21600;
var TAILLE_MAX_VALEUR_CACHE = 95000; // une valeur de cache est limitée à 100 Ko
var MULTIPLE_TELEVERSEMENT = 256 * 1024; // Drive exige des morceaux multiples de 256 Kio (sauf le dernier)
var MOTIF_ID_DRIVE = /^[A-Za-z0-9_-]{10,200}$/;
var MOTIF_TELEVERSEMENT = /^[A-Za-z0-9-]{16,64}$/;
var MIME_DOSSIER = 'application/vnd.google-apps.folder';
/** Propriété du dossier follhome/medias (aucune rubrique ne donne cette clé : cleDossier_ ajoute un suffixe). */
var CLE_RACINE_MEDIAS = 'DOSSIER_MEDIAS';

/** Clé de propriété du dossier d'une catégorie : « 3d » → DOSSIER_MEDIAS_3D. */
function cleDossier_(categorieId) {
  return (
    'DOSSIER_MEDIAS_' +
    String(categorieId)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '_')
  );
}

/** Ouvre un dossier mémorisé ; null s'il n'existe plus, est à la corbeille ou n'est plus accessible. */
function ouvrirDossier_(id) {
  if (!id) return null;
  try {
    var dossier = DriveApp.getFolderById(id);
    return dossier.isTrashed() ? null : dossier;
  } catch (x) {
    return null;
  }
}

/** Sous-dossier `nom` de `parent` (hors corbeille), créé s'il n'existe pas. */
function sousDossier_(parent, nom) {
  var it = parent.getFoldersByName(nom);
  while (it.hasNext()) {
    var d = it.next();
    if (!d.isTrashed()) return d;
  }
  return parent.createFolder(nom);
}

/** Dossier qui contient le classeur principal (à défaut, la racine du Drive). */
function dossierClasseurs_() {
  var id = propriete_('ID_PRINCIPAL');
  if (!id) {
    var actif = SpreadsheetApp.getActiveSpreadsheet();
    if (!actif) throw erreur_('id_principal_manquant');
    id = actif.getId();
  }
  var parents = DriveApp.getFileById(id).getParents();
  return parents.hasNext() ? parents.next() : DriveApp.getRootFolder();
}

/** Dossiers mémorisés, ouverts sans rien créer : { <catégorie>: dossier ou null }. */
function dossiersExistants_() {
  var r = {};
  Noyau.CATEGORIES_MEDIAS.forEach(function (c) {
    r[c.id] = ouvrirDossier_(propriete_(cleDossier_(c.id)));
  });
  return r;
}

/**
 * Identifiants des dossiers des quatre rubriques connues, vérifiés, créés ou retrouvés au
 * besoin, ainsi que celui de follhome/medias (propriété CLE_RACINE_MEDIAS).
 * La création se fait sous verrou, pour que deux appels simultanés ne créent pas de doublons.
 */
function dossiersMedias_() {
  var ids = {};
  var manquant = !ouvrirDossier_(propriete_(CLE_RACINE_MEDIAS));
  var existants = dossiersExistants_();
  Noyau.CATEGORIES_MEDIAS.forEach(function (c) {
    if (existants[c.id]) ids[c.id] = existants[c.id].getId();
    else manquant = true;
  });
  if (!manquant) return ids;

  var verrou = LockService.getScriptLock();
  if (!verrou.tryLock(10000)) throw erreur_('occupe');
  try {
    var props = PropertiesService.getScriptProperties();
    // Relu sous verrou : une autre exécution a pu créer les dossiers entre-temps.
    var medias = ouvrirDossier_(propriete_(CLE_RACINE_MEDIAS));
    if (!medias) {
      medias = sousDossier_(
        sousDossier_(dossierClasseurs_(), Noyau.DOSSIER_APPLICATION),
        Noyau.DOSSIER_MEDIAS,
      );
      props.setProperty(CLE_RACINE_MEDIAS, medias.getId());
    }
    Noyau.CATEGORIES_MEDIAS.forEach(function (c) {
      var d = ouvrirDossier_(propriete_(cleDossier_(c.id)));
      if (!d) {
        d = sousDossier_(medias, c.dossier);
        props.setProperty(cleDossier_(c.id), d.getId());
      }
      ids[c.id] = d.getId();
    });
    return ids;
  } finally {
    verrou.releaseLock();
  }
}

/** Identifiants mémorisés, sans ouvrir les dossiers (appels fréquents : vignettes, morceaux). */
function idsDossiersMemorises_() {
  var ids = {};
  var complet = !!propriete_(CLE_RACINE_MEDIAS);
  Noyau.CATEGORIES_MEDIAS.forEach(function (c) {
    ids[c.id] = propriete_(cleDossier_(c.id));
    if (!ids[c.id]) complet = false;
  });
  return complet ? ids : dossiersMedias_();
}

/**
 * Rubriques et dossiers : les quatre rubriques connues (créées au besoin), puis chaque autre
 * sous-dossier de follhome/medias, par ordre alphabétique. Un dossier qui porte le nom d'une
 * rubrique connue sans être le dossier mémorisé (doublon) est ignoré.
 * Renvoie [{ categorie: <définition>, dossierId }].
 */
function rubriquesMedias_() {
  var ids = dossiersMedias_();
  var memorises = {};
  Object.keys(ids).forEach(function (k) {
    memorises[ids[k]] = true;
  });
  var dossiers = listerDossier_(propriete_(CLE_RACINE_MEDIAS)).filter(function (f) {
    return f.mimeType === MIME_DOSSIER && !memorises[f.id];
  });
  var idParNom = {};
  dossiers.forEach(function (f) {
    if (!Object.prototype.hasOwnProperty.call(idParNom, f.name)) idParNom[f.name] = f.id;
  });
  return Noyau.rubriquesDepuisDossiers(
    dossiers.map(function (f) {
      return f.name;
    }),
  ).map(function (c) {
    return { categorie: c, dossierId: Noyau.categorie(c.id) ? ids[c.id] : idParNom[c.id] };
  });
}

/**
 * Rubrique générique d'un fichier : celle de son dossier parent, si ce parent est un
 * sous-dossier (hors corbeille) de follhome/medias qui n'est pas une rubrique connue.
 */
function rubriqueGeneriqueDe_(parents) {
  var racine = propriete_(CLE_RACINE_MEDIAS);
  if (!racine) return null;
  for (var i = 0; i < parents.length; i++) {
    var p = parents[i];
    if (typeof p !== 'string' || !MOTIF_ID_DRIVE.test(p)) continue;
    var r = drive_(
      'get',
      API_DRIVE + 'files/' + p + '?fields=' + encodeURIComponent('id,name,mimeType,parents,trashed'),
    );
    if (r.getResponseCode() !== 200) continue;
    var d = JSON.parse(r.getContentText());
    if (d.mimeType !== MIME_DOSSIER || d.trashed || (d.parents || []).indexOf(racine) < 0) continue;
    if (Noyau.categorie(d.name)) continue; // doublon d'une rubrique connue
    var c = Noyau.categorieGenerique(d.name);
    if (c) return c;
  }
  return null;
}

/** Appel à Drive avec le jeton OAuth du propriétaire. Une erreur réseau ne laisse rien fuiter de l'adresse. */
function drive_(methode, url, options) {
  var o = options || {};
  var entetes = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
  Object.keys(o.entetes || {}).forEach(function (k) {
    entetes[k] = o.entetes[k];
  });
  var parametres = {
    method: methode,
    headers: entetes,
    muteHttpExceptions: true,
    followRedirects: o.suivre !== false,
  };
  if (o.corps !== undefined) {
    parametres.payload = o.corps;
    parametres.contentType = o.type || 'application/json; charset=UTF-8';
  }
  try {
    return UrlFetchApp.fetch(url, parametres);
  } catch (x) {
    throw erreur_(o.erreur || 'drive_injoignable');
  }
}

function controlerReponse_(r) {
  var code = r.getResponseCode();
  if (code >= 200 && code < 300) return;
  if (code === 404) throw erreur_('fichier_introuvable');
  if (code === 401 || code === 403) throw erreur_('drive_refuse');
  throw erreur_('drive_erreur');
}

/** En-tête de réponse, sans tenir compte de la casse du nom. */
function entete_(r, nom) {
  var entetes = r.getHeaders() || {};
  var cle = Object.keys(entetes).filter(function (k) {
    return k.toLowerCase() === nom;
  })[0];
  if (cle === undefined) return '';
  var v = entetes[cle];
  return String(Array.isArray(v) ? v[0] : v);
}

/** Le fichier a-t-il une extension acceptée par la catégorie ? */
function estAccepte_(categorie, nom) {
  return typeof nom === 'string' && categorie.extensions.indexOf(Noyau.extension(nom)) >= 0;
}

/** Fichiers non supprimés d'un dossier, toutes pages réunies. */
function listerDossier_(dossierId) {
  var fichiers = [];
  var page = '';
  var q = encodeURIComponent("'" + dossierId + "' in parents and trashed=false");
  var champs = encodeURIComponent('nextPageToken,files(' + CHAMPS_MEDIA + ')');
  do {
    var url =
      API_DRIVE +
      'files?q=' +
      q +
      '&fields=' +
      champs +
      '&orderBy=name&pageSize=1000' +
      (page ? '&pageToken=' + encodeURIComponent(page) : '');
    var r = drive_('get', url);
    controlerReponse_(r);
    var corps = JSON.parse(r.getContentText());
    fichiers = fichiers.concat(corps.files || []);
    page = corps.nextPageToken || '';
  } while (page);
  return fichiers;
}

/** Fichier Drive → Media de l'application. */
function versMedia_(f) {
  var m = {
    id: f.id,
    nom: f.name,
    mime: f.mimeType,
    taille: Number(f.size || 0),
    modifieLe: f.modifiedTime,
  };
  var meta = f.imageMediaMetadata;
  if (meta && meta.width) m.largeur = Number(meta.width);
  if (meta && meta.height) m.hauteur = Number(meta.height);
  var video = f.videoMediaMetadata;
  if (video && video.width) m.largeur = Number(video.width);
  if (video && video.height) m.hauteur = Number(video.height);
  if (video && video.durationMillis) m.duree = Number(video.durationMillis);
  return m;
}

/** Liste des rubriques : définition (nom, genre, extensions, taille maximale, dossier) et fichiers. */
function medias_() {
  return {
    ok: true,
    categories: rubriquesMedias_().map(function (r) {
      var c = r.categorie;
      return {
        id: c.id,
        nom: c.nom,
        description: c.description,
        dossier: c.dossier,
        genre: c.genre,
        extensions: c.extensions,
        tailleMax: c.tailleMax,
        fichiers: listerDossier_(r.dossierId)
          .filter(function (f) {
            return f.mimeType !== MIME_DOSSIER && estAccepte_(c, f.name);
          })
          .map(versMedia_),
      };
    }),
  };
}

/**
 * Métadonnées d'un fichier, seulement s'il est rangé dans un des dossiers de médias
 * avec une extension acceptée. Tout autre identifiant est refusé (fichier_interdit).
 */
function fichierAutorise_(id, champsEnPlus) {
  if (typeof id !== 'string' || !MOTIF_ID_DRIVE.test(id)) throw erreur_('fichier_interdit');
  var ids = idsDossiersMemorises_();
  var champs =
    'id,name,mimeType,size,modifiedTime,parents,trashed' + (champsEnPlus ? ',' + champsEnPlus : '');
  var r = drive_('get', API_DRIVE + 'files/' + id + '?fields=' + encodeURIComponent(champs));
  controlerReponse_(r);
  var f = JSON.parse(r.getContentText());
  if (f.trashed) throw erreur_('fichier_introuvable');
  var parents = f.parents || [];
  var categorie =
    Noyau.CATEGORIES_MEDIAS.filter(function (c) {
      return parents.indexOf(ids[c.id]) >= 0;
    })[0] ||
    rubriqueGeneriqueDe_(parents) ||
    rubriqueTacheDe_(parents);
  if (f.mimeType === MIME_DOSSIER || !categorie || !estAccepte_(categorie, f.name)) {
    throw erreur_('fichier_interdit');
  }
  return f;
}

/** Vignette d'environ 480 px, en base64, mise en cache (clé : identifiant + date de modification). */
function vignette_(id) {
  var f = fichierAutorise_(id, 'thumbnailLink');
  var cle = 'vignette:' + f.id + ':' + f.modifiedTime;
  var cache = CacheService.getScriptCache();
  var enCache = cache.get(cle);
  if (enCache) {
    var i = enCache.indexOf('|');
    return { ok: true, mime: enCache.slice(0, i), donnees: enCache.slice(i + 1) };
  }
  if (!f.thumbnailLink) throw erreur_('pas_de_vignette'); // GLB, ou vignette pas encore calculée
  var lien = String(f.thumbnailLink).replace(/=s\d+(-[A-Za-z0-9-]*)?$/, '=s480');
  var r = drive_('get', lien, { erreur: 'pas_de_vignette' });
  if (r.getResponseCode() !== 200) throw erreur_('pas_de_vignette');
  var blob = r.getBlob();
  var mime = String(blob.getContentType() || 'image/jpeg').split(';')[0];
  if (mime.indexOf('image/') !== 0) throw erreur_('pas_de_vignette');
  var donnees = Utilities.base64Encode(blob.getBytes());
  var valeur = mime + '|' + donnees;
  if (valeur.length < TAILLE_MAX_VALEUR_CACHE) {
    try {
      cache.put(cle, valeur, DUREE_VIGNETTE_S);
    } catch (x) {
      // cache plein : on s'en passe
    }
  }
  return { ok: true, mime: mime, donnees: donnees };
}

/** Morceau [debut, fin[ d'un fichier (fin ramenée à la taille du fichier). */
function morceau_(p) {
  var bornes = Noyau.validerMorceau(p.debut, p.fin);
  if (!bornes) throw erreur_('morceau_invalide');
  var f = fichierAutorise_(p.id);
  var taille = Number(f.size);
  if (!(taille > 0) || bornes.debut >= taille) throw erreur_('morceau_invalide');
  var fin = Math.min(bornes.fin, taille);
  var r = drive_('get', API_DRIVE + 'files/' + f.id + '?alt=media', {
    entetes: { Range: 'bytes=' + bornes.debut + '-' + (fin - 1) },
  });
  var code = r.getResponseCode();
  var octets;
  if (code === 206) octets = r.getContent();
  else if (code === 200)
    octets = r.getContent().slice(bornes.debut, fin); // plage ignorée par Drive
  else {
    controlerReponse_(r);
    throw erreur_('drive_erreur');
  }
  if (octets.length !== fin - bornes.debut) throw erreur_('drive_erreur');
  return { ok: true, donnees: Utilities.base64Encode(octets), taille: taille };
}

function cleTeleversement_(t) {
  return 'televersement:' + t;
}

/** Ouvre une session de téléversement « resumable » ; l'adresse de session reste dans le cache du script. */
function televerserDebut_(corps) {
  // Contrôle d'abord, sans appel à Drive ; la définition d'une rubrique (connue ou générique)
  // ne dépend que de son nom.
  var v = Noyau.validerFichier(
    corps.categorie,
    corps.nom,
    corps.taille,
    typeof corps.mime === 'string' ? corps.mime : '',
  );
  if (!v.ok) throw erreur_(v.erreur);
  var tache = Noyau.lireIdTache(corps.categorie);
  var rubrique;
  if (tache) {
    // Pièce jointe d'une tâche : la tâche doit exister dans le classeur de sa maison.
    verifierTache_(tache);
    rubrique = { dossierId: dossierTache_(tache, true).getId() };
  } else {
    rubrique = rubriquesMedias_().filter(function (x) {
      return x.categorie.id === corps.categorie;
    })[0];
  }
  // Rubrique générique dont le dossier n'existe pas (ou plus) dans follhome/medias.
  if (!rubrique || !rubrique.dossierId) throw erreur_('categorie_inconnue');
  var r = drive_(
    'post',
    API_TELEVERSEMENT +
      '?uploadType=resumable&fields=' +
      encodeURIComponent('id,name,mimeType,size,modifiedTime'),
    {
      corps: JSON.stringify({ name: v.nom, parents: [rubrique.dossierId], mimeType: v.mime }),
      entetes: { 'X-Upload-Content-Type': v.mime, 'X-Upload-Content-Length': String(corps.taille) },
      erreur: 'televersement_echoue',
    },
  );
  if (r.getResponseCode() !== 200) throw erreur_('televersement_echoue');
  var session = entete_(r, 'location');
  if (session.indexOf('https://www.googleapis.com/') !== 0) throw erreur_('televersement_echoue');
  var televersement = Utilities.getUuid();
  CacheService.getScriptCache().put(
    cleTeleversement_(televersement),
    JSON.stringify({ session: session, taille: corps.taille, categorie: corps.categorie }),
    DUREE_SESSION_S,
  );
  return { ok: true, televersement: televersement };
}

/** Envoie un morceau (base64) à la session ; renvoie l'octet suivant attendu, ou le fichier créé. */
function televerserMorceau_(corps) {
  var t = corps.televersement;
  if (typeof t !== 'string' || !MOTIF_TELEVERSEMENT.test(t)) throw erreur_('televersement_inconnu');
  var cache = CacheService.getScriptCache();
  var brut = cache.get(cleTeleversement_(t));
  if (!brut) throw erreur_('televersement_inconnu');
  var s = JSON.parse(brut);

  var debut = corps.debut;
  if (typeof debut !== 'number' || Math.floor(debut) !== debut || debut < 0 || debut >= s.taille) {
    throw erreur_('morceau_invalide');
  }
  if (typeof corps.donnees !== 'string' || !corps.donnees) throw erreur_('morceau_invalide');
  var octets;
  try {
    octets = Utilities.base64Decode(corps.donnees);
  } catch (x) {
    throw erreur_('morceau_invalide');
  }
  var n = octets.length;
  if (n === 0 || n > Noyau.TAILLE_MORCEAU || debut + n > s.taille) throw erreur_('morceau_invalide');
  if (debut + n < s.taille && n % MULTIPLE_TELEVERSEMENT !== 0) throw erreur_('morceau_invalide');

  var r = drive_('put', s.session, {
    corps: octets,
    type: 'application/octet-stream',
    entetes: { 'Content-Range': 'bytes ' + debut + '-' + (debut + n - 1) + '/' + s.taille },
    suivre: false, // 308 signifie « reprendre », pas une redirection
    erreur: 'televersement_echoue',
  });
  var code = r.getResponseCode();
  if (code === 308) {
    var plage = /bytes=0-(\d+)/.exec(entete_(r, 'range'));
    return { ok: true, recu: plage ? Number(plage[1]) + 1 : 0 };
  }
  if (code === 200 || code === 201) {
    cache.remove(cleTeleversement_(t));
    return { ok: true, termine: true, media: versMedia_(JSON.parse(r.getContentText())) };
  }
  if (code === 404 || code === 410) cache.remove(cleTeleversement_(t)); // session expirée
  throw erreur_('televersement_echoue');
}

/** Met un fichier à la corbeille de Drive (récupérable 30 jours). */
function corbeille_(corps) {
  var f = fichierAutorise_(corps.id);
  var r = drive_('patch', API_DRIVE + 'files/' + f.id + '?fields=id,trashed', {
    corps: JSON.stringify({ trashed: true }),
  });
  controlerReponse_(r);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Pièces jointes des tâches de travaux : <dossier de la maison>/<poste>/<tâche>
// ---------------------------------------------------------------------------
// Le dossier de chaque maison est dans la propriété DOSSIER_TRAVAUX_ACHAT ou DOSSIER_TRAVAUX_VENTE ;
// sans elle, il est créé sous follhome/travaux au premier envoi et mémorisé. Un fichier n'est
// servi que s'il est rangé dans un dossier de tâche d'un de ces deux dossiers.

var CLES_DOSSIER_TRAVAUX = { achat: 'DOSSIER_TRAVAUX_ACHAT', vente: 'DOSSIER_TRAVAUX_VENTE' };
var NOMS_DOSSIER_TRAVAUX = { achat: 'Maison achetée', vente: 'Maison vendue' };

/** Dossier des pièces d'une maison ; créé (et mémorisé) si `creer`, sinon null s'il manque. */
function dossierTravauxMaison_(maison, creer) {
  var cle = CLES_DOSSIER_TRAVAUX[maison];
  if (!cle) throw erreur_('maison_invalide');
  var d = ouvrirDossier_(propriete_(cle));
  if (d || !creer) return d;
  var verrou = LockService.getScriptLock();
  if (!verrou.tryLock(10000)) throw erreur_('occupe');
  try {
    d = ouvrirDossier_(propriete_(cle)); // relu sous verrou
    if (!d) {
      d = sousDossier_(
        sousDossier_(sousDossier_(dossierClasseurs_(), Noyau.DOSSIER_APPLICATION), 'travaux'),
        NOMS_DOSSIER_TRAVAUX[maison],
      );
      PropertiesService.getScriptProperties().setProperty(cle, d.getId());
    }
    return d;
  } finally {
    verrou.releaseLock();
  }
}

/** Sous-dossier `nom` de `parent` (hors corbeille), ou null. */
function trouverSousDossier_(parent, nom) {
  if (!parent) return null;
  var it = parent.getFoldersByName(nom);
  while (it.hasNext()) {
    var d = it.next();
    if (!d.isTrashed()) return d;
  }
  return null;
}

/** Dossier d'une tâche ({ maison, lot, poste }) ; créé si `creer`, sinon null s'il manque. */
function dossierTache_(t, creer) {
  var maison = dossierTravauxMaison_(t.maison, creer);
  if (!maison) return null;
  var nomLot = Noyau.nomDossierTravaux(t.lot);
  var nomTache = Noyau.nomDossierTravaux(t.poste);
  if (creer) return sousDossier_(sousDossier_(maison, nomLot), nomTache);
  return trouverSousDossier_(trouverSousDossier_(maison, nomLot), nomTache);
}

/** La tâche existe-t-elle dans le classeur des travaux de sa maison ? Sinon : tache_inconnue. */
function verifierTache_(t) {
  var classeur = classeurTravaux_(t.maison);
  if (!classeur) throw erreur_('classeur_non_configure');
  var contexte = Noyau.contexteAjoutTravaux(lireClasseur_(classeur, false));
  var cle = Noyau.normaliser(t.lot) + '|' + Noyau.normaliser(t.poste);
  if (!contexte.taches.has(cle)) throw erreur_('tache_inconnue');
}

/** Pièces jointes d'une tâche : définition de la rubrique et fichiers (aucun dossier n'est créé). */
function piecesTache_(corps) {
  var t = Noyau.lireIdTache(corps.categorie);
  if (!t) throw erreur_('categorie_inconnue');
  var c = Noyau.categorieTache(corps.categorie);
  var dossier = dossierTache_(t, false);
  var fichiers = dossier
    ? listerDossier_(dossier.getId())
        .filter(function (f) {
          return f.mimeType !== MIME_DOSSIER && estAccepte_(c, f.name);
        })
        .map(versMedia_)
    : [];
  return {
    ok: true,
    categorie: {
      id: c.id,
      nom: c.nom,
      description: c.description,
      dossier: c.dossier,
      genre: c.genre,
      extensions: c.extensions,
      tailleMax: c.tailleMax,
      fichiers: fichiers,
    },
  };
}

/** Métadonnées Drive d'un dossier (null si ce n'est pas un dossier actif). */
function dossierDrive_(id) {
  if (typeof id !== 'string' || !MOTIF_ID_DRIVE.test(id)) return null;
  var r = drive_(
    'get',
    API_DRIVE + 'files/' + id + '?fields=' + encodeURIComponent('id,name,mimeType,parents,trashed'),
  );
  if (r.getResponseCode() !== 200) return null;
  var d = JSON.parse(r.getContentText());
  return d.mimeType === MIME_DOSSIER && !d.trashed ? d : null;
}

/** Rubrique des pièces si l'un des parents est un dossier de tâche (maison / poste / tâche). */
function rubriqueTacheDe_(parents) {
  var maisons = [propriete_('DOSSIER_TRAVAUX_ACHAT'), propriete_('DOSSIER_TRAVAUX_VENTE')].filter(String);
  if (!maisons.length) return null;
  for (var i = 0; i < parents.length; i++) {
    var tache = dossierDrive_(parents[i]);
    if (!tache) continue;
    var lots = tache.parents || [];
    for (var j = 0; j < lots.length; j++) {
      var lot = dossierDrive_(lots[j]);
      if (!lot) continue;
      var dans = (lot.parents || []).some(function (p) {
        return maisons.indexOf(p) >= 0;
      });
      if (dans)
        return Noyau.categorieTache(
          Noyau.idCategorieTache({ maison: 'achat', lot: lot.name, poste: tache.name }),
        );
    }
  }
  return null;
}

/**
 * Suit dans Drive le renommage ou le déplacement d'une tâche ou d'un poste (dossiers des pièces).
 * Sans effet si le dossier n'existe pas ; une erreur ici n'annule pas la modification du classeur.
 */
function suivreDossiersTravaux_(d) {
  try {
    var maison = dossierTravauxMaison_(d.maison, false);
    if (!maison) return;
    if (d.sorte === 'modifierLot') {
      var lot = trouverSousDossier_(maison, Noyau.nomDossierTravaux(d.lot));
      if (lot) lot.setName(Noyau.nomDossierTravaux(d.nouveauNom));
    } else if (d.sorte === 'modifierTache') {
      var dossier = dossierTache_({ maison: d.maison, lot: d.lot, poste: d.poste }, false);
      if (!dossier) return;
      if (Noyau.nomDossierTravaux(d.nouveauLot) !== Noyau.nomDossierTravaux(d.lot))
        dossier.moveTo(sousDossier_(maison, Noyau.nomDossierTravaux(d.nouveauLot)));
      dossier.setName(Noyau.nomDossierTravaux(d.nouveauPoste));
    }
    // Suppression : les pièces restent dans Drive (rien n'est mis à la corbeille).
  } catch (x) {
    // dossiers facultatifs
  }
}

/** Rubrique « medias » du diagnostic : dossiers trouvés et nombre de fichiers, sans identifiant. */
// ---------------------------------------------------------------------------
// Notes partagées entre appareils (questions du compromis…) : follhome/notes/<cle>.json
// ---------------------------------------------------------------------------

/** Dossier follhome/notes, mémorisé dans la propriété DOSSIER_NOTES (à appeler sous verrou). */
function dossierNotes_() {
  var d = ouvrirDossier_(propriete_('DOSSIER_NOTES'));
  if (d) return d;
  d = sousDossier_(sousDossier_(dossierClasseurs_(), Noyau.DOSSIER_APPLICATION), Noyau.DOSSIER_NOTES);
  PropertiesService.getScriptProperties().setProperty('DOSSIER_NOTES', d.getId());
  return d;
}

function fichierNotes_(dossier, nom) {
  var it = dossier.getFilesByName(nom);
  while (it.hasNext()) {
    var f = it.next();
    if (!f.isTrashed()) return f;
  }
  return null;
}

/**
 * Fusionne les notes envoyées par un appareil avec celles gardées dans Drive, enregistre
 * le résultat et le renvoie : chaque appareil repart ainsi de l'état commun.
 */
function notes_(corps) {
  var cle = String(corps.cle || '');
  if (!Noyau.cleNotesValide(cle)) throw erreur_('cle_inconnue');
  var recues = Noyau.normaliserNotes(corps.notes);
  if (JSON.stringify(recues).length > Noyau.TAILLE_MAX_NOTES) throw erreur_('notes_trop_grosses');

  var verrou = LockService.getScriptLock();
  if (!verrou.tryLock(10000)) throw erreur_('occupe');
  try {
    var dossier = dossierNotes_();
    var nom = cle + '.json';
    var fichier = fichierNotes_(dossier, nom);
    var gardees = Noyau.notesVides();
    if (fichier) {
      try {
        gardees = Noyau.normaliserNotes(JSON.parse(fichier.getBlob().getDataAsString()));
      } catch (x) {
        // Fichier abîmé : on le remplace par la fusion, sans perdre ce que l'appareil envoie.
      }
    }
    var fusion = Noyau.fusionnerNotes(gardees, recues);
    var texte = JSON.stringify(fusion);
    if (!fichier) dossier.createFile(nom, texte, 'application/json');
    else if (!Noyau.memesNotes(gardees, fusion)) fichier.setContent(texte);
    return { ok: true, notes: fusion };
  } finally {
    verrou.releaseLock();
  }
}

function diagnosticMedias_() {
  var r = { dossiers: {}, fichiers: {} };
  var compter = function (c, dossierId) {
    return listerDossier_(dossierId).filter(function (f) {
      return f.mimeType !== MIME_DOSSIER && estAccepte_(c, f.name);
    }).length;
  };
  try {
    var existants = dossiersExistants_();
    var memorises = {};
    Noyau.CATEGORIES_MEDIAS.forEach(function (c) {
      r.dossiers[c.id] = !!existants[c.id];
      r.fichiers[c.id] = existants[c.id] ? compter(c, existants[c.id].getId()) : 0;
      if (existants[c.id]) memorises[existants[c.id].getId()] = true;
    });
    // Rubriques génériques (sous-dossiers créés à la main), sans rien créer.
    var racine = ouvrirDossier_(propriete_(CLE_RACINE_MEDIAS));
    if (racine) {
      var sous = listerDossier_(racine.getId()).filter(function (f) {
        return f.mimeType === MIME_DOSSIER && !memorises[f.id];
      });
      Noyau.rubriquesDepuisDossiers(
        sous.map(function (f) {
          return f.name;
        }),
      ).forEach(function (c) {
        if (Noyau.categorie(c.id)) return;
        var d = sous.filter(function (f) {
          return f.name === c.id;
        })[0];
        r.dossiers[c.id] = true;
        r.fichiers[c.id] = compter(c, d.id);
      });
    }
  } catch (x) {
    r.erreur = x && x.code ? x.code : String((x && x.message) || x).slice(0, 200);
  }
  return r;
}

// ---------------------------------------------------------------------------
// Diagnostic (aucune donnée métier)
// ---------------------------------------------------------------------------

function diagnostic_() {
  var resultat = {
    ok: true,
    version: VERSION_SCRIPT,
    luLe: maintenantIso_(),
    proprietes: {
      JETON: propriete_('JETON').length >= 24,
      ID_PRINCIPAL: !!propriete_('ID_PRINCIPAL'),
      ID_TRAVAUX: !!propriete_('ID_TRAVAUX'),
      ID_TRAVAUX_VENTE: !!propriete_('ID_TRAVAUX_VENTE'),
      DOSSIER_TRAVAUX_ACHAT: !!propriete_('DOSSIER_TRAVAUX_ACHAT'),
      DOSSIER_TRAVAUX_VENTE: !!propriete_('DOSSIER_TRAVAUX_VENTE'),
      DESTINATAIRES: !!propriete_('DESTINATAIRES'),
      URL_APPLICATION: !!propriete_('URL_APPLICATION'),
      BLOQUER_REVENUS: propriete_('BLOQUER_REVENUS').toLowerCase() === 'true',
      AGENDA_ID: !!propriete_('AGENDA_ID'),
    },
    classeurs: {},
    tableaux: [],
    synthese: null,
    medias: diagnosticMedias_(),
  };

  var grilles = {};
  [
    ['principal', classeurPrincipal_],
    ['travaux', classeurTravaux_],
    ['travauxVente', classeurTravauxVente_],
  ].forEach(function (c) {
    var classeur;
    try {
      classeur = c[1]();
    } catch (x) {
      resultat.classeurs[c[0]] = { ouvert: false, erreur: String(x.message || x).slice(0, 200) };
      return;
    }
    if (!classeur) {
      resultat.classeurs[c[0]] = { ouvert: false, erreur: 'non configuré' };
      return;
    }
    var noms = classeur.getSheets().map(function (f) {
      return f.getName();
    });
    resultat.classeurs[c[0]] = { ouvert: true, fuseau: classeur.getSpreadsheetTimeZone(), onglets: noms };
    grilles[c[0]] = lireClasseur_(classeur, false);
  });

  Object.keys(Noyau.SCHEMAS).forEach(function (nom) {
    var schema = Noyau.SCHEMAS[nom];
    var onglets = grilles[schema.classeur] || {};
    var grille = Noyau.trouverOnglet(onglets, schema.onglet);
    var ligne = { tableau: nom, classeur: schema.classeur, onglet: schema.onglet, trouve: !!grille };
    if (grille) {
      var t = Noyau.lireTableau(grille, schema);
      ligne.ligneEnTetes = t ? t.ligneEnTetes : null;
      ligne.lignes = t ? t.lignes.length : 0;
      ligne.manquantes = t ? t.manquantes : null;
    }
    resultat.tableaux.push(ligne);
  });

  var synthese = grilles.principal && Noyau.trouverOnglet(grilles.principal, 'Synthèse');
  if (synthese) {
    var analyse = Noyau.analyserSynthese(synthese);
    var chiffres = {};
    Object.keys(Noyau.CHIFFRES_CLES).forEach(function (cle) {
      var trouve = analyse.filter(function (l) {
        return l.genre === 'valeur' && Noyau.CHIFFRES_CLES[cle](l.libelle);
      })[0];
      chiffres[cle] = trouve ? trouve.ligne : null;
    });
    resultat.synthese = {
      chiffresCles: chiffres,
      // Numéros des lignes masquées, pour vérifier le filtrage sans en montrer le contenu.
      lignesMasquees: analyse
        .filter(function (l) {
          return l.sensible;
        })
        .map(function (l) {
          return l.ligne;
        }),
    };
  }
  return resultat;
}

// ---------------------------------------------------------------------------
// Fonctions à lancer à la main depuis l'éditeur
// ---------------------------------------------------------------------------

/**
 * Crée un jeton aléatoire dans les propriétés du script s'il n'y en a pas encore.
 * Le jeton n'est pas affiché dans le journal : le lire dans Paramètres du projet →
 * Propriétés du script.
 */
function initialiser() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('JETON')) {
    var octets = Utilities.computeDigest(
      Utilities.DigestAlgorithm.SHA_256,
      Utilities.getUuid() + Utilities.getUuid() + new Date().getTime(),
    );
    var jeton = Utilities.base64EncodeWebSafe(octets).replace(/=+$/, '');
    props.setProperty('JETON', jeton);
    Logger.log('Jeton créé. Le copier depuis Paramètres du projet → Propriétés du script.');
  } else {
    Logger.log('Un jeton existe déjà : rien n’a été changé.');
  }
  if (!props.getProperty('BLOQUER_REVENUS')) props.setProperty('BLOQUER_REVENUS', 'false');
  Logger.log('Diagnostic : ' + JSON.stringify(diagnostic_().proprietes));
}

/** Vérifie la lecture depuis l'éditeur, sans passer par le web. */
function testerLecture() {
  var r = lire_(false);
  Logger.log(
    'Onglets lus : principal ' +
      Object.keys(r.principal).length +
      ', travaux ' +
      Object.keys(r.travaux).length +
      '. Avertissements : ' +
      JSON.stringify(r.avertissements),
  );
  var d = diagnostic_();
  d.tableaux.forEach(function (t) {
    Logger.log(
      t.onglet +
        ' : ' +
        (t.trouve ? 'en-têtes ligne ' + t.ligneEnTetes + ', ' + t.lignes + ' lignes' : 'INTROUVABLE') +
        (t.manquantes && t.manquantes.length
          ? ', colonnes manquantes : ' +
            t.manquantes
              .map(function (m) {
                return m.libelle;
              })
              .join(', ')
          : ''),
    );
  });
}

/**
 * Crée (ou retrouve) les dossiers des photos et maquettes 3D et vérifie l'accès à Drive.
 * À lancer une fois depuis l'éditeur après la mise à jour 1.4.0 : Google demande alors
 * les nouvelles autorisations (Drive, appels externes). Seuls les noms sont journalisés.
 */
function initialiserMedias() {
  rubriquesMedias_().forEach(function (r) {
    var c = r.categorie;
    var n = listerDossier_(r.dossierId).filter(function (f) {
      return f.mimeType !== MIME_DOSSIER && estAccepte_(c, f.name);
    }).length;
    Logger.log(
      'Dossier prêt : ' +
        [Noyau.DOSSIER_APPLICATION, Noyau.DOSSIER_MEDIAS, c.dossier].join('/') +
        ' (' +
        n +
        ' fichier(s) reconnu(s)).',
    );
  });
}
