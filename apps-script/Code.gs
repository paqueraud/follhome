/**
 * FollHome – script Apps Script qui sert d'API entre l'application et les deux classeurs.
 *
 * Points d'entrée (publié en « Application Web », exécuté en tant que le propriétaire,
 * accès « Tout le monde ») :
 *   GET  ?action=lire&jeton=…[&revenus=1]   → grilles des onglets utiles, filtrées
 *   GET  ?action=diagnostic&jeton=…          → onglets trouvés, en-têtes repérés, colonnes manquantes
 *   POST {action:"ecrire", jeton, tableau, cle, libelle, colonne, valeur} → écrit un champ autorisé
 *
 * Tout ce qui est privé est dans les propriétés du script (Paramètres du projet →
 * Propriétés du script), jamais dans ce fichier : JETON, ID_PRINCIPAL, ID_TRAVAUX,
 * DESTINATAIRES, URL_APPLICATION, BLOQUER_REVENUS, AGENDA_ID.
 *
 * La logique de lecture (repérage des tableaux, filtres de confidentialité, urgences)
 * est dans Noyau.gs, fichier généré à partir du code de l'application.
 */

var VERSION_SCRIPT = '1.3.1';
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
    if (corps.action === 'saisir') return saisir_(corps);
    throw erreur_('action_inconnue');
  });
}

/** Renvoie toujours du JSON, même en cas d'erreur (Apps Script ne permet pas de choisir le code HTTP). */
function repondre_(traitement) {
  var objet;
  try {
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

function classeurTravaux_() {
  var id = propriete_('ID_TRAVAUX');
  if (!id) return null;
  return SpreadsheetApp.openById(id);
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
  if (classeurTravaux) travaux = lireClasseur_(classeurTravaux, false);
  else avertissements.push('Classeur des travaux non configuré (propriété ID_TRAVAUX).');

  var reponse = {
    ok: true,
    luLe: maintenantIso_(),
    revenus: revenus,
    version: VERSION_SCRIPT,
    principal: principal,
    travaux: travaux,
    avertissements: avertissements,
    saisies: metaSaisies_(classeurPrincipal_(), principal),
  };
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
  var validation = Noyau.validerEcriture(demande);
  if (!validation.ok) throw erreur_(validation.erreur);
  demande.valeur = validation.valeur;

  var schema = Noyau.SCHEMAS[demande.tableau];
  var classeur = schema.classeur === 'travaux' ? classeurTravaux_() : classeurPrincipal_();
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
      DESTINATAIRES: !!propriete_('DESTINATAIRES'),
      URL_APPLICATION: !!propriete_('URL_APPLICATION'),
      BLOQUER_REVENUS: propriete_('BLOQUER_REVENUS').toLowerCase() === 'true',
      AGENDA_ID: !!propriete_('AGENDA_ID'),
    },
    classeurs: {},
    tableaux: [],
    synthese: null,
  };

  var grilles = {};
  [
    ['principal', classeurPrincipal_],
    ['travaux', classeurTravaux_],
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
