import { describe, expect, it } from 'vitest';
import { creerReponseDemo } from '../../fixtures/demo.ts';
import {
  appliquerAjout,
  contexteAjout,
  dateDemande,
  formuleRepere,
  lettreColonne,
  validerAjout,
  type DemandeAjout,
} from './ajout.ts';
import { construireModele } from './analyse.ts';

const r = creerReponseDemo('2027-01-13');
const c = contexteAjout(r.principal);

const jalon: DemandeAjout = {
  type: 'jalon',
  libelle: 'Visite de pré-réception',
  date: { mode: 'repere', repere: 'Acte d’achat', decalage: -2 },
  statut: 'À faire',
  qui: 'Les deux',
};

describe('contexteAjout', () => {
  it('lit repères, catégories et responsables', () => {
    expect(c.reperes.map((x) => x.libelle)).toContain('Acte d’achat');
    expect(c.reperes.find((x) => x.libelle === 'Acte d’achat')).toMatchObject({
      date: '2027-03-14',
      colonne: 2,
    });
    expect(c.reperesDemarche.map((x) => x.libelle)).toEqual(
      expect.arrayContaining(['Promesse de vente', 'Acte d’achat']),
    );
    expect(c.categories[0]).toBe('1. Vendre la maison actuelle');
    expect(c.responsables).toContain('Notaire');
  });
});

describe('formules et dates', () => {
  it('écrit une formule calée sur le repère', () => {
    const repere = c.reperes.find((x) => x.libelle === 'Acte d’achat')!;
    expect(formuleRepere(repere, -2, 'Jalons', 'Jalons')).toBe('=$B$11-2');
    expect(formuleRepere(repere, 30, 'Jalons', 'Points de vigilance')).toBe("='Jalons'!$B$11+30");
    expect(formuleRepere(repere, 0, "L'onglet", 'X')).toBe("='L''onglet'!$B$11");
    expect(lettreColonne(1)).toBe('A');
    expect(lettreColonne(28)).toBe('AB');
  });
  it('calcule la date', () => {
    expect(dateDemande('jalon', jalon.date, c)).toBe('2027-03-12');
    expect(dateDemande('vigilance', { mode: 'fixe', valeur: '01/02/2027' }, c)).toBe('2027-02-01');
  });
});

describe('validerAjout', () => {
  it('normalise une demande valide', () => {
    const v = validerAjout(
      { ...jalon, libelle: '  Visite  ', date: { mode: 'repere', repere: 'acte d’achat', decalage: '-2' } },
      c,
    );
    expect(v).toMatchObject({
      ok: true,
      demande: { libelle: 'Visite', date: { repere: 'Acte d’achat', decalage: -2 } },
    });
  });
  it.each([
    [{ type: 'charges' }, 'type_invalide'],
    [{ libelle: '' }, 'libelle_manquant'],
    [{ statut: 'Terminé' }, 'statut_invalide'],
    [{ date: { mode: 'repere', repere: 'Inconnu', decalage: 0 } }, 'repere_introuvable'],
    [{ date: { mode: 'repere', repere: 'Acte d’achat', decalage: 99999 } }, 'decalage_invalide'],
    [{ date: { mode: 'fixe', valeur: 'bientôt' } }, 'date_invalide'],
    [{ type: 'demarche', categorie: 'Inventée' }, 'categorie_inconnue'],
  ])('refuse %o', (modif, erreur) => {
    expect(validerAjout({ ...jalon, ...modif }, c)).toEqual({ ok: false, erreur });
  });
});

describe('appliquerAjout', () => {
  it('ajoute un jalon à sa place chronologique, sans toucher à l’original', () => {
    const apres = construireModele(appliquerAjout(r, jalon)!);
    const j = apres.jalons.find((x) => x.libelle === jalon.libelle)!;
    expect(j).toMatchObject({ n: '18', date: '2027-03-12', statut: 'À faire', responsable: 'Les deux' });
    const i = apres.jalons.indexOf(j);
    expect(apres.jalons[i - 1]!.date! <= '2027-03-12').toBe(true);
    expect(construireModele(r).jalons).toHaveLength(17);
  });
  it('ajoute une démarche à la fin de sa catégorie, avec sa fiche Planification', () => {
    const d: DemandeAjout = {
      type: 'demarche',
      libelle: 'Résilier l’abonnement internet',
      categorie: '5. Déménagement',
      date: { mode: 'repere', repere: 'Déménagement', decalage: -10 },
      statut: 'En cours',
      qui: 'Vous',
      avecQui: 'Fournisseur',
      impact: 'Double abonnement',
    };
    const m = construireModele(appliquerAjout(r, d)!);
    const x = m.demarches.find((y) => y.libelle === d.libelle)!;
    expect(x).toMatchObject({
      n: '19',
      categorie: '5. Déménagement',
      statut: 'En cours',
      dateCible: '2027-04-03',
    });
    expect(x).toMatchObject({ avecQui: 'Fournisseur', impact: 'Double abonnement', repere: 'Déménagement' });
    const i = m.demarches.indexOf(x);
    expect(m.demarches[i - 1]!.categorie).toBe('5. Déménagement');
    expect(m.demarches[i + 1]!.categorie).not.toBe('5. Déménagement');
  });
  it('ajoute un point de vigilance en tête s’il est le plus ancien', () => {
    const m = construireModele(
      appliquerAjout(r, { ...jalon, type: 'vigilance', date: { mode: 'fixe', valeur: '2020-01-01' } })!,
    );
    expect(m.vigilance[0]!.libelle).toBe(jalon.libelle);
  });
});
