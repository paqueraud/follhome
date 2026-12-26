// FICHIER GÉNÉRÉ par « npm run script:noyau » à partir de src/noyau/. Ne pas modifier à la main.
// Noyau partagé avec l'application : lecture des onglets, confidentialité, dates, urgences.
var Noyau = (function(exports) {
	Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
	// src/noyau/libelles.ts
	/**
	* Met un libellé sous une forme comparable :
	* minuscules, espaces (y compris insécables) réduites à une seule,
	* apostrophes droites et typographiques confondues, guillemets retirés,
	* espaces de début et de fin retirées.
	*/
	function normaliser(texte) {
		if (texte === null || texte === void 0) return "";
		return String(texte).toLowerCase().replace(/[\u2018\u2019\u201A\u201B\u2032\u00B4`]/g, "'").replace(/[\u00AB\u00BB"\u201C\u201D\u201E\u201F\u2039\u203A]/g, " ").replace(/[\s\u00A0\u202F\u2007\u2009\u200B]+/g, " ").replace(/\(\s+/g, "(").replace(/\s+\)/g, ")").trim();
	}
	function memeLibelle(a, b) {
		return normaliser(a) === normaliser(b);
	}
	function commencePar(texte, debut) {
		return normaliser(texte).startsWith(normaliser(debut));
	}
	// src/noyau/cellules.ts
	var STATUTS = [
		"À faire",
		"En cours",
		"Fait",
		"Sans objet"
	];
	var STATUTS_TRAVAUX = [
		"À chiffrer",
		"Devis demandé",
		"Devis signé",
		"En cours",
		"Terminé",
		"Abandonné"
	];
	var ISO = /^(\d{4})-(\d{2})-(\d{2})/;
	var FR = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
	function estVide(c) {
		return c === null || c === void 0 || typeof c === "string" && c.trim() === "";
	}
	function enTexte(c) {
		if (estVide(c)) return null;
		return String(c).trim();
	}
	function enNombre(c) {
		if (estVide(c)) return null;
		if (typeof c === "number") return Number.isFinite(c) ? c : null;
		if (typeof c === "boolean") return null;
		const texte = String(c).replace(/[\s\u00A0\u202F\u20AC]/g, "");
		const pourcent = texte.endsWith("%");
		const n = Number(texte.replace("%", "").replace(",", "."));
		if (!Number.isFinite(n)) return null;
		return pourcent ? n / 100 : n;
	}
	function dateValide(a, m, j) {
		const d = new Date(Date.UTC(a, m - 1, j));
		if (d.getUTCFullYear() !== a || d.getUTCMonth() !== m - 1 || d.getUTCDate() !== j) return null;
		return `${String(a).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(j).padStart(2, "0")}`;
	}
	/** Renvoie une date aaaa-mm-jj, ou null si la cellule n'est pas une date. */
	function enDate(c) {
		if (estVide(c) || typeof c !== "string") return null;
		const t = c.trim();
		let m = ISO.exec(t);
		if (m) return dateValide(Number(m[1]), Number(m[2]), Number(m[3]));
		m = FR.exec(t);
		if (m) return dateValide(Number(m[3]), Number(m[2]), Number(m[1]));
		return null;
	}
	function depuisListe(liste, c) {
		const n = normaliser(c);
		if (!n) return null;
		return liste.find((s) => normaliser(s) === n) ?? null;
	}
	function enStatut(c) {
		return depuisListe(STATUTS, c);
	}
	function enStatutTravaux(c) {
		return depuisListe(STATUTS_TRAVAUX, c);
	}
	/** Un élément est ouvert tant qu'il n'est ni « Fait » ni « Sans objet ». Sans statut : ouvert. */
	function estOuvert(statut) {
		return statut !== "Fait" && statut !== "Sans objet";
	}
	// src/noyau/schemas.ts
	var MAISONS = ["achat", "vente"];
	function estMaison(m) {
		return m === "achat" || m === "vente";
	}
	var c = (cle, libelle, options = {}) => ({
		cle,
		libelle,
		...options
	});
	var SCHEMAS = {
		jalons: {
			classeur: "principal",
			onglet: "Jalons",
			premiere: "N°",
			cles: ["n"],
			colonneLibelle: "libelle",
			colonnes: [
				c("n", "N°", { requise: true }),
				c("date", "Date", { requise: true }),
				c("libelle", "Jalon", { requise: true }),
				c("responsable", "Responsable"),
				c("statut", "Statut", { requise: true }),
				c("alerte", "Alerte"),
				c("commentFaire", "Comment faire"),
				c("regle", "Règle ou délai à respecter"),
				c("controle", "Contrôle de cohérence")
			],
			modifiables: ["statut"]
		},
		aFaire: {
			classeur: "principal",
			onglet: "À faire",
			premiere: "N°",
			cles: ["n"],
			colonneLibelle: "libelle",
			colonnes: [
				c("n", "N°", { requise: true }),
				c("categorie", "Catégorie"),
				c("libelle", "À faire", { requise: true }),
				c("statut", "Statut", { requise: true }),
				c("dateCible", "Date cible"),
				c("alerte", "Alerte"),
				c("faitLe", "Fait le"),
				c("notes", "Notes")
			],
			modifiables: [
				"statut",
				"faitLe",
				"notes"
			]
		},
		planification: {
			classeur: "principal",
			onglet: "Planification",
			premiere: "N°",
			cles: ["n"],
			colonneLibelle: "libelle",
			colonnes: [
				c("n", "N°", { requise: true }),
				c("dateCible", "Date cible"),
				c("libelle", "À faire"),
				c("responsable", "Responsable"),
				c("statut", "Statut"),
				c("alerte", "Alerte"),
				c("avecQui", "Avec qui"),
				c("commentFaire", "Comment faire"),
				c("impact", "Impact si ce n’est pas fait à temps", { debut: true }),
				c("repere", "Repère"),
				c("decalage", "Décalage", { debut: true })
			],
			modifiables: []
		},
		vigilance: {
			classeur: "principal",
			onglet: "Points de vigilance",
			premiere: "N°",
			cles: ["n"],
			colonneLibelle: "libelle",
			colonnes: [
				c("n", "N°", { requise: true }),
				c("echeance", "Échéance", { requise: true }),
				c("libelle", "Point de vigilance", { requise: true }),
				c("statut", "Statut", { requise: true }),
				c("alerte", "Alerte"),
				c("risque", "Risque si on le rate"),
				c("parade", "Parade"),
				c("qui", "Qui")
			],
			modifiables: ["statut"]
		},
		astuces: {
			classeur: "principal",
			onglet: "Astuces",
			premiere: "N°",
			cles: ["n"],
			colonneLibelle: "libelle",
			colonnes: [
				c("n", "N°", { requise: true }),
				c("theme", "Thème"),
				c("libelle", "Astuce", { requise: true }),
				c("quand", "Quand"),
				c("gain", "Gain possible"),
				c("statut", "Statut"),
				c("commentFaire", "Comment faire concrètement"),
				c("vigilance", "Vigilance")
			],
			modifiables: ["statut"]
		},
		divers: {
			classeur: "principal",
			onglet: "Divers",
			premiere: "N°",
			cles: ["n"],
			colonneLibelle: "libelle",
			colonnes: [
				c("n", "N°", { requise: true }),
				c("theme", "Thème"),
				c("libelle", "Idée ou recommandation", { requise: true }),
				c("priorite", "Priorité"),
				c("pourquoi", "Pourquoi"),
				c("comment", "Comment s’y prendre")
			],
			modifiables: []
		},
		echeancier: {
			classeur: "principal",
			onglet: "Échéancier",
			premiere: "N°",
			cles: ["n"],
			colonneLibelle: "date",
			colonnes: [
				c("n", "N°", { requise: true }),
				c("date", "Date", { requise: true }),
				c("phase", "Phase"),
				c("totalDecaisse", "TOTAL DÉCAISSÉ DANS LE MOIS", { debut: true }),
				c("capitalRestant", "Capital restant dû", { requise: true })
			],
			modifiables: []
		},
		suiviLots: {
			classeur: "travaux",
			onglet: "Suivi",
			premiere: "Lot",
			cles: ["lot"],
			colonneLibelle: "lot",
			colonnes: [
				c("lot", "Lot", { requise: true }),
				c("enveloppe", "Enveloppe de 1re passe"),
				c("chiffrage", "Chiffrage détaillé TTC"),
				c("ecartChiffrage", "Écart (chiffrage", { debut: true }),
				c("devis", "Devis retenus TTC"),
				c("ecartDevis", "Écart (devis", { debut: true }),
				c("facture", "Facturé TTC"),
				c("paye", "Payé TTC"),
				c("postes", "Postes"),
				c("postesTermines", "Postes terminés"),
				c("avancement", "Avancement")
			],
			modifiables: []
		},
		detail: {
			classeur: "travaux",
			onglet: "Détail",
			premiere: "Lot",
			cles: ["lot", "poste"],
			colonneLibelle: "poste",
			colonnes: [
				c("lot", "Lot", { requise: true }),
				c("poste", "Poste", { requise: true }),
				c("quantite", "Qté"),
				c("unite", "Unité"),
				c("totalTtc", "Total TTC"),
				c("fournituresHt", "Fournitures HT"),
				c("mainOeuvreHt", "Main-d’œuvre HT"),
				c("heures", "Heures"),
				c("tauxHoraire", "Taux horaire HT"),
				c("puFourniture", "PU fourniture HT"),
				c("heuresParUnite", "Heures par unité"),
				c("metier", "Métier"),
				c("tva", "TVA"),
				c("hypothese", "Hypothèse"),
				c("statut", "Statut", { requise: true }),
				c("entreprise", "Entreprise", { debut: true }),
				c("devis", "Devis retenu TTC"),
				c("facture", "Facturé TTC"),
				c("paye", "Payé TTC"),
				c("datePrevue", "Date prévue"),
				c("notes", "Notes de suivi")
			],
			modifiables: [
				"statut",
				"entreprise",
				"devis",
				"facture",
				"paye",
				"datePrevue",
				"notes",
				"quantite",
				"unite",
				"puFourniture",
				"heuresParUnite",
				"metier",
				"tva",
				"hypothese"
			]
		}
	};
	/** Onglets lus mais présentés tels quels (tableaux de référence). */
	var ONGLETS_REFERENCE = [
		{
			classeur: "principal",
			onglet: "Taux actuels"
		},
		{
			classeur: "principal",
			onglet: "Frais de notaire"
		},
		{
			classeur: "principal",
			onglet: "Travaux"
		},
		{
			classeur: "principal",
			onglet: "Journal"
		},
		{
			classeur: "travaux",
			onglet: "Synthèse"
		},
		{
			classeur: "travaux",
			onglet: "Métrés"
		},
		{
			classeur: "travaux",
			onglet: "Peinture"
		},
		{
			classeur: "travaux",
			onglet: "Taux"
		},
		{
			classeur: "travaux",
			onglet: "Journal"
		}
	];
	/** Onglets jamais lus. */
	var ONGLETS_IGNORES = ["Frise"];
	/** Onglet lu seulement si l'option « revenus et charges » est active. */
	var ONGLET_CHARGES = "Charges";
	// src/noyau/tableaux.ts
	function correspond(enTete, colonne) {
		if (estVide(enTete ?? null)) return false;
		return colonne.debut ? commencePar(enTete, colonne.libelle) : memeLibelle(enTete, colonne.libelle);
	}
	function indexer(ligne, schema) {
		const colonnes = {};
		for (const col of schema.colonnes) {
			const i = ligne.findIndex((cel) => correspond(cel, col));
			if (i >= 0) colonnes[col.cle] = i;
		}
		return colonnes;
	}
	/**
	* Cherche la ligne d'en-têtes : la première ligne qui contient le libellé de la
	* première colonne et au moins un autre libellé du schéma.
	*/
	function trouverLigneEnTetes(grille, schema) {
		const premiere = schema.colonnes.find((col) => memeLibelle(col.libelle, schema.premiere));
		for (let i = 0; i < grille.length; i++) {
			const ligne = grille[i] ?? [];
			if (!ligne.some((cel) => memeLibelle(cel, schema.premiere))) continue;
			if (Object.keys(indexer(ligne, schema)).filter((cle) => cle !== premiere?.cle).length >= 1) return i;
		}
		return -1;
	}
	/** Lit un tableau. Renvoie null si la ligne d'en-têtes est introuvable. */
	function lireTableau(grille, schema) {
		const iEnTetes = trouverLigneEnTetes(grille, schema);
		if (iEnTetes < 0) return null;
		const enTetesBruts = grille[iEnTetes] ?? [];
		const colonnes = indexer(enTetesBruts, schema);
		const manquantes = schema.colonnes.filter((col) => colonnes[col.cle] === void 0).map((col) => ({
			cle: col.cle,
			libelle: col.libelle,
			requise: col.requise === true
		}));
		const indexSchema = new Set(Object.values(colonnes));
		const enTetes = enTetesBruts.map((cel) => estVide(cel) ? "" : String(cel).trim());
		const indexCles = schema.cles.map((cle) => colonnes[cle]).filter((i) => i !== void 0);
		const lignes = [];
		for (let i = iEnTetes + 1; i < grille.length; i++) {
			const brut = grille[i] ?? [];
			if (indexCles.length === 0 || indexCles.every((k) => estVide(brut[k] ?? null))) break;
			const valeurs = {};
			for (const [cle, k] of Object.entries(colonnes)) valeurs[cle] = brut[k] ?? null;
			const autres = {};
			enTetes.forEach((libelle, k) => {
				if (libelle && !indexSchema.has(k)) autres[libelle] = brut[k] ?? null;
			});
			lignes.push({
				ligne: i + 1,
				valeurs,
				autres
			});
		}
		return {
			onglet: schema.onglet,
			ligneEnTetes: iEnTetes + 1,
			colonnes,
			enTetes,
			manquantes,
			lignes
		};
	}
	/** Cherche une ligne d'un tableau par ses clés (comparaison normalisée). */
	function trouverLigne(tableau, cles) {
		return tableau.lignes.find((l) => Object.entries(cles).every(([cle, v]) => normaliser(l.valeurs[cle]) === normaliser(v)));
	}
	// src/noyau/synthese.ts
	var TITRE_REPERE = "TABLEAU DE BORD";
	/** Libellés du bloc 3 qui révèlent les revenus (comparés en début de libellé). */
	var LIBELLES_REVENUS = [
		"Revenus mensuels retenus",
		"Mensualité maximale",
		"Reste à vivre",
		"Écart avec le reste à vivre théorique",
		"Solde après charges courantes"
	];
	/** Sous-bloc des données d'entrée entièrement sensible. */
	var SOUS_BLOC_REVENUS = "Revenus et charges";
	/**
	* Mots qui signalent qu'un sous-titre ouvre un sous-bloc non sensible, et donc
	* referme le sous-bloc « Revenus et charges ». Sans un tel sous-titre, la zone
	* sensible court jusqu'au bloc en majuscules suivant (par prudence).
	*/
	var MOTS_SOUS_BLOC_NON_SENSIBLE = [
		"prêt",
		"pret",
		"crédit",
		"credit",
		"taux",
		"apport",
		"projet",
		"achat",
		"vente",
		"relais",
		"notaire",
		"assurance",
		"durée",
		"frais",
		"bien",
		"travaux"
	];
	/** Titre de bloc : écrit en majuscules, ou numéroté (« 3. SYNTHÈSE – le crédit passe-t-il ? »). */
	function estTitreBloc(texte) {
		if (/^\d+\.\s/.test(texte)) return true;
		return /\p{L}/u.test(texte) && texte === texte.toUpperCase();
	}
	/** Colonne des libellés : celle qui contient « TABLEAU DE BORD », sinon la première. */
	function colonneLibelles(grille) {
		for (const ligne of grille) {
			const i = ligne.findIndex((cel) => memeLibelle(cel, TITRE_REPERE));
			if (i >= 0) return i;
		}
		return 0;
	}
	function analyserSynthese(grille) {
		const col = colonneLibelles(grille);
		const resultat = [];
		let bloc = null;
		let sousBloc = null;
		let zoneRevenus = false;
		grille.forEach((brut, i) => {
			const cellules = brut.slice(col);
			const libelleCel = cellules[0] ?? null;
			if (cellules.every((cel) => estVide(cel))) return;
			const libelle = estVide(libelleCel) ? "" : String(libelleCel).trim();
			const valeursVides = cellules.slice(1).every((cel) => estVide(cel));
			let genre = "valeur";
			if (libelle && valeursVides) {
				if (estTitreBloc(libelle)) {
					genre = "titre";
					bloc = libelle;
					sousBloc = null;
					zoneRevenus = false;
				} else {
					genre = "sousTitre";
					const n = normaliser(libelle);
					if (commencePar(libelle, "Revenus et charges")) zoneRevenus = true;
					else if (zoneRevenus && MOTS_SOUS_BLOC_NON_SENSIBLE.some((m) => n.includes(m))) zoneRevenus = false;
					sousBloc = libelle;
				}
			}
			const sensible = genre !== "titre" && (zoneRevenus || LIBELLES_REVENUS.some((l) => commencePar(libelle, l)));
			resultat.push({
				ligne: i + 1,
				genre,
				bloc,
				sousBloc,
				libelle,
				b: cellules[1] ?? null,
				c: cellules[2] ?? null,
				d: cellules[3] ?? null,
				cellules,
				sensible
			});
		});
		return resultat;
	}
	/** Les chiffres clés du bloc « TABLEAU DE BORD », repérés par leur libellé. */
	var CHIFFRES_CLES = {
		creditPendantRelais: (l) => commencePar(l, "Le crédit passe-t-il pendant le relais"),
		creditApresVente: (l) => commencePar(l, "Le crédit passe-t-il après la vente"),
		tauxEndettementRelais: (l) => commencePar(l, "Taux d’endettement pendant le relais"),
		mensualiteRelais: (l) => commencePar(l, "Mensualité payée pendant le prêt relais"),
		mensualiteApresVente: (l) => commencePar(l, "Nouvelle mensualité après la vente"),
		coutRelais: (l) => memeLibelle(l, "Coût total du prêt relais"),
		coutCredit: (l) => memeLibelle(l, "Coût total du crédit"),
		venteVisee: (l) => commencePar(l, "Vente") && normaliser(l).includes("visée (fin du relais)"),
		derniereEcheance: (l) => commencePar(l, "Dernière échéance du prêt classique")
	};
	// src/noyau/confidentialite.ts
	/** Retire de « Synthèse » les lignes sensibles (remplacées par des lignes vides pour garder les numéros). */
	function filtrerSynthese(grille) {
		const sensibles = new Set(analyserSynthese(grille).filter((l) => l.sensible).map((l) => l.ligne - 1));
		return {
			grille: grille.map((ligne, i) => sensibles.has(i) ? ligne.map(() => null) : ligne),
			retirees: sensibles.size
		};
	}
	/**
	* Dans « Échéancier » : vide les colonnes dont l'en-tête commence par « Solde »,
	* et les lignes de totaux au-dessus des en-têtes (elles peuvent contenir des soldes).
	*/
	function filtrerEcheancier(grille) {
		const iEnTetes = trouverLigneEnTetes(grille, SCHEMAS.echeancier);
		if (iEnTetes < 0) return {
			grille: [],
			retirees: grille.length
		};
		const enTetes = grille[iEnTetes] ?? [];
		const colonnesSolde = /* @__PURE__ */ new Set();
		enTetes.forEach((cel, k) => {
			if (commencePar(cel, "Solde")) colonnesSolde.add(k);
		});
		return {
			grille: grille.map((ligne, i) => {
				if (i < iEnTetes) return ligne.map(() => null);
				return ligne.map((cel, k) => colonnesSolde.has(k) ? i === iEnTetes ? cel : null : cel);
			}),
			retirees: colonnesSolde.size
		};
	}
	// src/noyau/analyse.ts
	/** Cherche un onglet par son nom, comparé après normalisation. */
	function trouverOnglet(onglets, nom) {
		const cle = Object.keys(onglets).find((k) => memeLibelle(k, nom));
		return cle === void 0 ? null : onglets[cle] ?? null;
	}
	/** Numéro « N° » sous forme de texte stable (12 et « 12 » donnent « 12 »). */
	function enNumero(c) {
		const n = enNombre(c ?? null);
		if (n !== null && typeof c === "number") return String(n);
		return enTexte(c ?? null) ?? "";
	}
	function texteStatut(c) {
		return enTexte(c ?? null);
	}
	/** Lit un tableau décrit par son schéma, en consignant les problèmes. */
	function lireTableauNomme(reponse, nom, avertissements) {
		return lireTableauDans(reponse[SCHEMAS[nom].classeur], nom, avertissements);
	}
	/** Comme lireTableauNomme, dans des onglets donnés ; `prefixe` précise l'onglet des avertissements. */
	function lireTableauDans(onglets, nom, avertissements, prefixe = "") {
		const schema = SCHEMAS[nom];
		const nomOnglet = prefixe + schema.onglet;
		const grille = trouverOnglet(onglets, schema.onglet);
		if (!grille) {
			avertissements.push({
				onglet: nomOnglet,
				message: "Onglet introuvable.",
				gravite: "erreur"
			});
			return null;
		}
		const tableau = lireTableau(grille, schema);
		if (!tableau) {
			avertissements.push({
				onglet: nomOnglet,
				message: `Ligne d’en-têtes introuvable (première colonne « ${schema.premiere} » attendue).`,
				gravite: "erreur"
			});
			return null;
		}
		for (const m of tableau.manquantes) avertissements.push({
			onglet: nomOnglet,
			message: `Colonne « ${m.libelle} » introuvable.`,
			gravite: m.requise ? "erreur" : "info"
		});
		return tableau;
	}
	var v = (l, cle) => l.valeurs[cle] ?? null;
	var texte$2 = (l, cle) => enTexte(v(l, cle));
	var nombre$2 = (l, cle) => enNombre(v(l, cle));
	var date = (l, cle) => enDate(v(l, cle));
	/** Un contrôle de cohérence vide ou « OK » n'est pas un avertissement. */
	function avertissementCoherence(c) {
		const t = enTexte(c);
		if (t === null || memeLibelle(t, "OK")) return null;
		return t;
	}
	function lireJalons(t) {
		if (!t) return [];
		return t.lignes.map((l) => ({
			n: enNumero(v(l, "n")),
			ligne: l.ligne,
			date: date(l, "date"),
			libelle: texte$2(l, "libelle") ?? "",
			responsable: texte$2(l, "responsable"),
			statut: enStatut(v(l, "statut")),
			statutBrut: texteStatut(v(l, "statut")),
			alerte: texte$2(l, "alerte"),
			commentFaire: texte$2(l, "commentFaire"),
			regle: texte$2(l, "regle"),
			avertissement: avertissementCoherence(v(l, "controle"))
		}));
	}
	function lireDemarches(aFaire, planif) {
		if (!aFaire) return [];
		const fiches = /* @__PURE__ */ new Map();
		for (const l of planif?.lignes ?? []) fiches.set(enNumero(v(l, "n")), l);
		return aFaire.lignes.map((l) => {
			const n = enNumero(v(l, "n"));
			const p = fiches.get(n);
			return {
				n,
				ligne: l.ligne,
				categorie: texte$2(l, "categorie"),
				libelle: texte$2(l, "libelle") ?? "",
				statut: enStatut(v(l, "statut")),
				statutBrut: texteStatut(v(l, "statut")),
				dateCible: date(l, "dateCible") ?? (p ? date(p, "dateCible") : null),
				alerte: texte$2(l, "alerte"),
				faitLe: date(l, "faitLe"),
				notes: texte$2(l, "notes"),
				responsable: p ? texte$2(p, "responsable") : null,
				avecQui: p ? texte$2(p, "avecQui") : null,
				commentFaire: p ? texte$2(p, "commentFaire") : null,
				impact: p ? texte$2(p, "impact") : null,
				repere: p ? texte$2(p, "repere") : null,
				decalage: p ? nombre$2(p, "decalage") : null
			};
		});
	}
	function lireVigilance(t) {
		if (!t) return [];
		return t.lignes.map((l) => ({
			n: enNumero(v(l, "n")),
			ligne: l.ligne,
			echeance: date(l, "echeance"),
			libelle: texte$2(l, "libelle") ?? "",
			statut: enStatut(v(l, "statut")),
			statutBrut: texteStatut(v(l, "statut")),
			alerte: texte$2(l, "alerte"),
			risque: texte$2(l, "risque"),
			parade: texte$2(l, "parade"),
			qui: texte$2(l, "qui")
		}));
	}
	function lireAstuces(t) {
		if (!t) return [];
		return t.lignes.map((l) => ({
			n: enNumero(v(l, "n")),
			ligne: l.ligne,
			theme: texte$2(l, "theme"),
			libelle: texte$2(l, "libelle") ?? "",
			quand: texte$2(l, "quand"),
			gain: texte$2(l, "gain"),
			statut: enStatut(v(l, "statut")),
			statutBrut: texteStatut(v(l, "statut")),
			commentFaire: texte$2(l, "commentFaire"),
			vigilance: texte$2(l, "vigilance")
		}));
	}
	function lireIdees(t) {
		if (!t) return [];
		return t.lignes.map((l) => ({
			n: enNumero(v(l, "n")),
			ligne: l.ligne,
			theme: texte$2(l, "theme"),
			libelle: texte$2(l, "libelle") ?? "",
			priorite: texte$2(l, "priorite"),
			pourquoi: texte$2(l, "pourquoi"),
			comment: texte$2(l, "comment")
		}));
	}
	function lireEcheancier(t) {
		if (!t) return [];
		return t.lignes.filter((l) => date(l, "date") !== null || nombre$2(l, "capitalRestant") !== null).map((l) => ({
			n: enNumero(v(l, "n")),
			date: date(l, "date"),
			phase: texte$2(l, "phase"),
			totalDecaisse: nombre$2(l, "totalDecaisse"),
			capitalRestant: nombre$2(l, "capitalRestant"),
			detail: l.autres
		}));
	}
	function genreLot(lot) {
		const n = normaliser(lot);
		if (n.startsWith("total")) return "total";
		if (n.startsWith("aléas") || n.startsWith("aleas")) return "aleas";
		if (n.includes("option")) return "option";
		return "lot";
	}
	function lireLots(t) {
		if (!t) return [];
		return t.lignes.map((l) => {
			const lot = texte$2(l, "lot") ?? "";
			return {
				ligne: l.ligne,
				lot,
				genre: genreLot(lot),
				enveloppe: nombre$2(l, "enveloppe"),
				chiffrage: nombre$2(l, "chiffrage"),
				ecartChiffrage: nombre$2(l, "ecartChiffrage"),
				devis: nombre$2(l, "devis"),
				ecartDevis: nombre$2(l, "ecartDevis"),
				facture: nombre$2(l, "facture"),
				paye: nombre$2(l, "paye"),
				postes: nombre$2(l, "postes"),
				postesTermines: nombre$2(l, "postesTermines"),
				avancement: nombre$2(l, "avancement")
			};
		});
	}
	var CHIFFRAGE_DETAIL = [
		"fournituresHt",
		"mainOeuvreHt",
		"heures",
		"tauxHoraire",
		"puFourniture",
		"heuresParUnite",
		"tva"
	];
	function lirePostes(t) {
		if (!t) return [];
		return t.lignes.map((l) => {
			const chiffrage = {};
			for (const cle of CHIFFRAGE_DETAIL) {
				const col = SCHEMAS.detail.colonnes.find((c) => c.cle === cle);
				if (col && !estVide(v(l, cle))) chiffrage[col.libelle] = v(l, cle);
			}
			return {
				ligne: l.ligne,
				lot: texte$2(l, "lot") ?? "",
				poste: texte$2(l, "poste") ?? "",
				quantite: nombre$2(l, "quantite"),
				unite: texte$2(l, "unite"),
				totalTtc: nombre$2(l, "totalTtc"),
				metier: texte$2(l, "metier"),
				puFourniture: nombre$2(l, "puFourniture"),
				heuresParUnite: nombre$2(l, "heuresParUnite"),
				tva: nombre$2(l, "tva"),
				hypothese: texte$2(l, "hypothese"),
				statut: enStatutTravaux(v(l, "statut")),
				statutBrut: texteStatut(v(l, "statut")),
				entreprise: texte$2(l, "entreprise"),
				devis: nombre$2(l, "devis"),
				facture: nombre$2(l, "facture"),
				paye: nombre$2(l, "paye"),
				datePrevue: date(l, "datePrevue"),
				notes: texte$2(l, "notes"),
				chiffrage
			};
		});
	}
	function ligneVide(ligne) {
		return !ligne || ligne.every((c) => estVide(c));
	}
	/**
	* Lit un bloc « titre puis lignes libellé / valeur » jusqu'à la première ligne vide.
	* Le libellé est la cellule de texte la plus « littéraire » ; la valeur est la première
	* autre cellule non vide. Aucune colonne n'est supposée.
	*/
	function lireBlocLibelleValeur(grille, titre) {
		const iTitre = grille.findIndex((ligne) => ligne.some((c) => commencePar(c, titre)));
		if (iTitre < 0) return null;
		const reperes = [];
		for (let i = iTitre + 1; i < grille.length; i++) {
			const ligne = grille[i];
			if (ligneVide(ligne)) break;
			const cellules = (ligne ?? []).filter((c) => !estVide(c));
			if (cellules.some((c) => memeLibelle(c, "N°"))) break;
			const lettres = (c) => (String(c).match(/\p{L}/gu) ?? []).length;
			const libelleCel = cellules.filter((c) => typeof c === "string" && enDate(c) === null && lettres(c) > 0).reduce((meilleur, c) => meilleur === void 0 || lettres(c) > lettres(meilleur) ? c : meilleur, void 0);
			if (libelleCel === void 0) continue;
			const valeur = cellules.find((c) => c !== libelleCel) ?? null;
			reperes.push({
				libelle: String(libelleCel).trim(),
				valeur,
				date: enDate(valeur)
			});
		}
		return reperes;
	}
	/** Liste « À CHIFFRER EN PLUS » : premières cellules de texte jusqu'à une ligne vide. */
	function lireListe(grille, titre) {
		const iTitre = grille.findIndex((ligne) => ligne.some((c) => commencePar(c, titre)));
		if (iTitre < 0) return [];
		const liste = [];
		for (let i = iTitre + 1; i < grille.length; i++) {
			const ligne = grille[i];
			if (ligneVide(ligne)) break;
			const t = (ligne ?? []).map((c) => enTexte(c)).filter((c) => c !== null);
			if (t.length) liste.push(t.join(" – "));
		}
		return liste;
	}
	function tableReference(classeur, onglet, grille) {
		const lignes = grille.filter((l) => !ligneVide(l));
		let largeur = 0;
		for (const l of lignes) for (let k = l.length - 1; k >= 0; k--) if (!estVide(l[k] ?? null)) {
			largeur = Math.max(largeur, k + 1);
			break;
		}
		return {
			classeur,
			onglet,
			lignes: lignes.map((l) => l.slice(0, largeur))
		};
	}
	function lireChiffres(synthese) {
		const chiffres = {};
		const candidats = [...synthese.filter((l) => l.genre === "valeur" && memeLibelle(l.bloc, "TABLEAU DE BORD")), ...synthese.filter((l) => l.genre === "valeur")];
		for (const [cle, test] of Object.entries(CHIFFRES_CLES)) {
			const l = candidats.find((x) => test(x.libelle));
			if (l) chiffres[cle] = {
				libelle: l.libelle,
				b: l.b,
				c: l.c
			};
		}
		return chiffres;
	}
	/** Nom affiché d'une maison : titre de son classeur, sinon un nom générique. */
	function nomMaison(reponse, maison) {
		const nom = reponse.nomsTravaux?.[maison]?.trim();
		if (nom) return nom;
		return maison === "achat" ? "Maison achetée" : "Maison vendue";
	}
	/** Nom de maison tiré du titre d'un classeur : « X – suivi des travaux » → « X ». */
	function nomDepuisTitre(titre) {
		return titre.replace(/\s*[–—-]\s*suivi des travaux.*$/i, "").trim();
	}
	/** Première colonne de l'onglet « Taux » (métiers), sous l'en-tête « Métier ». */
	function lireMetiers(onglets) {
		const grille = trouverOnglet(onglets, "Taux") ?? [];
		const i = grille.findIndex((l) => memeLibelle(l[0] ?? null, "Métier"));
		if (i < 0) return [];
		const metiers = [];
		for (const l of grille.slice(i + 1)) {
			const t = enTexte(l[0] ?? null);
			if (!t) break;
			if (!metiers.includes(t)) metiers.push(t);
		}
		return metiers;
	}
	/** Travaux d'une maison, à partir des onglets de son classeur. */
	function construireTravaux(onglets, maison, nom, avertissements) {
		const prefixe = maison === "vente" ? `${nom} : ` : "";
		const grilleSuivi = trouverOnglet(onglets, "Suivi");
		return {
			maison,
			nom,
			resume: grilleSuivi && lireBlocLibelleValeur(grilleSuivi, "EN RÉSUMÉ") || [],
			lots: lireLots(lireTableauDans(onglets, "suiviLots", avertissements, prefixe)),
			aChiffrer: grilleSuivi ? lireListe(grilleSuivi, "À CHIFFRER EN PLUS") : [],
			postes: lirePostes(lireTableauDans(onglets, "detail", avertissements, prefixe)),
			metiers: lireMetiers(onglets)
		};
	}
	function construireModele(reponse) {
		const avertissements = reponse.avertissements.map((message) => ({
			onglet: "",
			message,
			gravite: "info"
		}));
		const lire = (nom) => lireTableauNomme(reponse, nom, avertissements);
		const grilleSynthese = trouverOnglet(reponse.principal, "Synthèse");
		if (!grilleSynthese) avertissements.push({
			onglet: "Synthèse",
			message: "Onglet introuvable.",
			gravite: "erreur"
		});
		const synthese = grilleSynthese ? analyserSynthese(grilleSynthese).filter((l) => reponse.revenus || !l.sensible) : [];
		const chiffres = lireChiffres(synthese);
		if (grilleSynthese) {
			for (const cle of Object.keys(CHIFFRES_CLES)) if (!chiffres[cle]) avertissements.push({
				onglet: "Synthèse",
				message: `Chiffre clé introuvable : ${cle}.`,
				gravite: "info"
			});
		}
		const grilleJalons = trouverOnglet(reponse.principal, "Jalons");
		const hypotheses = grilleJalons ? lireBlocLibelleValeur(grilleJalons, "HYPOTHÈSES DE CALENDRIER") : null;
		const datesCles = grilleJalons ? lireBlocLibelleValeur(grilleJalons, "DATES CLÉS CALCULÉES") : null;
		if (grilleJalons && hypotheses === null) avertissements.push({
			onglet: "Jalons",
			message: "Bloc « HYPOTHÈSES DE CALENDRIER » introuvable.",
			gravite: "info"
		});
		if (grilleJalons && datesCles === null) avertissements.push({
			onglet: "Jalons",
			message: "Bloc « DATES CLÉS CALCULÉES » introuvable.",
			gravite: "info"
		});
		const references = ONGLETS_REFERENCE.flatMap(({ classeur, onglet }) => {
			const g = trouverOnglet(reponse[classeur], onglet);
			return g ? [tableReference(classeur, onglet, g)] : [];
		});
		const grilleCharges = reponse.revenus ? trouverOnglet(reponse.principal, ONGLET_CHARGES) : null;
		return {
			luLe: reponse.luLe,
			revenus: reponse.revenus,
			chiffres,
			synthese,
			hypotheses: hypotheses ?? [],
			datesCles: (datesCles ?? []).filter((r) => r.date !== null),
			jalons: lireJalons(lire("jalons")),
			demarches: lireDemarches(lire("aFaire"), lire("planification")),
			vigilance: lireVigilance(lire("vigilance")),
			astuces: lireAstuces(lire("astuces")),
			idees: lireIdees(lire("divers")),
			echeancier: lireEcheancier(lire("echeancier")),
			travaux: construireTravaux(reponse.travaux, "achat", nomMaison(reponse, "achat"), avertissements),
			travauxVente: reponse.travauxVente ? construireTravaux(reponse.travauxVente, "vente", nomMaison(reponse, "vente"), avertissements) : null,
			references,
			charges: grilleCharges ? tableReference("principal", ONGLET_CHARGES, grilleCharges) : null,
			avertissements
		};
	}
	// src/noyau/dates.ts
	var JOUR_MS = 864e5;
	/** Nombre de jours depuis le 01/01/1970 (UTC), pour une date aaaa-mm-jj. */
	function versJour(iso) {
		const [a, m, j] = iso.split("-").map(Number);
		return Math.round(Date.UTC(a ?? 1970, (m ?? 1) - 1, j ?? 1) / JOUR_MS);
	}
	function depuisJour(jour) {
		const d = /* @__PURE__ */ new Date(jour * JOUR_MS);
		return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
	}
	function ajouterJours(iso, n) {
		return depuisJour(versJour(iso) + n);
	}
	/** b − a, en jours entiers. */
	function ecartJours(a, b) {
		return versJour(b) - versJour(a);
	}
	/** 0 = dimanche … 6 = samedi. */
	function jourSemaine(iso) {
		return ((versJour(iso) + 4) % 7 + 7) % 7;
	}
	/** Dimanche de Pâques (algorithme de Meeus, calendrier grégorien). */
	function paques(annee) {
		const a = annee % 19;
		const b = Math.floor(annee / 100);
		const c = annee % 100;
		const d = Math.floor(b / 4);
		const e = b % 4;
		const f = Math.floor((b + 8) / 25);
		const g = Math.floor((b - f + 1) / 3);
		const h = (19 * a + b - d - g + 15) % 30;
		const i = Math.floor(c / 4);
		const k = c % 4;
		const l = (32 + 2 * e + 2 * i - h - k) % 7;
		const m = Math.floor((a + 11 * h + 22 * l) / 451);
		const mois = Math.floor((h + l - 7 * m + 114) / 31);
		const jour = (h + l - 7 * m + 114) % 31 + 1;
		return `${annee}-${String(mois).padStart(2, "0")}-${String(jour).padStart(2, "0")}`;
	}
	var cacheFeries = /* @__PURE__ */ new Map();
	/** Jours fériés français (métropole) d'une année, avec leur nom. */
	function joursFeries(annee) {
		const enCache = cacheFeries.get(annee);
		if (enCache) return enCache;
		const p = paques(annee);
		const f = (mmjj) => `${annee}-${mmjj}`;
		const feries = /* @__PURE__ */ new Map([
			[f("01-01"), "Jour de l’an"],
			[ajouterJours(p, 1), "Lundi de Pâques"],
			[f("05-01"), "Fête du travail"],
			[f("05-08"), "Victoire 1945"],
			[ajouterJours(p, 39), "Ascension"],
			[ajouterJours(p, 50), "Lundi de Pentecôte"],
			[f("07-14"), "Fête nationale"],
			[f("08-15"), "Assomption"],
			[f("11-01"), "Toussaint"],
			[f("11-11"), "Armistice 1918"],
			[f("12-25"), "Noël"]
		]);
		cacheFeries.set(annee, feries);
		return feries;
	}
	function nomFerie(iso) {
		return joursFeries(Number(iso.slice(0, 4))).get(iso) ?? null;
	}
	function estOuvre(iso) {
		const js = jourSemaine(iso);
		return js !== 0 && js !== 6 && nomFerie(iso) === null;
	}
	/** La date elle-même si elle est ouvrée, sinon le dernier jour ouvré qui la précède. */
	function dernierJourOuvre(iso) {
		let d = iso;
		while (!estOuvre(d)) d = ajouterJours(d, -1);
		return d;
	}
	/** Pourquoi une date n'est pas ouvrée : « samedi », « dimanche » ou le nom du jour férié. */
	function raisonNonOuvre(iso) {
		const ferie = nomFerie(iso);
		if (ferie) return ferie;
		const js = jourSemaine(iso);
		if (js === 6) return "samedi";
		if (js === 0) return "dimanche";
		return null;
	}
	// src/noyau/urgences.ts
	var ORDRE_TYPE = {
		jalon: 0,
		vigilance: 1,
		demarche: 2
	};
	function niveauPourEcart(ecart) {
		if (ecart < 0) return "retard";
		if (ecart <= 7) return "critique";
		if (ecart <= 15) return "proche";
		if (ecart <= 30) return "avenir";
		return "plusTard";
	}
	function depuisJalon(j) {
		return {
			type: "jalon",
			n: j.n,
			libelle: j.libelle,
			date: j.date,
			statut: j.statut,
			qui: j.responsable,
			commentFaire: j.commentFaire,
			avertissement: j.avertissement
		};
	}
	function depuisDemarche(d) {
		return {
			type: "demarche",
			n: d.n,
			libelle: d.libelle,
			date: d.dateCible,
			statut: d.statut,
			qui: d.responsable,
			commentFaire: d.commentFaire,
			avertissement: null
		};
	}
	function depuisVigilance(p) {
		return {
			type: "vigilance",
			n: p.n,
			libelle: p.libelle,
			date: p.echeance,
			statut: p.statut,
			qui: p.qui,
			commentFaire: p.parade,
			avertissement: null
		};
	}
	/** Tous les éléments suivis du modèle : jalons, points de vigilance, démarches. */
	function elementsSuivis(m) {
		return [
			...m.jalons.map(depuisJalon),
			...m.vigilance.map(depuisVigilance),
			...m.demarches.map(depuisDemarche)
		];
	}
	/** Calcule l'échéance d'un élément daté ; null s'il n'a pas de date. */
	function calculerEcheance(e, aujourdhui) {
		if (!e.date) return null;
		const dateAction = dernierJourOuvre(e.date);
		const ecart = ecartJours(aujourdhui, dateAction);
		return {
			...e,
			date: e.date,
			dateAction,
			decalage: raisonNonOuvre(e.date),
			ecart,
			niveau: niveauPourEcart(ecart)
		};
	}
	function comparerEcheances(a, b) {
		return a.dateAction.localeCompare(b.dateAction) || ORDRE_TYPE[a.type] - ORDRE_TYPE[b.type] || a.n.localeCompare(b.n, "fr", { numeric: true });
	}
	/** Échéances de tous les éléments ouverts et datés, triées. */
	function echeancesOuvertes(elements, aujourdhui) {
		return elements.filter((e) => estOuvert(e.statut)).map((e) => calculerEcheance(e, aujourdhui)).filter((e) => e !== null).sort(comparerEcheances);
	}
	/**
	* Échéances critiques : éléments ouverts en retard ou à `horizon` jours au plus,
	* plus les jalons ouverts qui portent un avertissement de cohérence, quel que soit leur écart.
	* Tri : par date d'action croissante (les retards viennent donc d'abord, du plus ancien),
	* puis jalons, points de vigilance, démarches.
	*/
	function echeancesCritiques(elements, aujourdhui, horizon = 30) {
		return echeancesOuvertes(elements, aujourdhui).filter((e) => e.ecart <= horizon || e.avertissement !== null);
	}
	/** Éléments ouverts sans date : listés à part. */
	function elementsSansDate(elements) {
		return elements.filter((e) => estOuvert(e.statut) && !e.date);
	}
	/**
	* Prochaine étape : le plus ancien jalon ouvert en retard s'il y en a,
	* sinon le jalon ouvert à venir le plus proche.
	*/
	function prochaineEtape(jalons, aujourdhui) {
		return echeancesOuvertes(jalons.map(depuisJalon), aujourdhui)[0] ?? null;
	}
	/** Part des éléments « Fait », « Sans objet » exclu du dénominateur. */
	function avancement(statuts) {
		const comptes = statuts.filter((s) => s !== "Sans objet");
		const fermes = comptes.filter((s) => s === "Fait").length;
		return {
			fermes,
			total: comptes.length,
			part: comptes.length ? fermes / comptes.length : null
		};
	}
	var REGLES_RAPPEL_DEFAUT = {
		seuils: [
			14,
			7,
			3,
			1,
			0
		],
		seuilAvertissement: 21
	};
	function groupeRappel(ecart) {
		if (ecart < 0) return "retard";
		if (ecart <= 1) return "imminent";
		if (ecart <= 7) return "semaine";
		if (ecart <= 14) return "quinzaine";
		return "anticipation";
	}
	/** Éléments à rappeler aujourd'hui : écart égal à un seuil, ou retard (chaque jour). */
	function rappelsDuJour(elements, aujourdhui, regles = REGLES_RAPPEL_DEFAUT) {
		return echeancesOuvertes(elements, aujourdhui).filter((e) => e.ecart < 0 || regles.seuils.includes(e.ecart) || e.avertissement !== null && e.ecart === regles.seuilAvertissement);
	}
	// src/noyau/ecriture.ts
	var LONGUEUR_TEXTE_MAX$2 = 2e3;
	var COLONNES_DATE = /* @__PURE__ */ new Set(["faitLe", "datePrevue"]);
	var COLONNES_MONTANT = /* @__PURE__ */ new Set([
		"devis",
		"facture",
		"paye",
		"puFourniture"
	]);
	/** Nombres positifs sans arrondi au centime. */
	var COLONNES_NOMBRE = /* @__PURE__ */ new Set(["quantite", "heuresParUnite"]);
	/** Onglets d'une réponse « lire » pour un classeur et une maison (null si absents). */
	function ongletsDe(reponse, classeur, maison = "achat") {
		if (classeur === "principal") return reponse.principal;
		return maison === "vente" ? reponse.travauxVente ?? null : reponse.travaux;
	}
	function estTableauConnu(t) {
		return typeof t === "string" && Object.prototype.hasOwnProperty.call(SCHEMAS, t);
	}
	/** Vérifie qu'une écriture est autorisée et normalise sa valeur. */
	function validerEcriture(d) {
		if (!estTableauConnu(d.tableau)) return {
			ok: false,
			erreur: "tableau_interdit"
		};
		const schema = SCHEMAS[d.tableau];
		if (typeof d.colonne !== "string" || !schema.modifiables.includes(d.colonne)) return {
			ok: false,
			erreur: "colonne_interdite"
		};
		if (!d.cle || typeof d.cle !== "object" || schema.cles.some((k) => estVide(d.cle?.[k] ?? null))) return {
			ok: false,
			erreur: "cle_manquante"
		};
		if (typeof d.libelle !== "string") return {
			ok: false,
			erreur: "libelle_manquant"
		};
		if (d.maison !== void 0 && (!estMaison(d.maison) || schema.classeur !== "travaux")) return {
			ok: false,
			erreur: "maison_invalide"
		};
		const v = d.valeur ?? null;
		if (d.colonne === "statut") {
			const s = d.tableau === "detail" ? enStatutTravaux(v) : enStatut(v);
			return s ? {
				ok: true,
				valeur: s
			} : {
				ok: false,
				erreur: "statut_invalide"
			};
		}
		if (estVide(v)) return {
			ok: true,
			valeur: null
		};
		if (COLONNES_DATE.has(d.colonne)) {
			const date = enDate(v);
			return date ? {
				ok: true,
				valeur: date
			} : {
				ok: false,
				erreur: "date_invalide"
			};
		}
		if (COLONNES_MONTANT.has(d.colonne)) {
			const n = enNombre(v);
			return n !== null && n >= 0 && n < 1e9 ? {
				ok: true,
				valeur: Math.round(n * 100) / 100
			} : {
				ok: false,
				erreur: "montant_invalide"
			};
		}
		if (COLONNES_NOMBRE.has(d.colonne)) {
			const n = enNombre(v);
			return n !== null && n >= 0 && n < 1e7 ? {
				ok: true,
				valeur: Math.round(n * 1e3) / 1e3
			} : {
				ok: false,
				erreur: "nombre_invalide"
			};
		}
		if (d.colonne === "tva") {
			const n = enTva(v);
			return n !== null ? {
				ok: true,
				valeur: n
			} : {
				ok: false,
				erreur: "tva_invalide"
			};
		}
		return {
			ok: true,
			valeur: String(v).slice(0, LONGUEUR_TEXTE_MAX$2)
		};
	}
	/** Taux de TVA en fraction : 0,1, « 10 », « 10 % » et « 5,5 % » sont acceptés. */
	function enTva(v) {
		const n = enNombre(typeof v === "string" ? v.replace("%", "").trim() : v);
		if (n === null || n < 0) return null;
		const fraction = n > 1 ? n / 100 : n;
		return fraction <= .3 ? Math.round(fraction * 1e4) / 1e4 : null;
	}
	/**
	* Écritures à faire réellement pour une demande, règles métier comprises :
	* passer une démarche à « Fait » renseigne « Fait le » avec la date du jour,
	* la repasser à un autre statut vide « Fait le ».
	*/
	function ecrituresDerivees(d, aujourdhui) {
		const liste = [d];
		if (d.tableau === "aFaire" && d.colonne === "statut") liste.push({
			...d,
			colonne: "faitLe",
			valeur: d.valeur === "Fait" ? aujourdhui : null
		});
		return liste;
	}
	function copierGrille(g) {
		return g.map((l) => [...l]);
	}
	/**
	* Applique des écritures à une réponse « lire », sans la modifier.
	* Renvoie null si la ligne est introuvable ou si son libellé a changé.
	*/
	function appliquerEcritures(reponse, ecritures) {
		const suivante = {
			...reponse,
			principal: { ...reponse.principal },
			travaux: { ...reponse.travaux },
			...reponse.travauxVente ? { travauxVente: { ...reponse.travauxVente } } : {}
		};
		for (const e of ecritures) {
			const schema = SCHEMAS[e.tableau];
			const onglets = ongletsDe(suivante, schema.classeur, e.maison);
			if (!onglets) return null;
			const nomOnglet = Object.keys(onglets).find((k) => normaliser(k) === normaliser(schema.onglet));
			if (nomOnglet === void 0) return null;
			const grille = copierGrille(onglets[nomOnglet] ?? []);
			const tableau = lireTableau(grille, schema);
			if (!tableau) return null;
			const ligne = trouverLigne(tableau, e.cle);
			if (!ligne || normaliser(ligne.valeurs[schema.colonneLibelle]) !== normaliser(e.libelle)) return null;
			const k = tableau.colonnes[e.colonne];
			if (k === void 0) continue;
			const rangee = grille[ligne.ligne - 1] ?? [];
			while (rangee.length <= k) rangee.push(null);
			rangee[k] = e.valeur;
			grille[ligne.ligne - 1] = rangee;
			onglets[nomOnglet] = grille;
		}
		return suivante;
	}
	// src/noyau/ajout.ts
	var TITRE_DATES_CLES = "DATES CLÉS CALCULÉES";
	var LONGUEUR_LIBELLE_MAX = 300;
	var LONGUEUR_TEXTE_MAX$1 = 2e3;
	var DECALAGE_MAX = 3650;
	/** Lit les repères datés de « Jalons », avec leur position (pour écrire une formule). */
	function lireReperes(grille) {
		const iTitre = grille.findIndex((l) => l.some((c) => commencePar(c, TITRE_DATES_CLES)));
		if (iTitre < 0) return [];
		const reperes = [];
		for (let i = iTitre + 1; i < grille.length; i++) {
			const ligne = grille[i] ?? [];
			if (ligne.every((c) => estVide(c))) break;
			if (ligne.some((c) => memeLibelle(c, "N°"))) break;
			const kDate = ligne.findIndex((c) => enDate(c) !== null);
			const kLibelle = ligne.findIndex((c, k) => k !== kDate && typeof c === "string" && enDate(c) === null && !estVide(c));
			if (kDate < 0 || kLibelle < 0) continue;
			reperes.push({
				libelle: String(ligne[kLibelle]).trim(),
				date: enDate(ligne[kDate]),
				ligne: i + 1,
				colonne: kDate + 1
			});
		}
		return reperes;
	}
	/** Lettre(s) de colonne : 1 → A, 27 → AA. */
	function lettreColonne(n) {
		let s = "";
		let x = n;
		while (x > 0) {
			const r = (x - 1) % 26;
			s = String.fromCharCode(65 + r) + s;
			x = Math.floor((x - 1) / 26);
		}
		return s;
	}
	/** Formule « repère + décalage », par exemple ='Jalons'!$B$12+30. */
	function formuleRepere(r, decalage, ongletReperes, ongletCible) {
		const adresse = `${memeLibelle(ongletReperes, ongletCible) ? "" : `'${ongletReperes.replace(/'/g, "''")}'!`}$${lettreColonne(r.colonne)}$${r.ligne}`;
		if (decalage === 0) return `=${adresse}`;
		return `=${adresse}${decalage > 0 ? "+" : "-"}${Math.abs(decalage)}`;
	}
	/** Date calculée d'une demande (aaaa-mm-jj), ou null si elle n'est pas connue. */
	function dateDemande(type, d, c) {
		if (d.mode === "fixe") return enDate(d.valeur);
		const r = (type === "demarche" ? c.reperesDemarche : c.reperes).find((x) => memeLibelle(x.libelle, d.repere));
		return r?.date ? ajouterJours(r.date, d.decalage) : null;
	}
	function trouverNomOnglet(onglets, nom) {
		return Object.keys(onglets).find((k) => normaliser(k) === normaliser(nom));
	}
	var unique = (liste) => {
		const vus = /* @__PURE__ */ new Set();
		return liste.filter((x) => {
			const k = normaliser(x);
			if (!k || vus.has(k)) return false;
			vus.add(k);
			return true;
		});
	};
	/** Lit, dans les onglets du classeur principal, tout ce qu'il faut pour un ajout. */
	function contexteAjout(principal) {
		const grille = (nom) => {
			const k = trouverNomOnglet(principal, nom);
			return k ? principal[k] ?? [] : [];
		};
		const reperes = lireReperes(grille("Jalons"));
		const tJalons = lireTableau(grille(SCHEMAS.jalons.onglet), SCHEMAS.jalons);
		const tAFaire = lireTableau(grille(SCHEMAS.aFaire.onglet), SCHEMAS.aFaire);
		const tPlanif = lireTableau(grille(SCHEMAS.planification.onglet), SCHEMAS.planification);
		const tVigil = lireTableau(grille(SCHEMAS.vigilance.onglet), SCHEMAS.vigilance);
		const reperesDemarche = [];
		for (const l of tPlanif?.lignes ?? []) {
			const libelle = enTexte(l.valeurs.repere ?? null);
			if (!libelle || reperesDemarche.some((r) => memeLibelle(r.libelle, libelle))) continue;
			let date = reperes.find((r) => memeLibelle(r.libelle, libelle))?.date ?? null;
			if (!date) {
				const d = enDate(l.valeurs.dateCible ?? null);
				const dec = enNombre(l.valeurs.decalage ?? null);
				if (d && dec !== null) date = ajouterJours(d, -Math.round(dec));
			}
			reperesDemarche.push({
				libelle,
				date
			});
		}
		reperesDemarche.sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999"));
		if (reperesDemarche.length === 0) reperesDemarche.push(...reperes.map((r) => ({
			libelle: r.libelle,
			date: r.date
		})));
		const textes = (t, cle) => (t?.lignes ?? []).map((l) => enTexte(l.valeurs[cle] ?? null)).filter((x) => !!x);
		return {
			reperes,
			reperesDemarche,
			categories: unique(textes(tAFaire, "categorie")),
			responsables: unique([
				...textes(tJalons, "responsable"),
				...textes(tPlanif, "responsable"),
				...textes(tVigil, "qui")
			]).sort((a, b) => a.localeCompare(b, "fr"))
		};
	}
	var texteOptionnel = (v, max = LONGUEUR_TEXTE_MAX$1) => typeof v === "string" ? v.trim().slice(0, max) : "";
	/** Vérifie et normalise une demande d'ajout. */
	function validerAjout(brut, c) {
		const d = brut ?? {};
		if (d.type !== "jalon" && d.type !== "demarche" && d.type !== "vigilance") return {
			ok: false,
			erreur: "type_invalide"
		};
		const libelle = texteOptionnel(d.libelle, LONGUEUR_LIBELLE_MAX);
		if (!libelle) return {
			ok: false,
			erreur: "libelle_manquant"
		};
		const statut = enStatut(d.statut ?? "À faire");
		if (!statut) return {
			ok: false,
			erreur: "statut_invalide"
		};
		let date;
		const dd = d.date;
		if (dd?.mode === "repere") {
			const decalage = enNombre(dd.decalage ?? null);
			if (decalage === null || !Number.isInteger(decalage) || Math.abs(decalage) > DECALAGE_MAX) return {
				ok: false,
				erreur: "decalage_invalide"
			};
			const r = (d.type === "demarche" ? c.reperesDemarche : c.reperes).find((x) => memeLibelle(x.libelle, dd.repere));
			if (!r) return {
				ok: false,
				erreur: "repere_introuvable"
			};
			date = {
				mode: "repere",
				repere: r.libelle,
				decalage
			};
		} else if (dd?.mode === "fixe" && d.type !== "demarche") {
			const v = enDate(dd.valeur ?? null);
			if (!v) return {
				ok: false,
				erreur: "date_invalide"
			};
			date = {
				mode: "fixe",
				valeur: v
			};
		} else return {
			ok: false,
			erreur: "date_invalide"
		};
		const demande = {
			type: d.type,
			libelle,
			date,
			statut,
			qui: texteOptionnel(d.qui, 100)
		};
		if (d.type === "demarche") {
			const cat = c.categories.find((x) => memeLibelle(x, d.categorie));
			if (!cat) return {
				ok: false,
				erreur: "categorie_inconnue"
			};
			demande.categorie = cat;
			demande.avecQui = texteOptionnel(d.avecQui, 200);
			demande.impact = texteOptionnel(d.impact);
			demande.notes = texteOptionnel(d.notes);
		}
		demande.commentFaire = texteOptionnel(d.commentFaire);
		if (d.type === "jalon") demande.regle = texteOptionnel(d.regle, 500);
		if (d.type === "vigilance") {
			demande.risque = texteOptionnel(d.risque);
			demande.parade = texteOptionnel(d.parade);
		}
		return {
			ok: true,
			demande
		};
	}
	/** Tableau principal de chaque type. */
	var TABLEAU_AJOUT = {
		jalon: "jalons",
		demarche: "aFaire",
		vigilance: "vigilance"
	};
	/** Colonne de date du tableau principal (remplacée par la date de la demande). */
	var COLONNE_DATE = {
		jalon: "date",
		demarche: "dateCible",
		vigilance: "echeance"
	};
	/** Prochain numéro libre : plus grand N° numérique des tableaux + 1. */
	function prochainNumero(tableaux) {
		let max = 0;
		for (const t of tableaux) for (const l of t?.lignes ?? []) {
			const n = enNombre(l.valeurs.n ?? null);
			if (n !== null && n > max) max = n;
		}
		return Math.floor(max) + 1;
	}
	/**
	* Où insérer. Renvoie la ligne (base 1) après laquelle insérer, ou, si l'élément
	* doit passer en tête du tableau, `{ avant: première ligne }`.
	* Jalon et vigilance : après la dernière ligne datée au plus tard à la même date.
	* Démarche : après la dernière ligne de sa catégorie.
	*/
	function positionInsertion(t, demande, date) {
		const premiere = t.lignes[0];
		if (!premiere) return null;
		if (demande.type === "demarche") {
			const dansCategorie = t.lignes.filter((l) => memeLibelle(l.valeurs.categorie, demande.categorie));
			const derniere = dansCategorie[dansCategorie.length - 1];
			return derniere ? { apres: derniere.ligne } : null;
		}
		const colonne = COLONNE_DATE[demande.type];
		if (!date) return { apres: t.lignes[t.lignes.length - 1].ligne };
		let apres = null;
		for (const l of t.lignes) {
			const d = enDate(l.valeurs[colonne] ?? null);
			if (d !== null && d <= date) apres = l.ligne;
		}
		return apres !== null ? { apres } : { avant: premiere.ligne };
	}
	/** Ligne de Planification après laquelle insérer : celle de la démarche qui précède, sinon la dernière. */
	function positionPlanification(tAFaire, tPlanif, pos) {
		const precedente = "apres" in pos ? tAFaire.lignes.find((l) => l.ligne === pos.apres) : void 0;
		const nPrec = precedente ? enNumero(precedente.valeurs.n) : null;
		const lPrec = nPrec ? tPlanif.lignes.find((l) => enNumero(l.valeurs.n) === nPrec) : void 0;
		const derniere = tPlanif.lignes[tPlanif.lignes.length - 1];
		return lPrec?.ligne ?? derniere?.ligne ?? tPlanif.ligneEnTetes;
	}
	/** Valeurs à écrire, par clé de colonne, pour le tableau principal et pour « Planification ». */
	function valeursAjout(demande, numero, date) {
		const vide = (s) => s ? s : null;
		if (demande.type === "jalon") return { principal: {
			n: numero,
			date,
			libelle: demande.libelle,
			responsable: vide(demande.qui),
			statut: demande.statut,
			commentFaire: vide(demande.commentFaire),
			regle: vide(demande.regle)
		} };
		if (demande.type === "vigilance") return { principal: {
			n: numero,
			echeance: date,
			libelle: demande.libelle,
			statut: demande.statut,
			risque: vide(demande.risque),
			parade: vide(demande.parade),
			qui: vide(demande.qui)
		} };
		const repere = demande.date.mode === "repere" ? demande.date : null;
		return {
			principal: {
				n: numero,
				categorie: demande.categorie ?? null,
				libelle: demande.libelle,
				statut: demande.statut,
				dateCible: date,
				faitLe: null,
				notes: vide(demande.notes)
			},
			planification: {
				n: numero,
				dateCible: date,
				libelle: demande.libelle,
				responsable: vide(demande.qui),
				statut: demande.statut,
				avecQui: vide(demande.avecQui),
				commentFaire: vide(demande.commentFaire),
				impact: vide(demande.impact),
				repere: repere ? repere.repere : null,
				decalage: repere ? repere.decalage : null
			}
		};
	}
	/** Insère une ligne dans une grille (copie), avec les valeurs aux colonnes du tableau. */
	function insererDansGrille(grille, t, position, valeurs) {
		const largeur = Math.max(t.enTetes.length, ...Object.values(t.colonnes).map((k) => k + 1));
		const ligne = Array.from({ length: largeur }, () => null);
		for (const [cle, v] of Object.entries(valeurs)) {
			const k = t.colonnes[cle];
			if (k !== void 0) ligne[k] = v;
		}
		const copie = grille.map((l) => [...l]);
		copie.splice(position - 1, 0, ligne);
		return copie;
	}
	/**
	* Applique un ajout à une réponse « lire » (affichage immédiat, démonstration).
	* Renvoie null si l'ajout est impossible (tableau, repère ou catégorie introuvable).
	*/
	function appliquerAjout(reponse, demande) {
		const principal = { ...reponse.principal };
		const date = dateDemande(demande.type, demande.date, contexteAjout(principal));
		if (!date && demande.type !== "demarche") return null;
		const schema = SCHEMAS[TABLEAU_AJOUT[demande.type]];
		const nom = trouverNomOnglet(principal, schema.onglet);
		if (!nom) return null;
		const t = lireTableau(principal[nom] ?? [], schema);
		if (!t) return null;
		const nomPlanif = trouverNomOnglet(principal, SCHEMAS.planification.onglet);
		const tPlanif = nomPlanif ? lireTableau(principal[nomPlanif] ?? [], SCHEMAS.planification) : null;
		const numero = prochainNumero(demande.type === "demarche" ? [t, tPlanif] : [t]);
		const pos = positionInsertion(t, demande, date);
		if (!pos) return null;
		const valeurs = valeursAjout(demande, numero, date);
		const ligneInsertion = "apres" in pos ? pos.apres + 1 : pos.avant;
		principal[nom] = insererDansGrille(principal[nom] ?? [], t, ligneInsertion, valeurs.principal);
		if (valeurs.planification && nomPlanif && tPlanif) {
			const apres = positionPlanification(t, tPlanif, pos);
			principal[nomPlanif] = insererDansGrille(principal[nomPlanif] ?? [], tPlanif, apres + 1, valeurs.planification);
		}
		return {
			...reponse,
			principal
		};
	}
	// src/noyau/genres.ts
	var RE_POURCENT = /%|\btaux\b|\btva\b|pourcentage|\bpart\b|quotit[ée]|endettement|proportion|\bratio\b/;
	/** Libellés de parts ou de ratios : 1 veut dire 100 %. */
	var RE_PART = /\bpart\b|\btva\b|quotit[ée]|proportion|endettement|\bratio\b/;
	var RE_EUROS = /€|\beuros?\b|taux horaire|\bht\b|\bttc\b|\bprix\b|montant|co[uû]t\b|mensualit[ée]/;
	var RE_NOMBRE = /dur[ée]e|\bmois\b|\bans?\b|ann[ée]es?|\bjours?\b|semaines?|nombre|\bnb\b|\b[âa]ge\b|trimestres?|\bn°|heures?|quantit[ée]|surface|\bm[²2]\b|unit[ée]s?\b/;
	function estFormatDate(f) {
		return /[dj]/i.test(f) && /m/i.test(f) && /[ya]/i.test(f) && !/[#0]/.test(f);
	}
	function genreValeur(libelle, valeur, indices = {}) {
		if (indices.choix && indices.choix.length > 0) return "choix";
		const f = indices.format ?? "";
		if (f.includes("%")) return "pourcent";
		if (f && estFormatDate(f)) return "date";
		if (f.includes("€") || /\[\$?eur/i.test(f)) return "montant";
		const v = valeur ?? null;
		if (typeof v === "string" && enDate(v)) return "date";
		if (typeof v === "boolean") return "texte";
		const n = enNombre(v);
		if (typeof v === "string" && n === null && !estVide(v)) return "texte";
		const l = normaliser(libelle);
		if (RE_EUROS.test(l)) return "montant";
		if (RE_POURCENT.test(l)) {
			if (n === null) return l.includes("%") && !RE_PART.test(l) ? "points" : "pourcent";
			const a = Math.abs(n);
			if (a > 1) return "points";
			if (a === 1) return RE_PART.test(l) ? "pourcent" : "points";
			if (l.includes("%") && !RE_PART.test(l) && a >= .2) return "points";
			return "pourcent";
		}
		if (/\bdate\b/.test(l) && n === null) return "date";
		if (RE_NOMBRE.test(l)) return "nombre";
		return "montant";
	}
	var NOMBRE = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 });
	var NOMBRE_TAUX = new Intl.NumberFormat("fr-FR", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 3
	});
	/** 3,6 → « 3,60 % » (un taux garde ses deux décimales), 100 → « 100 % ». */
	function enPourcent(points) {
		const p = Math.round(points * 1e6) / 1e6;
		return `${Number.isInteger(p) ? NOMBRE.format(p) : NOMBRE_TAUX.format(p)} %`;
	}
	var EUROS = new Intl.NumberFormat("fr-FR", {
		style: "currency",
		currency: "EUR",
		maximumFractionDigits: 0
	});
	var EUROS_CENTIMES = new Intl.NumberFormat("fr-FR", {
		style: "currency",
		currency: "EUR"
	});
	/** Affiche une valeur selon son genre : rien n'est arrondi au point de perdre une décimale utile. */
	function afficherValeur(genre, valeur) {
		const v = valeur ?? null;
		if (v === null || estVide(v)) return "—";
		if (genre === "date") {
			const d = enDate(v);
			if (d) {
				const [a, m, j] = d.split("-");
				return `${j}/${m}/${a}`;
			}
		}
		const n = typeof v === "number" ? v : null;
		if (n === null) return String(v);
		switch (genre) {
			case "pourcent": return enPourcent(n * 100);
			case "points": return enPourcent(n);
			case "montant": return (Number.isInteger(Math.round(n * 100) / 100) ? EUROS : EUROS_CENTIMES).format(n);
			default: return NOMBRE.format(n);
		}
	}
	/** Raccourci : affiche une cellule d'après le libellé qui la décrit. */
	function valeurSelonLibelle(libelle, valeur, indices) {
		return afficherValeur(genreValeur(libelle, valeur, indices), valeur);
	}
	// src/noyau/entrees.ts
	var ONGLET_SYNTHESE = "Synthèse";
	var ONGLET_JALONS = "Jalons";
	var TITRE_DONNEES = "DONNÉES D’ENTRÉE";
	var TITRE_CALENDRIER = "HYPOTHÈSES DE CALENDRIER";
	function trouverNom(onglets, nom) {
		return Object.keys(onglets).find((k) => memeLibelle(k, nom));
	}
	function estBlocDonnees(bloc) {
		if (!bloc) return false;
		return normaliser(bloc).replace(/^\d+\.\s*/, "").startsWith(normaliser(TITRE_DONNEES));
	}
	/** Genre d'une saisie : voir `genres.ts` (règle commune à tous les écrans). */
	function genreEntree(libelle, valeur, meta) {
		return genreValeur(libelle, valeur, meta ?? {});
	}
	var cleEntree = (onglet, libelle, variante) => `${normaliser(onglet)}|${normaliser(libelle)}|${variante}`;
	/** Liste les données d'entrée des onglets fournis, avec ce qui est modifiable. */
	function entreesModifiables(principal, saisies) {
		const meta = (onglet, ligne, colonne) => saisies?.find((m) => memeLibelle(m.onglet, onglet) && m.ligne === ligne && m.colonne === colonne);
		const entrees = [];
		const nomSynthese = trouverNom(principal, ONGLET_SYNTHESE);
		const grilleSynthese = nomSynthese ? principal[nomSynthese] : void 0;
		if (nomSynthese && grilleSynthese) {
			const col = colonneLibelles(grilleSynthese);
			for (const l of analyserSynthese(grilleSynthese)) {
				if (l.genre !== "valeur" || !l.libelle || !estBlocDonnees(l.bloc)) continue;
				for (const variante of ["b", "c"]) {
					const valeur = l[variante];
					if (variante === "c" && estVide(valeur)) continue;
					const colonne = col + (variante === "b" ? 2 : 3);
					const m = meta(nomSynthese, l.ligne, colonne);
					const genre = genreEntree(l.libelle, valeur, m);
					entrees.push({
						cle: cleEntree(nomSynthese, l.libelle, variante),
						onglet: nomSynthese,
						groupe: "donnees",
						sousBloc: l.sousBloc,
						libelle: l.libelle,
						variante,
						ligne: l.ligne,
						colonne,
						valeur,
						genre,
						choix: m?.choix ?? null,
						modifiable: !m?.formule,
						formule: !!m?.formule,
						sensible: l.sensible
					});
				}
			}
		}
		const nomJalons = trouverNom(principal, ONGLET_JALONS);
		const grilleJalons = nomJalons ? principal[nomJalons] : void 0;
		if (nomJalons && grilleJalons) {
			const iTitre = grilleJalons.findIndex((l) => l.some((c) => commencePar(c, TITRE_CALENDRIER)));
			for (let i = iTitre < 0 ? grilleJalons.length : iTitre + 1; i < grilleJalons.length; i++) {
				const ligne = grilleJalons[i] ?? [];
				if (ligne.every((c) => estVide(c))) break;
				if (ligne.some((c) => memeLibelle(c, "N°"))) break;
				const kValeur = ligne.findIndex((c) => typeof c === "number" || enDate(c) !== null);
				const kLibelle = ligne.findIndex((c, k) => k !== kValeur && typeof c === "string" && enDate(c) === null && /\p{L}/u.test(c));
				if (kValeur < 0 || kLibelle < 0) continue;
				const libelle = String(ligne[kLibelle]).trim();
				const valeur = ligne[kValeur] ?? null;
				const m = meta(nomJalons, i + 1, kValeur + 1);
				entrees.push({
					cle: cleEntree(nomJalons, libelle, "valeur"),
					onglet: nomJalons,
					groupe: "calendrier",
					sousBloc: "Hypothèses de calendrier",
					libelle,
					variante: "valeur",
					ligne: i + 1,
					colonne: kValeur + 1,
					valeur,
					genre: genreEntree(libelle, valeur, m),
					choix: m?.choix ?? null,
					modifiable: !m?.formule,
					formule: !!m?.formule,
					sensible: false
				});
			}
		}
		return entrees;
	}
	/**
	* Contrôle une valeur pour une entrée. Les pourcentages s'échangent en fraction (0,0365),
	* comme le classeur les stocke ; la saisie « 3,65 » est convertie par `depuisSaisie`.
	*/
	function validerEntree(e, brut, revenusAutorises) {
		if (e.formule) return {
			ok: false,
			erreur: "cellule_formule"
		};
		if (!e.modifiable) return {
			ok: false,
			erreur: "colonne_interdite"
		};
		if (e.sensible && !revenusAutorises) return {
			ok: false,
			erreur: "revenus_bloques"
		};
		if (estVide(brut)) return {
			ok: true,
			valeur: null
		};
		switch (e.genre) {
			case "montant":
			case "nombre":
			case "points":
			case "pourcent": {
				const n = enNombre(brut);
				if (n === null || !Number.isFinite(n) || Math.abs(n) >= 1e10) return {
					ok: false,
					erreur: "nombre_invalide"
				};
				if (e.genre === "pourcent" && (n < -1 || n > 1)) return {
					ok: false,
					erreur: "nombre_invalide"
				};
				if (e.genre === "points" && (n < -100 || n > 100)) return {
					ok: false,
					erreur: "nombre_invalide"
				};
				return {
					ok: true,
					valeur: Math.round(n * 1e8) / 1e8
				};
			}
			case "date": {
				const d = enDate(brut);
				return d ? {
					ok: true,
					valeur: d
				} : {
					ok: false,
					erreur: "date_invalide"
				};
			}
			case "choix": {
				const v = (e.choix ?? []).find((c) => memeLibelle(c, brut));
				if (v === void 0) return {
					ok: false,
					erreur: "choix_invalide"
				};
				const n = enNombre(v);
				return {
					ok: true,
					valeur: typeof e.valeur === "number" && n !== null ? n : v
				};
			}
			default: return {
				ok: true,
				valeur: String(brut).slice(0, 500)
			};
		}
	}
	/** Texte tapé → valeur du classeur (« 3,65 » pour un pourcentage → 0,0365). */
	function depuisSaisie(genre, texte) {
		const t = texte.trim();
		if (!t) return null;
		if (genre === "pourcent") {
			const n = enNombre(t.replace("%", ""));
			return n === null ? t : Math.round(n / 100 * 1e8) / 1e8;
		}
		if (genre === "montant" || genre === "nombre" || genre === "points") {
			const n = enNombre(t.replace("€", "").replace("%", ""));
			return n === null ? t : n;
		}
		return t;
	}
	/** Valeur du classeur → texte pour le champ de saisie. */
	function versSaisie(genre, v) {
		if (v === null) return "";
		if (genre === "pourcent" && typeof v === "number") return String(Math.round(v * 100 * 1e6) / 1e6).replace(".", ",");
		if (genre === "date") return enDate(v) ?? String(v);
		if (typeof v === "number") return String(v).replace(".", ",");
		return String(v);
	}
	/** Applique une saisie à une réponse « lire » (affichage immédiat ; le classeur recalcule le reste). */
	function appliquerEntree(reponse, d) {
		const e = entreesModifiables(reponse.principal, reponse.saisies).find((x) => x.cle === d.cle);
		if (!e || !memeLibelle(e.libelle, d.libelle)) return null;
		const grille = (reponse.principal[e.onglet] ?? []).map((l) => [...l]);
		const ligne = grille[e.ligne - 1];
		if (!ligne) return null;
		while (ligne.length < e.colonne) ligne.push(null);
		ligne[e.colonne - 1] = d.valeur;
		return {
			...reponse,
			principal: {
				...reponse.principal,
				[e.onglet]: grille
			}
		};
	}
	// src/noyau/medias.ts
	var DOSSIER_APPLICATION = "follhome";
	var DOSSIER_MEDIAS = "medias";
	var MO = 1048576;
	var EXTENSIONS_PHOTO = [
		"jpg",
		"jpeg",
		"png",
		"webp",
		"heic",
		"heif"
	];
	var EXTENSIONS_VIDEO = [
		"mp4",
		"mov",
		"m4v",
		"webm",
		"3gp"
	];
	var EXTENSIONS_AUDIO = [
		"m4a",
		"mp3",
		"aac",
		"ogg",
		"oga",
		"opus",
		"wav",
		"amr"
	];
	var EXTENSION_PDF = "pdf";
	var EXTENSIONS_DOCUMENT = [
		"doc",
		"docx",
		"xls",
		"xlsx",
		"odt",
		"ods",
		"txt",
		"csv"
	];
	/** Dessin modifiable qui accompagne une image annotée. */
	var EXTENSION_DESSIN = "dessin";
	var CATEGORIES_MEDIAS = [
		{
			id: "visite",
			nom: "Visite",
			description: "Photos, vidéos, mémos vocaux et panoramas pris sur place, rangés par jour.",
			dossier: "visite",
			genre: "visite",
			extensions: [
				...EXTENSIONS_PHOTO,
				...EXTENSIONS_VIDEO,
				...EXTENSIONS_AUDIO,
				EXTENSION_DESSIN
			],
			tailleMax: 500 * MO
		},
		{
			id: "photos-avant",
			nom: "Photos avant",
			description: "La maison telle qu’elle était à l’achat (photos de l’annonce, visites).",
			dossier: "photos-avant",
			genre: "photo",
			extensions: [...EXTENSIONS_PHOTO, EXTENSION_DESSIN],
			tailleMax: 40 * MO
		},
		{
			id: "photos-travaux",
			nom: "Projets de travaux",
			description: "Inspirations, plans et photos des projets de travaux.",
			dossier: "photos-travaux",
			genre: "photo",
			extensions: [...EXTENSIONS_PHOTO, EXTENSION_DESSIN],
			tailleMax: 40 * MO
		},
		{
			id: "3d",
			nom: "Maquettes 3D",
			description: "Modèles 3D de la maison au format GLB.",
			dossier: "3d",
			genre: "modele3d",
			extensions: ["glb"],
			tailleMax: 300 * MO
		}
	];
	/** Taille maximale d'un fichier dans une rubrique générique. */
	var TAILLE_MAX_GENERIQUE = 200 * MO;
	var LONGUEUR_MAX_DOSSIER = 100;
	/**
	* Nom de sous-dossier utilisable comme rubrique : ni vide, ni caché (commençant par un point),
	* sans caractère de contrôle ni barre oblique, de 100 caractères au plus.
	*/
	function dossierValide(nom) {
		if (typeof nom !== "string") return false;
		const n = nom.trim();
		if (!n || nom.length > LONGUEUR_MAX_DOSSIER || n.charAt(0) === "." || n === "__proto__") return false;
		for (let i = 0; i < nom.length; i++) {
			const c = nom.charCodeAt(i);
			if (c < 32 || c === 127) return false;
		}
		return n.indexOf("/") < 0 && n.indexOf("\\") < 0;
	}
	/**
	* Nom affiché d'une rubrique tiré du nom de son dossier : préfixe « photos- » retiré, tirets
	* et soulignés changés en espaces, majuscule initiale. « photos-plans » → « Plans »,
	* « mes_croquis » → « Mes croquis ».
	*/
	function libelleDossier(dossier) {
		const n = (/^photos[-_ ]./i.test(dossier) ? dossier.slice(7) : dossier).replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim() || dossier.trim();
		return n.charAt(0).toUpperCase() + n.slice(1);
	}
	/** Rubrique « générique » d'un sous-dossier créé à la main ; undefined si le nom ne convient pas. */
	function categorieGenerique(dossier) {
		if (!dossierValide(dossier) || dossier.indexOf("tache:") === 0) return void 0;
		return {
			id: dossier,
			nom: libelleDossier(dossier),
			description: `Photos, vidéos et PDF du dossier « ${dossier} » de Google Drive.`,
			dossier,
			genre: "dossier",
			extensions: [
				...EXTENSIONS_PHOTO,
				...EXTENSIONS_VIDEO,
				EXTENSION_PDF,
				EXTENSION_DESSIN
			],
			tailleMax: TAILLE_MAX_GENERIQUE
		};
	}
	/**
	* Rubriques à partir des noms des sous-dossiers de follhome/medias : les rubriques connues
	* d'abord, dans leur ordre, puis les autres par ordre alphabétique (noms non valides et
	* doublons écartés).
	*/
	function rubriquesDepuisDossiers(noms) {
		const vus = [];
		const generiques = [];
		for (const nom of noms) {
			if (typeof nom !== "string" || categorie(nom) || vus.indexOf(nom) >= 0) continue;
			const c = categorieGenerique(nom);
			if (!c) continue;
			vus.push(nom);
			generiques.push(c);
		}
		generiques.sort((a, b) => a.nom.localeCompare(b.nom, "fr") || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
		return CATEGORIES_MEDIAS.concat(generiques);
	}
	/**
	* Taille d'un morceau échangé avec le script (téléversement et téléchargement) :
	* 4 Mio, multiple de 256 Kio comme l'exige le téléversement « resumable » de Drive.
	* Encodé en base64, un morceau fait environ 5,6 Mo, sous les limites d'Apps Script.
	*/
	var TAILLE_MORCEAU = 4 * MO;
	var GENRES = [
		"photo",
		"modele3d",
		"visite",
		"dossier"
	];
	/**
	* Définition d'une rubrique reçue du script : celle qu'il envoie si elle est complète, sinon
	* celle d'une rubrique connue, sinon celle d'une rubrique générique ; undefined si l'identifiant
	* ne convient pas.
	*/
	function definitionRecue(c) {
		const connue = definitionCategorie(c.id);
		if (!connue) return void 0;
		if (!(typeof c.nom === "string" && c.nom.trim() !== "" && typeof c.genre === "string" && GENRES.indexOf(c.genre) >= 0 && Array.isArray(c.extensions) && c.extensions.every((x) => typeof x === "string") && typeof c.tailleMax === "number" && c.tailleMax > 0)) return connue;
		return {
			id: c.id,
			nom: c.nom,
			description: typeof c.description === "string" ? c.description : connue.description,
			dossier: typeof c.dossier === "string" && c.dossier ? c.dossier : connue.dossier,
			genre: c.genre,
			extensions: c.extensions.map((x) => x.toLowerCase()),
			tailleMax: c.tailleMax
		};
	}
	/** Rubrique connue (créée par le script) ; undefined pour une rubrique générique. */
	function categorie(id) {
		return CATEGORIES_MEDIAS.find((c) => c.id === id);
	}
	/** Rubrique connue, pièces d'une tâche, ou à défaut rubrique générique du dossier de ce nom. */
	function definitionCategorie(id) {
		return categorie(id) ?? categorieTache(id) ?? categorieGenerique(id);
	}
	var PREFIXE_TACHE = "tache:";
	var LONGUEUR_MAX_NOM_TACHE = 300;
	/** Identifiant de la rubrique des pièces d'une tâche. */
	function idCategorieTache(t) {
		return PREFIXE_TACHE + JSON.stringify([
			t.maison,
			t.lot,
			t.poste
		]);
	}
	var nomTacheValide = (v) => typeof v === "string" && v.trim() !== "" && v.length <= LONGUEUR_MAX_NOM_TACHE;
	/** Tâche désignée par un identifiant de rubrique ; null si ce n'en est pas une. */
	function lireIdTache(id) {
		if (typeof id !== "string" || id.indexOf("tache:") !== 0) return null;
		try {
			const v = JSON.parse(id.slice(6));
			if (!Array.isArray(v) || v.length !== 3) return null;
			const [maison, lot, poste] = v;
			if (maison !== "achat" && maison !== "vente" || !nomTacheValide(lot) || !nomTacheValide(poste)) return null;
			return {
				maison,
				lot,
				poste
			};
		} catch {
			return null;
		}
	}
	/** Nom de dossier Drive tiré d'un nom de poste ou de tâche (barres obliques remplacées). */
	function nomDossierTravaux(nom) {
		return nom.replace(/[\\/]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 200);
	}
	/** Rubrique des pièces d'une tâche (photos, vidéos, sons, PDF, documents). */
	function categorieTache(id) {
		const t = lireIdTache(id);
		if (!t) return void 0;
		return {
			id,
			nom: "Pièces jointes",
			description: `Photos, vidéos et documents de la tâche « ${t.poste} ».`,
			dossier: nomDossierTravaux(t.poste),
			genre: "dossier",
			extensions: [
				...EXTENSIONS_PHOTO,
				...EXTENSIONS_VIDEO,
				...EXTENSIONS_AUDIO,
				EXTENSION_PDF,
				...EXTENSIONS_DOCUMENT,
				EXTENSION_DESSIN
			],
			tailleMax: TAILLE_MAX_GENERIQUE
		};
	}
	function extension(nom) {
		const i = nom.lastIndexOf(".");
		return i < 0 ? "" : nom.slice(i + 1).toLowerCase();
	}
	/** Type MIME retenu pour un fichier (les téléphones envoient parfois un type vide). */
	var MIMES = {
		jpg: "image/jpeg",
		jpeg: "image/jpeg",
		png: "image/png",
		webp: "image/webp",
		heic: "image/heic",
		heif: "image/heif",
		mp4: "video/mp4",
		mov: "video/quicktime",
		m4v: "video/x-m4v",
		webm: "video/webm",
		"3gp": "video/3gpp",
		m4a: "audio/mp4",
		mp3: "audio/mpeg",
		aac: "audio/aac",
		ogg: "audio/ogg",
		oga: "audio/ogg",
		opus: "audio/ogg",
		wav: "audio/wav",
		amr: "audio/amr",
		pdf: "application/pdf",
		doc: "application/msword",
		docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
		xls: "application/vnd.ms-excel",
		xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
		odt: "application/vnd.oasis.opendocument.text",
		ods: "application/vnd.oasis.opendocument.spreadsheet",
		txt: "text/plain",
		csv: "text/csv"
	};
	/**
	* Filtre du bouton « Documents » : les extensions de la rubrique qui ne sont ni photo, ni vidéo,
	* ni son, ni dessin, avec leur type MIME. Sans image/* ni video/*, Android ouvre directement
	* son explorateur de fichiers au lieu de l'appareil photo ou de la galerie.
	*/
	function filtreDocuments(c) {
		const docs = c.extensions.filter((x) => !EXTENSIONS_PHOTO.includes(x) && !EXTENSIONS_VIDEO.includes(x) && !EXTENSIONS_AUDIO.includes(x) && x !== "dessin" && x !== "glb");
		const mimes = docs.map((x) => MIMES[x] ?? (x === EXTENSION_PDF ? "application/pdf" : "")).filter(Boolean);
		return [...docs.map((x) => `.${x}`), ...new Set(mimes)].join(",");
	}
	function mimePour(nom, mimeNavigateur = "") {
		const ext = extension(nom);
		if (ext === "glb") return "model/gltf-binary";
		if (ext === "dessin") return "application/json";
		if (ext === EXTENSION_PDF) return "application/pdf";
		const m = mimeNavigateur.split(";")[0].trim().toLowerCase();
		if (/^(image|video|audio)\/[a-z0-9.+-]+$/.test(m)) return m;
		return MIMES[ext] ?? "application/octet-stream";
	}
	/** Nature d'un fichier, d'après son type puis son extension. */
	function nature(m) {
		const ext = extension(m.nom);
		if (ext === "dessin") return "dessin";
		if (ext === "glb" || m.mime === "model/gltf-binary") return "modele3d";
		if (ext === EXTENSION_PDF || m.mime === "application/pdf") return "pdf";
		if (m.mime.startsWith("image/")) return "photo";
		if (m.mime.startsWith("video/")) return "video";
		if (m.mime.startsWith("audio/")) return "audio";
		if (EXTENSIONS_PHOTO.includes(ext)) return "photo";
		if (EXTENSIONS_VIDEO.includes(ext)) return "video";
		if (EXTENSIONS_AUDIO.includes(ext)) return "audio";
		return "autre";
	}
	/** Photo panoramique : nommée « Panorama… »/« PANO… », ou au moins deux fois plus large que haute. */
	function estPanorama(m) {
		if (nature(m) !== "photo") return false;
		if (/^pano/i.test(m.nom) || /[_ -]pano/i.test(m.nom)) return true;
		return !!m.largeur && !!m.hauteur && m.largeur >= 2 * m.hauteur;
	}
	/** Nom du dessin modifiable d'une image annotée : « X – annotée.jpg » → « X – annotée.dessin ». */
	function nomDessin(nomImage) {
		const i = nomImage.lastIndexOf(".");
		return (i < 0 ? nomImage : nomImage.slice(0, i)) + ".dessin";
	}
	/** Nom de l'image annotée tirée d'une photo : « Cuisine.jpg » → « Cuisine – annotée.jpg ». */
	function nomAnnotee(nomOriginal) {
		const i = nomOriginal.lastIndexOf(".");
		return `${(i < 0 ? nomOriginal : nomOriginal.slice(0, i)).replace(/ – annotée( \(\d+\))?$/, "")} – annotée.jpg`;
	}
	/**
	* Jour de prise d'un média, aaaa-mm-jj : lu dans le nom quand il en contient un
	* (« Visite 2026-12-21 14-05-12 – photo.jpg », « IMG_20261221_140512.jpg »), sinon date de dépôt.
	*/
	function jourDuMedia(m) {
		const a = /(20\d\d)-(\d\d)-(\d\d)/.exec(m.nom) ?? /(?:^|\D)(20\d\d)(\d\d)(\d\d)(?:\D|$)/.exec(m.nom);
		if (a) {
			const [, y, mo, d] = a;
			if (Number(mo) >= 1 && Number(mo) <= 12 && Number(d) >= 1 && Number(d) <= 31) return `${y}-${mo}-${d}`;
		}
		return m.modifieLe.slice(0, 10);
	}
	/** Nom de fichier sans chemin ni caractère gênant, extension conservée. */
	function nomPropre(nom) {
		return [...nom.split(/[\\/]/).pop() ?? ""].map((c) => c.charCodeAt(0) < 32 || "<>:\"|?*".includes(c) ? "_" : c).join("").replace(/\s+/g, " ").trim().slice(-150) || "fichier";
	}
	/**
	* Contrôle un fichier avant téléversement (fait par l'application, refait par le script).
	* `definition` : celle de la rubrique telle que listée (réponse du script, dossiers de Drive) ;
	* à défaut, celle d'une rubrique connue ou générique de cet identifiant. Le script vérifie
	* en plus que le dossier d'une rubrique générique existe.
	*/
	function validerFichier(categorieId, nom, taille, mime = "", definition) {
		const c = definition && definition.id === categorieId ? definition : definitionCategorie(categorieId);
		if (!c) return {
			ok: false,
			erreur: "categorie_inconnue"
		};
		if (typeof nom !== "string" || !nom.trim()) return {
			ok: false,
			erreur: "nom_manquant"
		};
		const propre = nomPropre(nom);
		if (!c.extensions.includes(extension(propre))) return {
			ok: false,
			erreur: "extension_refusee"
		};
		if (typeof taille !== "number" || !Number.isInteger(taille) || taille <= 0) return {
			ok: false,
			erreur: "taille_invalide"
		};
		if (taille > c.tailleMax) return {
			ok: false,
			erreur: "fichier_trop_gros"
		};
		return {
			ok: true,
			nom: propre,
			mime: mimePour(propre, mime)
		};
	}
	/** Bornes des morceaux d'un fichier : [debut, fin[ successifs. */
	function morceaux(taille, pas = TAILLE_MORCEAU) {
		const liste = [];
		for (let d = 0; d < taille; d += pas) liste.push([d, Math.min(taille, d + pas)]);
		return liste;
	}
	/** Contrôle une demande de morceau (téléchargement). */
	function validerMorceau(debut, fin) {
		const d = Number(debut);
		const f = Number(fin);
		if (!Number.isInteger(d) || !Number.isInteger(f) || d < 0 || f <= d || f - d > 4194304) return null;
		return {
			debut: d,
			fin: f
		};
	}
	// src/noyau/notes.ts
	/** Nom de liste accepté par le script (devient le nom du fichier JSON dans Drive). */
	function cleNotesValide(cle) {
		return typeof cle === "string" && /^[a-z][a-z0-9-]{0,39}$/.test(cle);
	}
	var DOSSIER_NOTES = "notes";
	/** Taille maximale acceptée par le script (texte JSON). */
	var TAILLE_MAX_NOTES = 2e5;
	function notesVides() {
		return {
			reponses: {},
			perso: []
		};
	}
	function nombre$1(v) {
		return typeof v === "number" && Number.isFinite(v) ? v : 0;
	}
	/** Remet en forme des notes reçues (fichier, appareil) ; ignore tout ce qui est mal formé. */
	function normaliserNotes(brut) {
		const e = notesVides();
		if (!brut || typeof brut !== "object") return e;
		const b = brut;
		if (b.reponses && typeof b.reponses === "object") for (const [id, r] of Object.entries(b.reponses)) {
			if (!r || typeof r !== "object" || id.length > 100) continue;
			const x = r;
			const rep = {
				fait: x.fait === true,
				note: typeof x.note === "string" ? x.note.slice(0, 5e3) : ""
			};
			if (nombre$1(x.modifieLe)) rep.modifieLe = nombre$1(x.modifieLe);
			e.reponses[id] = rep;
		}
		if (Array.isArray(b.perso)) for (const q of b.perso) {
			if (!q || typeof q !== "object") continue;
			const x = q;
			if (typeof x.id !== "string" || typeof x.question !== "string" || x.id.length > 100) continue;
			const qn = {
				id: x.id,
				question: x.question.slice(0, 1e3)
			};
			if (nombre$1(x.modifieLe)) qn.modifieLe = nombre$1(x.modifieLe);
			if (x.supprime === true) qn.supprime = true;
			e.perso.push(qn);
		}
		return e;
	}
	/**
	* Fusionne deux états. À date égale (ou sans date), on garde l'élément le plus « riche »
	* (coché ou annoté) pour ne jamais perdre une saisie faite avant la synchronisation.
	*/
	function fusionnerNotes(a, b) {
		const reponses = { ...a.reponses };
		for (const [id, rb] of Object.entries(b.reponses)) {
			const ra = reponses[id];
			if (!ra) {
				reponses[id] = rb;
				continue;
			}
			const da = nombre$1(ra.modifieLe);
			const db = nombre$1(rb.modifieLe);
			if (db > da) reponses[id] = rb;
			else if (db === da) {
				const poids = (r) => (r.fait ? 1 : 0) + r.note.length;
				if (poids(rb) > poids(ra)) reponses[id] = rb;
			}
		}
		const perso = /* @__PURE__ */ new Map();
		for (const q of [...a.perso, ...b.perso]) {
			const autre = perso.get(q.id);
			if (!autre) perso.set(q.id, q);
			else {
				const da = nombre$1(autre.modifieLe);
				const dq = nombre$1(q.modifieLe);
				if (dq > da || dq === da && q.supprime && !autre.supprime) perso.set(q.id, q);
			}
		}
		return {
			reponses,
			perso: [...perso.values()].sort((x, y) => nombre$1(x.modifieLe) - nombre$1(y.modifieLe))
		};
	}
	/** Deux états identiques (pour éviter des écritures inutiles). */
	function memesNotes(a, b) {
		return JSON.stringify(fusionnerNotes(a, notesVides())) === JSON.stringify(fusionnerNotes(b, notesVides()));
	}
	// src/noyau/ajoutTravaux.ts
	/** Dernière ligne de « Détail » couverte par les formules des totaux ('Détail'!$A$2:$A$300). */
	var LIGNE_MAX_DETAIL = 300;
	var LONGUEUR_NOM_MAX$1 = 120;
	var LONGUEUR_TEXTE_MAX = 2e3;
	var cleTache$1 = (lot, poste) => `${normaliser(lot)}|${normaliser(poste)}`;
	function tableau(onglets, nom) {
		const g = trouverOnglet(onglets, SCHEMAS[nom].onglet);
		return g ? lireTableau(g, SCHEMAS[nom]) : null;
	}
	function contexteAjoutTravaux(onglets) {
		const tSuivi = tableau(onglets, "suiviLots");
		const tDetail = tableau(onglets, "detail");
		const lots = [];
		for (const l of tSuivi?.lignes ?? []) {
			const nom = enTexte(l.valeurs.lot ?? null);
			if (nom && genreLot(nom) === "lot" && !lots.some((x) => memeLibelle(x, nom))) lots.push(nom);
		}
		const lotsTaches = [...lots];
		const taches = /* @__PURE__ */ new Set();
		for (const l of tDetail?.lignes ?? []) {
			const lot = enTexte(l.valeurs.lot ?? null);
			const poste = enTexte(l.valeurs.poste ?? null);
			if (!lot) continue;
			if (!lotsTaches.some((x) => memeLibelle(x, lot))) lotsTaches.push(lot);
			if (poste) taches.add(cleTache$1(lot, poste));
		}
		const grilleTaux = trouverOnglet(onglets, "Taux") ?? [];
		const iMetier = grilleTaux.findIndex((l) => memeLibelle(l[0] ?? null, "Métier"));
		const metiers = [];
		if (iMetier >= 0) for (const l of grilleTaux.slice(iMetier + 1)) {
			const t = enTexte(l[0] ?? null);
			if (!t) break;
			metiers.push(t);
		}
		return {
			lots,
			lotsTaches,
			metiers,
			taches
		};
	}
	/** Numéro proposé pour un nouveau poste : plus grand numéro en tête de nom + 1, sur deux chiffres. */
	function prochainNumeroLot(lots) {
		let max = -1;
		for (const l of lots) {
			const m = /^\s*(\d{1,3})\b/.exec(l);
			if (m) max = Math.max(max, Number(m[1]));
		}
		return String(max + 1).padStart(2, "0");
	}
	var texte$1 = (v, max = LONGUEUR_TEXTE_MAX) => typeof v === "string" ? v.trim().slice(0, max) : "";
	/** Nombre positif facultatif ; undefined si la valeur est invalide. */
	function nombre(v, max) {
		if (v === null || v === void 0 || typeof v === "string" && v.trim() === "") return null;
		const n = enNombre(v);
		if (n === null || n < 0 || n >= max) return void 0;
		return Math.round(n * 1e3) / 1e3;
	}
	/** Vérifie et normalise une demande d'ajout. */
	function validerAjoutTravaux(brut, c) {
		const d = brut ?? {};
		if (!estMaison(d.maison)) return {
			ok: false,
			erreur: "maison_invalide"
		};
		const maison = d.maison;
		if (d.sorte === "lot") {
			const nom = texte$1(d.nom, LONGUEUR_NOM_MAX$1).replace(/\s+/g, " ");
			if (!nom || /^\d+$/.test(nom)) return {
				ok: false,
				erreur: "libelle_manquant"
			};
			if (genreLot(nom) !== "lot") return {
				ok: false,
				erreur: "nom_reserve"
			};
			if (c.lotsTaches.some((x) => memeLibelle(x, nom))) return {
				ok: false,
				erreur: "lot_existant"
			};
			const enveloppe = nombre(d.enveloppe, 1e8);
			if (enveloppe === void 0) return {
				ok: false,
				erreur: "montant_invalide"
			};
			return {
				ok: true,
				demande: {
					sorte: "lot",
					maison,
					nom,
					enveloppe
				}
			};
		}
		if (d.sorte !== "poste") return {
			ok: false,
			erreur: "type_invalide"
		};
		const lot = c.lotsTaches.find((x) => memeLibelle(x, d.lot));
		if (!lot) return {
			ok: false,
			erreur: "lot_inconnu"
		};
		const poste = texte$1(d.poste, 300).replace(/\s+/g, " ");
		if (!poste) return {
			ok: false,
			erreur: "libelle_manquant"
		};
		if (c.taches.has(cleTache$1(lot, poste))) return {
			ok: false,
			erreur: "poste_existant"
		};
		const quantite = nombre(d.quantite, 1e7);
		const heuresParUnite = nombre(d.heuresParUnite, 1e5);
		if (quantite === void 0 || heuresParUnite === void 0) return {
			ok: false,
			erreur: "nombre_invalide"
		};
		const puFourniture = nombre(d.puFourniture, 1e8);
		const devis = nombre(d.devis, 1e9);
		if (puFourniture === void 0 || devis === void 0) return {
			ok: false,
			erreur: "montant_invalide"
		};
		let tva = null;
		if (!(d.tva === null || d.tva === void 0 || d.tva === "")) {
			tva = enTva(d.tva);
			if (tva === null) return {
				ok: false,
				erreur: "tva_invalide"
			};
		}
		let metier = texte$1(d.metier, 100);
		if (metier && c.metiers.length > 0) {
			const connu = c.metiers.find((x) => memeLibelle(x, metier));
			if (!connu) return {
				ok: false,
				erreur: "metier_inconnu"
			};
			metier = connu;
		}
		const statut = enStatutTravaux(d.statut ?? "À chiffrer");
		if (!statut) return {
			ok: false,
			erreur: "statut_invalide"
		};
		let datePrevue = null;
		if (typeof d.datePrevue === "string" && d.datePrevue.trim()) {
			datePrevue = enDate(d.datePrevue);
			if (!datePrevue) return {
				ok: false,
				erreur: "date_invalide"
			};
		}
		return {
			ok: true,
			demande: {
				sorte: "poste",
				maison,
				lot,
				poste,
				quantite,
				unite: texte$1(d.unite, 40),
				puFourniture,
				heuresParUnite,
				metier,
				tva,
				hypothese: texte$1(d.hypothese),
				statut,
				entreprise: texte$1(d.entreprise, 200),
				devis,
				datePrevue,
				notes: texte$1(d.notes)
			}
		};
	}
	/** Ligne (base 1) du dernier poste ordinaire de « Suivi », ou null. */
	function dernierLotSuivi(t) {
		const lots = t.lignes.filter((l) => {
			const nom = enTexte(l.valeurs.lot ?? null);
			return nom !== null && genreLot(nom) === "lot";
		});
		return lots.length ? lots[lots.length - 1].ligne : null;
	}
	/**
	* Tableau des postes de l'onglet « Synthèse » du classeur des travaux : en-têtes « Lot | Total TTC… »,
	* puis un poste par ligne jusqu'à la première ligne sans nom. Renvoie la ligne (base 1) du dernier
	* poste et la colonne (base 0) des noms, ou null.
	*/
	function dernierLotSynthese(grille) {
		for (let i = 0; i < grille.length; i++) {
			const l = grille[i] ?? [];
			const k = l.findIndex((c) => memeLibelle(c, "Lot"));
			if (k < 0 || !l.some((c) => memeLibelle(c, "Total TTC"))) continue;
			let derniere = null;
			for (let j = i + 1; j < grille.length; j++) {
				const nom = enTexte(grille[j]?.[k] ?? null);
				if (!nom || genreLot(nom) !== "lot") break;
				derniere = j + 1;
			}
			return derniere === null ? null : {
				ligne: derniere,
				colonne: k
			};
		}
		return null;
	}
	/** Ligne (base 1) de « Détail » après laquelle insérer une tâche, ou une erreur. */
	function positionTache(t, lot) {
		const lignes = t.lignes.filter((l) => enTexte(l.valeurs.poste ?? null) || enTexte(l.valeurs.lot ?? null));
		const duLot = lignes.filter((l) => memeLibelle(l.valeurs.lot, lot));
		const repere = duLot[duLot.length - 1] ?? lignes[lignes.length - 1];
		if (!repere) return { erreur: "tableau_vide" };
		if (repere.ligne >= 300) return { erreur: "tableau_plein" };
		return { apres: repere.ligne };
	}
	/** Valeurs d'une nouvelle tâche, par clé de colonne de « Détail ». */
	function valeursTache(d) {
		const vide = (s) => s ? s : null;
		return {
			lot: d.lot,
			poste: d.poste,
			quantite: d.quantite,
			unite: vide(d.unite),
			puFourniture: d.puFourniture,
			heuresParUnite: d.heuresParUnite,
			metier: vide(d.metier),
			tva: d.tva,
			hypothese: vide(d.hypothese),
			statut: d.statut,
			entreprise: vide(d.entreprise),
			devis: d.devis,
			datePrevue: d.datePrevue,
			notes: vide(d.notes)
		};
	}
	function insererLigne(grille, t, position, valeurs) {
		const largeur = Math.max(t.enTetes.length, ...Object.values(t.colonnes).map((k) => k + 1));
		const ligne = Array.from({ length: largeur }, () => null);
		for (const [cle, v] of Object.entries(valeurs)) {
			const k = t.colonnes[cle];
			if (k !== void 0) ligne[k] = v;
		}
		const copie = grille.map((l) => [...l]);
		copie.splice(position - 1, 0, ligne);
		return copie;
	}
	/**
	* Applique un ajout à une réponse « lire » (affichage immédiat, démonstration) : seuls « Suivi » et
	* « Détail » sont mis à jour, les montants calculés par le classeur arriveront à la relecture.
	* Renvoie null si l'ajout est impossible.
	*/
	function appliquerAjoutTravaux(reponse, d) {
		const source = ongletsDe(reponse, "travaux", d.maison);
		if (!source) return null;
		const onglets = { ...source };
		const nomOnglet = (nom) => Object.keys(onglets).find((k) => memeLibelle(k, nom));
		const kSuivi = nomOnglet(SCHEMAS.suiviLots.onglet);
		const tSuivi = kSuivi ? lireTableau(onglets[kSuivi] ?? [], SCHEMAS.suiviLots) : null;
		if (d.sorte === "lot") {
			if (!kSuivi || !tSuivi) return null;
			const apres = dernierLotSuivi(tSuivi) ?? tSuivi.ligneEnTetes;
			onglets[kSuivi] = insererLigne(onglets[kSuivi] ?? [], tSuivi, apres + 1, {
				lot: d.nom,
				enveloppe: d.enveloppe ?? 0,
				chiffrage: 0,
				ecartChiffrage: -(d.enveloppe ?? 0),
				devis: 0,
				facture: 0,
				paye: 0,
				postes: 0,
				postesTermines: 0
			});
		} else {
			const kDetail = nomOnglet(SCHEMAS.detail.onglet);
			const tDetail = kDetail ? lireTableau(onglets[kDetail] ?? [], SCHEMAS.detail) : null;
			if (!kDetail || !tDetail) return null;
			const lignes = tDetail.lignes;
			const duLot = lignes.filter((l) => memeLibelle(l.valeurs.lot, d.lot));
			const apres = (duLot[duLot.length - 1] ?? lignes[lignes.length - 1])?.ligne ?? tDetail.ligneEnTetes;
			onglets[kDetail] = insererLigne(onglets[kDetail] ?? [], tDetail, apres + 1, valeursTache(d));
			const lSuivi = tSuivi?.lignes.find((l) => memeLibelle(l.valeurs.lot, d.lot));
			const kPostes = tSuivi?.colonnes.postes;
			if (kSuivi && lSuivi && kPostes !== void 0) {
				const grille = (onglets[kSuivi] ?? []).map((l) => [...l]);
				const rangee = grille[lSuivi.ligne - 1] ?? [];
				rangee[kPostes] = (enNombre(rangee[kPostes] ?? null) ?? 0) + 1;
				grille[lSuivi.ligne - 1] = rangee;
				onglets[kSuivi] = grille;
			}
		}
		return d.maison === "vente" ? {
			...reponse,
			travauxVente: onglets
		} : {
			...reponse,
			travaux: onglets
		};
	}
	// src/noyau/modifTravaux.ts
	var SORTES_MODIF = [
		"modifierTache",
		"supprimerTache",
		"modifierLot",
		"supprimerLot"
	];
	function estModifTravaux(d) {
		return !!d && typeof d === "object" && SORTES_MODIF.includes(d.sorte);
	}
	var LONGUEUR_NOM_MAX = 120;
	var cleTache = (lot, poste) => `${normaliser(lot)}|${normaliser(poste)}`;
	function lignesTaches(t) {
		return t.lignes.filter((l) => enTexte(l.valeurs.lot ?? null) || enTexte(l.valeurs.poste ?? null));
	}
	function contexteModifTravaux(onglets) {
		const base = contexteAjoutTravaux(onglets);
		const g = trouverOnglet(onglets, SCHEMAS.detail.onglet);
		const t = g ? lireTableau(g, SCHEMAS.detail) : null;
		const tachesParLot = {};
		const lignes = t ? lignesTaches(t) : [];
		for (const l of lignes) {
			const lot = enTexte(l.valeurs.lot ?? null);
			if (lot) tachesParLot[normaliser(lot)] = (tachesParLot[normaliser(lot)] ?? 0) + 1;
		}
		return {
			...base,
			tachesParLot,
			nbTaches: lignes.length
		};
	}
	var texte = (v, max) => typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "";
	/** Vérifie et normalise une demande de modification ou de suppression. */
	function validerModifTravaux(brut, c) {
		const d = brut ?? {};
		if (!estMaison(d.maison)) return {
			ok: false,
			erreur: "maison_invalide"
		};
		const maison = d.maison;
		const lot = c.lotsTaches.find((x) => memeLibelle(x, d.lot));
		if (!lot) return {
			ok: false,
			erreur: "lot_inconnu"
		};
		const nbDuLot = c.tachesParLot[normaliser(lot)] ?? 0;
		const estLotSuivi = c.lots.some((x) => memeLibelle(x, lot));
		if (d.sorte === "modifierTache" || d.sorte === "supprimerTache") {
			const poste = texte(d.poste, 300);
			if (!poste || !c.taches.has(cleTache(lot, poste))) return {
				ok: false,
				erreur: "tache_inconnue"
			};
			if (d.sorte === "supprimerTache") {
				if (c.nbTaches <= 1) return {
					ok: false,
					erreur: "derniere_tache"
				};
				return {
					ok: true,
					demande: {
						sorte: "supprimerTache",
						maison,
						lot,
						poste
					}
				};
			}
			const nouveauLot = c.lotsTaches.find((x) => memeLibelle(x, d.nouveauLot));
			if (!nouveauLot) return {
				ok: false,
				erreur: "lot_inconnu"
			};
			const nouveauPoste = texte(d.nouveauPoste, 300);
			if (!nouveauPoste) return {
				ok: false,
				erreur: "libelle_manquant"
			};
			if (!(cleTache(lot, poste) === cleTache(nouveauLot, nouveauPoste)) && c.taches.has(cleTache(nouveauLot, nouveauPoste))) return {
				ok: false,
				erreur: "poste_existant"
			};
			if (nouveauLot === lot && nouveauPoste === poste) return {
				ok: false,
				erreur: "rien_a_modifier"
			};
			return {
				ok: true,
				demande: {
					sorte: "modifierTache",
					maison,
					lot,
					poste,
					nouveauLot,
					nouveauPoste
				}
			};
		}
		if (d.sorte === "supprimerLot") {
			if (estLotSuivi && c.lots.length <= 1) return {
				ok: false,
				erreur: "dernier_poste"
			};
			if (nbDuLot > 0 && nbDuLot >= c.nbTaches) return {
				ok: false,
				erreur: "derniere_tache"
			};
			return {
				ok: true,
				demande: {
					sorte: "supprimerLot",
					maison,
					lot
				}
			};
		}
		if (d.sorte !== "modifierLot") return {
			ok: false,
			erreur: "type_invalide"
		};
		const nouveauNom = texte(d.nouveauNom, LONGUEUR_NOM_MAX);
		if (!nouveauNom || /^\d+$/.test(nouveauNom)) return {
			ok: false,
			erreur: "libelle_manquant"
		};
		const genre = genreLot(lot);
		if (genreLot(nouveauNom) !== genre) return {
			ok: false,
			erreur: genre === "option" ? "option_requise" : "nom_reserve"
		};
		if (genre === "option" && /^\s*option/i.test(lot) && !/^\s*option/i.test(nouveauNom)) return {
			ok: false,
			erreur: "option_requise"
		};
		if (!memeLibelle(nouveauNom, lot) && c.lotsTaches.some((x) => memeLibelle(x, nouveauNom))) return {
			ok: false,
			erreur: "lot_existant"
		};
		const demande = {
			sorte: "modifierLot",
			maison,
			lot,
			nouveauNom
		};
		if (estLotSuivi && d.enveloppe !== void 0) {
			if (d.enveloppe === null || typeof d.enveloppe === "string" && d.enveloppe.trim() === "") demande.enveloppe = null;
			else {
				const n = enNombre(d.enveloppe);
				if (n === null || n < 0 || n >= 1e8) return {
					ok: false,
					erreur: "montant_invalide"
				};
				demande.enveloppe = Math.round(n * 100) / 100;
			}
		}
		return {
			ok: true,
			demande
		};
	}
	/**
	* Lignes (base 1) du poste `nom` dans le tableau des postes de « Synthèse » (en-têtes « Lot | Total TTC »),
	* avec la colonne (base 0) des noms ; null si absent.
	*/
	function ligneLotSynthese(grille, nom) {
		for (let i = 0; i < grille.length; i++) {
			const l = grille[i] ?? [];
			const k = l.findIndex((c) => memeLibelle(c, "Lot"));
			if (k < 0 || !l.some((c) => memeLibelle(c, "Total TTC"))) continue;
			for (let j = i + 1; j < grille.length; j++) {
				const v = enTexte(grille[j]?.[k] ?? null);
				if (!v) break;
				if (memeLibelle(v, nom)) return {
					ligne: j + 1,
					colonne: k
				};
			}
			return null;
		}
		return null;
	}
	/** Lignes (base 1) des tâches d'un poste dans « Détail », de haut en bas. */
	function lignesTachesDuLot(t, lot) {
		return lignesTaches(t).filter((l) => memeLibelle(l.valeurs.lot, lot)).map((l) => l.ligne);
	}
	/** Ligne (base 1) d'une tâche dans « Détail », ou null. */
	function ligneTache(t, lot, poste) {
		const l = t.lignes.find((x) => memeLibelle(x.valeurs.lot, lot) && memeLibelle(x.valeurs.poste, poste));
		return l ? l.ligne : null;
	}
	/**
	* Applique une modification à une réponse « lire » (affichage immédiat, démonstration) :
	* « Suivi » et « Détail » sont mis à jour, les totaux arriveront à la relecture.
	* Renvoie null si la modification n'est plus applicable.
	*/
	function appliquerModifTravaux(reponse, d) {
		const source = ongletsDe(reponse, "travaux", d.maison);
		if (!source) return null;
		const onglets = { ...source };
		const nomOnglet = (nom) => Object.keys(onglets).find((k) => memeLibelle(k, nom));
		const kDetail = nomOnglet(SCHEMAS.detail.onglet);
		const kSuivi = nomOnglet(SCHEMAS.suiviLots.onglet);
		const gDetail = kDetail ? (onglets[kDetail] ?? []).map((l) => [...l]) : null;
		const gSuivi = kSuivi ? (onglets[kSuivi] ?? []).map((l) => [...l]) : null;
		const tDetail = gDetail ? lireTableau(gDetail, SCHEMAS.detail) : null;
		const tSuivi = gSuivi ? lireTableau(gSuivi, SCHEMAS.suiviLots) : null;
		if (!gDetail || !tDetail || !kDetail) return null;
		const ecrire = (g, ligne, k, v) => {
			if (k === void 0) return;
			const r = g[ligne - 1] ?? [];
			while (r.length <= k) r.push(null);
			r[k] = v;
			g[ligne - 1] = r;
		};
		const supprimer = (g, lignes) => {
			for (const n of [...lignes].sort((a, b) => b - a)) g.splice(n - 1, 1);
		};
		const lSuivi = tSuivi?.lignes.find((l) => memeLibelle(l.valeurs.lot, d.lot));
		switch (d.sorte) {
			case "modifierTache": {
				const n = ligneTache(tDetail, d.lot, d.poste);
				if (n === null) return null;
				ecrire(gDetail, n, tDetail.colonnes.lot, d.nouveauLot);
				ecrire(gDetail, n, tDetail.colonnes.poste, d.nouveauPoste);
				break;
			}
			case "supprimerTache": {
				const n = ligneTache(tDetail, d.lot, d.poste);
				if (n === null) return null;
				supprimer(gDetail, [n]);
				break;
			}
			case "modifierLot":
				for (const n of lignesTachesDuLot(tDetail, d.lot)) ecrire(gDetail, n, tDetail.colonnes.lot, d.nouveauNom);
				if (gSuivi && tSuivi && lSuivi) {
					ecrire(gSuivi, lSuivi.ligne, tSuivi.colonnes.lot, d.nouveauNom);
					if (d.enveloppe !== void 0) ecrire(gSuivi, lSuivi.ligne, tSuivi.colonnes.enveloppe, d.enveloppe);
				}
				break;
			case "supprimerLot":
				supprimer(gDetail, lignesTachesDuLot(tDetail, d.lot));
				if (gSuivi && lSuivi) supprimer(gSuivi, [lSuivi.ligne]);
		}
		onglets[kDetail] = gDetail;
		if (kSuivi && gSuivi) onglets[kSuivi] = gSuivi;
		return d.maison === "vente" ? {
			...reponse,
			travauxVente: onglets
		} : {
			...reponse,
			travaux: onglets
		};
	}
	exports.CATEGORIES_MEDIAS = CATEGORIES_MEDIAS;
	exports.CHIFFRES_CLES = CHIFFRES_CLES;
	exports.COLONNE_DATE = COLONNE_DATE;
	exports.DOSSIER_APPLICATION = DOSSIER_APPLICATION;
	exports.DOSSIER_MEDIAS = DOSSIER_MEDIAS;
	exports.DOSSIER_NOTES = DOSSIER_NOTES;
	exports.EXTENSION_DESSIN = EXTENSION_DESSIN;
	exports.LIBELLES_REVENUS = LIBELLES_REVENUS;
	exports.LIGNE_MAX_DETAIL = LIGNE_MAX_DETAIL;
	exports.MAISONS = MAISONS;
	exports.ONGLETS_IGNORES = ONGLETS_IGNORES;
	exports.ONGLETS_REFERENCE = ONGLETS_REFERENCE;
	exports.ONGLET_CHARGES = ONGLET_CHARGES;
	exports.ONGLET_JALONS = ONGLET_JALONS;
	exports.ONGLET_SYNTHESE = ONGLET_SYNTHESE;
	exports.PREFIXE_TACHE = PREFIXE_TACHE;
	exports.REGLES_RAPPEL_DEFAUT = REGLES_RAPPEL_DEFAUT;
	exports.SCHEMAS = SCHEMAS;
	exports.SORTES_MODIF = SORTES_MODIF;
	exports.SOUS_BLOC_REVENUS = SOUS_BLOC_REVENUS;
	exports.STATUTS = STATUTS;
	exports.STATUTS_TRAVAUX = STATUTS_TRAVAUX;
	exports.TABLEAU_AJOUT = TABLEAU_AJOUT;
	exports.TAILLE_MAX_GENERIQUE = TAILLE_MAX_GENERIQUE;
	exports.TAILLE_MAX_NOTES = TAILLE_MAX_NOTES;
	exports.TAILLE_MORCEAU = TAILLE_MORCEAU;
	exports.TITRE_DATES_CLES = TITRE_DATES_CLES;
	exports.afficherValeur = afficherValeur;
	exports.ajouterJours = ajouterJours;
	exports.analyserSynthese = analyserSynthese;
	exports.appliquerAjout = appliquerAjout;
	exports.appliquerAjoutTravaux = appliquerAjoutTravaux;
	exports.appliquerEcritures = appliquerEcritures;
	exports.appliquerEntree = appliquerEntree;
	exports.appliquerModifTravaux = appliquerModifTravaux;
	exports.avancement = avancement;
	exports.avertissementCoherence = avertissementCoherence;
	exports.calculerEcheance = calculerEcheance;
	exports.categorie = categorie;
	exports.categorieGenerique = categorieGenerique;
	exports.categorieTache = categorieTache;
	exports.cleNotesValide = cleNotesValide;
	exports.colonneLibelles = colonneLibelles;
	exports.commencePar = commencePar;
	exports.comparerEcheances = comparerEcheances;
	exports.construireModele = construireModele;
	exports.construireTravaux = construireTravaux;
	exports.contexteAjout = contexteAjout;
	exports.contexteAjoutTravaux = contexteAjoutTravaux;
	exports.contexteModifTravaux = contexteModifTravaux;
	exports.dateDemande = dateDemande;
	exports.definitionCategorie = definitionCategorie;
	exports.definitionRecue = definitionRecue;
	exports.depuisDemarche = depuisDemarche;
	exports.depuisJalon = depuisJalon;
	exports.depuisJour = depuisJour;
	exports.depuisSaisie = depuisSaisie;
	exports.depuisVigilance = depuisVigilance;
	exports.dernierJourOuvre = dernierJourOuvre;
	exports.dernierLotSuivi = dernierLotSuivi;
	exports.dernierLotSynthese = dernierLotSynthese;
	exports.dossierValide = dossierValide;
	exports.ecartJours = ecartJours;
	exports.echeancesCritiques = echeancesCritiques;
	exports.echeancesOuvertes = echeancesOuvertes;
	exports.ecrituresDerivees = ecrituresDerivees;
	exports.elementsSansDate = elementsSansDate;
	exports.elementsSuivis = elementsSuivis;
	exports.enDate = enDate;
	exports.enNombre = enNombre;
	exports.enNumero = enNumero;
	exports.enStatut = enStatut;
	exports.enStatutTravaux = enStatutTravaux;
	exports.enTexte = enTexte;
	exports.enTva = enTva;
	exports.entreesModifiables = entreesModifiables;
	exports.estMaison = estMaison;
	exports.estModifTravaux = estModifTravaux;
	exports.estOuvert = estOuvert;
	exports.estOuvre = estOuvre;
	exports.estPanorama = estPanorama;
	exports.estTableauConnu = estTableauConnu;
	exports.estVide = estVide;
	exports.extension = extension;
	exports.filtreDocuments = filtreDocuments;
	exports.filtrerEcheancier = filtrerEcheancier;
	exports.filtrerSynthese = filtrerSynthese;
	exports.formuleRepere = formuleRepere;
	exports.fusionnerNotes = fusionnerNotes;
	exports.genreEntree = genreEntree;
	exports.genreLot = genreLot;
	exports.genreValeur = genreValeur;
	exports.groupeRappel = groupeRappel;
	exports.idCategorieTache = idCategorieTache;
	exports.jourDuMedia = jourDuMedia;
	exports.jourSemaine = jourSemaine;
	exports.joursFeries = joursFeries;
	exports.lettreColonne = lettreColonne;
	exports.libelleDossier = libelleDossier;
	exports.ligneLotSynthese = ligneLotSynthese;
	exports.ligneTache = ligneTache;
	exports.lignesTachesDuLot = lignesTachesDuLot;
	exports.lireBlocLibelleValeur = lireBlocLibelleValeur;
	exports.lireIdTache = lireIdTache;
	exports.lireMetiers = lireMetiers;
	exports.lireReperes = lireReperes;
	exports.lireTableau = lireTableau;
	exports.lireTableauDans = lireTableauDans;
	exports.lireTableauNomme = lireTableauNomme;
	exports.memeLibelle = memeLibelle;
	exports.memesNotes = memesNotes;
	exports.mimePour = mimePour;
	exports.morceaux = morceaux;
	exports.nature = nature;
	exports.niveauPourEcart = niveauPourEcart;
	exports.nomAnnotee = nomAnnotee;
	exports.nomDepuisTitre = nomDepuisTitre;
	exports.nomDessin = nomDessin;
	exports.nomDossierTravaux = nomDossierTravaux;
	exports.nomFerie = nomFerie;
	exports.nomMaison = nomMaison;
	exports.nomPropre = nomPropre;
	exports.normaliser = normaliser;
	exports.normaliserNotes = normaliserNotes;
	exports.notesVides = notesVides;
	exports.ongletsDe = ongletsDe;
	exports.paques = paques;
	exports.positionInsertion = positionInsertion;
	exports.positionPlanification = positionPlanification;
	exports.positionTache = positionTache;
	exports.prochainNumero = prochainNumero;
	exports.prochainNumeroLot = prochainNumeroLot;
	exports.prochaineEtape = prochaineEtape;
	exports.raisonNonOuvre = raisonNonOuvre;
	exports.rappelsDuJour = rappelsDuJour;
	exports.rubriquesDepuisDossiers = rubriquesDepuisDossiers;
	exports.tableReference = tableReference;
	exports.trouverLigne = trouverLigne;
	exports.trouverLigneEnTetes = trouverLigneEnTetes;
	exports.trouverOnglet = trouverOnglet;
	exports.valeurSelonLibelle = valeurSelonLibelle;
	exports.valeursAjout = valeursAjout;
	exports.valeursTache = valeursTache;
	exports.validerAjout = validerAjout;
	exports.validerAjoutTravaux = validerAjoutTravaux;
	exports.validerEcriture = validerEcriture;
	exports.validerEntree = validerEntree;
	exports.validerFichier = validerFichier;
	exports.validerModifTravaux = validerModifTravaux;
	exports.validerMorceau = validerMorceau;
	exports.versJour = versJour;
	exports.versSaisie = versSaisie;
	return exports;
})({});
