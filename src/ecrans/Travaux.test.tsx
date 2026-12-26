import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { creerReponseDemo } from '../../fixtures/demo.ts';
import { reinitialiserEcritures } from '../data/ecritures.ts';
import { reinitialiserEnvois, useEnvoisMedias } from '../data/envois.ts';
import { reinitialiserMediasDemo } from '../data/medias.ts';
import { enregistrerReglages, REGLAGES_VIDES } from '../data/reglages.ts';
import { aujourdhuiParis } from '../data/temps.ts';
import { FichePoste, ListeTravaux } from './Travaux.tsx';
import { AjoutPosteTravaux, AjoutTacheTravaux } from './AjoutTravaux.tsx';
import { ModifPosteTravaux } from './ModifTravaux.tsx';

// Appareil de l'application simulé (l'appareil réel a ses propres tests).
vi.mock('../composants/objectifs.ts', async (orig) => ({
  ...(await orig<typeof import('../composants/objectifs.ts')>()),
  appareilPossible: () => true,
}));
vi.mock('../composants/AppareilPhoto.tsx', () => ({
  AppareilPhoto: ({ onFermer }: { onFermer: () => void }) => (
    <div role="dialog" aria-label="Appareil photo">
      <button type="button" onClick={onFermer}>
        Fermer l’appareil
      </button>
    </div>
  ),
}));

const LOT = '00 Préparation';
const POSTE = 'Préparation – poste 1';
const FICHE = `/travaux/poste?${new URLSearchParams({ lot: LOT, poste: POSTE }).toString()}`;

function afficher(chemin: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[chemin]}>
        <Routes>
          <Route path="/travaux" element={<ListeTravaux />} />
          <Route path="/travaux/poste" element={<FichePoste />} />
          <Route path="/travaux/ajouter-poste" element={<AjoutPosteTravaux />} />
          <Route path="/travaux/ajouter-tache" element={<AjoutTacheTravaux />} />
          <Route path="/travaux/modifier-poste" element={<ModifPosteTravaux />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Espaces insécables et fines remplacées par des espaces simples. */
const texte = (el: Element) => (el.textContent ?? '').replace(/\s/g, ' ');

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  reinitialiserEcritures();
});
afterEach(() => vi.unstubAllGlobals());

describe('liste des travaux (démonstration)', () => {
  it('affiche les chiffres clés des deux maisons, les postes et la liste à chiffrer', async () => {
    afficher('/travaux');
    await screen.findByRole('heading', { name: 'Travaux' });
    for (const nom of ['Maison des Tilleuls', 'Maison des Saules']) {
      const carte = screen.getByRole('region', { name: `Chiffres clés : ${nom}` });
      expect(within(carte).getByRole('progressbar', { name: `Avancement : ${nom}` })).toBeInTheDocument();
      expect(
        within(carte).getByRole('progressbar', { name: `Payé sur les devis : ${nom}` }),
      ).toBeInTheDocument();
      expect(within(carte).getByText('Reste à payer')).toBeInTheDocument();
    }
    expect(screen.getByRole('tab', { name: /Maison des Tilleuls/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: 'Postes de Maison des Tilleuls' })).toBeInTheDocument();
    expect(screen.getByText(LOT)).toBeInTheDocument();
    expect(screen.getByText('10 Extérieurs')).toBeInTheDocument();
    // Lignes à part : aléas et options, hors des blocs de lot.
    expect(screen.getByText(/Aléas et imprévus/)).toBeInTheDocument();
    expect(screen.getByText('Options (hors total)')).toBeInTheDocument();
    expect(screen.getByText('Clôture côté rue')).toBeInTheDocument();
    // Un dépassement est dit en texte.
    expect(screen.getAllByText(/Dépassement/).length).toBeGreaterThan(0);
  });

  it('passe à l’onglet de la maison vendue', async () => {
    afficher('/travaux');
    fireEvent.click(await screen.findByRole('tab', { name: /Maison des Saules/ }));
    expect(screen.getByRole('heading', { name: 'Postes de Maison des Saules' })).toBeInTheDocument();
    expect(screen.getByText('02 Jardin')).toBeInTheDocument();
    expect(screen.queryByText(LOT)).toBeNull();
    const lien = screen.getByRole('link', { name: /Jardin – tâche 1/ });
    expect(lien.getAttribute('href')).toContain('maison=vente');
  });

  it('sans classeur de la maison vendue, explique comment le brancher', async () => {
    const reponse = creerReponseDemo(aujourdhuiParis());
    delete reponse.travauxVente;
    enregistrerReglages({
      ...REGLAGES_VIDES,
      urlScript: 'https://script.google.com/macros/s/' + 'test-identifiant-fictif' + '/exec',
      jeton: 'j',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(reponse))),
    );
    afficher('/travaux');
    expect((await screen.findAllByText(/ID_TRAVAUX_VENTE/)).length).toBeGreaterThan(0);
  });

  it('filtre par statut et masque les postes terminés', async () => {
    afficher('/travaux');
    await screen.findByRole('heading', { name: 'Travaux' });
    const filtres = screen.getByRole('group', { name: 'Filtrer par statut' });
    fireEvent.click(within(filtres).getByRole('button', { name: 'Terminé' }));
    const liens = () =>
      screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/travaux/poste'));
    expect(liens().length).toBeGreaterThan(0);
    // Chaque tâche affichée a sa case verte (terminée).
    const cases = screen.getAllByRole('checkbox', { name: /^« .+ » : / });
    expect(cases.length).toBe(liens().length);
    cases.forEach((c) => expect(c).toHaveAttribute('aria-checked', 'true'));
    fireEvent.click(screen.getByLabelText('Masquer les tâches terminées'));
    expect(
      screen.queryAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/travaux/poste')),
    ).toHaveLength(0);
  });

  it('ouvre la fiche d’un poste', async () => {
    afficher('/travaux');
    await screen.findByRole('heading', { name: 'Travaux' });
    fireEvent.click(screen.getByRole('link', { name: new RegExp(POSTE) }));
    expect(await screen.findByRole('heading', { name: POSTE })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Statut' })).toBeInTheDocument();
    expect(screen.getByLabelText('Hypothèse')).toHaveValue('Hypothèse de démonstration');
  });
});

describe('fiche d’un poste (démonstration)', () => {
  it('enregistre un montant saisi à la française', async () => {
    afficher(FICHE);
    await screen.findByRole('heading', { name: POSTE });
    const champ = screen.getByLabelText(/Devis retenu TTC/);
    fireEvent.change(champ, { target: { value: '1 234,5' } });
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer\s?: Devis retenu TTC/ }));
    await waitFor(() => expect(texte(document.body)).toContain('Enregistré : 1 234,50 €'));
    expect(screen.getByLabelText(/Devis retenu TTC/)).toHaveValue('1234,5');
  });

  it('refuse un montant négatif avec un message en français', async () => {
    afficher(FICHE);
    await screen.findByRole('heading', { name: POSTE });
    fireEvent.change(screen.getByLabelText(/Payé TTC/), { target: { value: '-50' } });
    fireEvent.submit(screen.getByLabelText(/Payé TTC/));
    expect(await screen.findByRole('alert')).toHaveTextContent('Montant invalide');
    expect(texte(document.body)).not.toContain('Enregistré : -50');
  });

  it('change le statut', async () => {
    afficher(FICHE);
    await screen.findByRole('heading', { name: POSTE });
    const groupe = screen.getByRole('group', { name: 'Statut' });
    fireEvent.click(within(groupe).getByRole('button', { name: 'Devis demandé' }));
    await waitFor(() =>
      expect(within(groupe).getByRole('button', { name: 'Devis demandé' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
  });

  it('modifie les détails de la tâche', async () => {
    afficher(FICHE);
    await screen.findByRole('heading', { name: POSTE });
    fireEvent.change(screen.getByLabelText('Quantité'), { target: { value: '3,5' } });
    fireEvent.submit(screen.getByLabelText('Quantité'));
    fireEvent.change(screen.getByLabelText('TVA'), { target: { value: '0.2' } });
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer\s?: TVA/ }));
    await waitFor(() => expect(screen.getByLabelText('Quantité')).toHaveValue('3,5'));
    expect(screen.getByLabelText('TVA')).toHaveValue('0.2');
    expect(texte(document.body)).toContain('3,5 forfait');
  });

  it('signale un poste introuvable', async () => {
    afficher('/travaux/poste?lot=Inconnu&poste=Rien');
    expect(await screen.findByRole('alert')).toHaveTextContent('n’existe plus');
  });
});

describe('ajout de postes et de tâches (démonstration)', () => {
  it('ajoute un poste à la maison vendue', async () => {
    afficher('/travaux?maison=vente');
    fireEvent.click(await screen.findByRole('link', { name: /Ajouter un poste/ }));
    const nom = await screen.findByLabelText('Nom du poste');
    expect(nom).toHaveValue('04 ');
    // Le numéro seul ne suffit pas.
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Donnez un nom');
    fireEvent.change(nom, { target: { value: '04 Cave' } });
    fireEvent.change(screen.getByLabelText(/Enveloppe/), { target: { value: '1 500' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }));
    expect(await screen.findByRole('heading', { name: 'Postes de Maison des Saules' })).toBeInTheDocument();
    expect(screen.getByText('04 Cave')).toBeInTheDocument();
  });

  it('ajoute une tâche à un poste puis ouvre sa fiche', async () => {
    afficher('/travaux');
    await screen.findByRole('heading', { name: 'Travaux' });
    fireEvent.click(screen.getByRole('link', { name: /Ajouter une tâche au poste 08 Sols/ }));
    expect(await screen.findByLabelText('Poste')).toHaveValue('08 Sols');
    fireEvent.change(screen.getByLabelText('Tâche'), { target: { value: 'Ragréage du garage' } });
    fireEvent.change(screen.getByLabelText('Quantité'), { target: { value: '18' } });
    fireEvent.change(screen.getByLabelText('Unité'), { target: { value: 'm²' } });
    fireEvent.change(screen.getByLabelText('Métier'), { target: { value: 'Manœuvre' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }));
    expect(await screen.findByRole('heading', { name: 'Ragréage du garage' })).toBeInTheDocument();
    expect(texte(document.body)).toContain('18 m²');
    expect(screen.getByLabelText(/Métier/)).toHaveValue('Manœuvre');
  });

  it('refuse une tâche en double', async () => {
    afficher(`/travaux/ajouter-tache?lot=${encodeURIComponent(LOT)}`);
    fireEvent.change(await screen.findByLabelText('Tâche'), { target: { value: POSTE } });
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('existe déjà');
  });
});

describe('fiche d’un poste (script)', () => {
  it('envoie le devis au script avec la clé lot + poste', async () => {
    enregistrerReglages({
      ...REGLAGES_VIDES,
      urlScript: 'https://script.google.com/macros/s/' + 'test-identifiant-fictif' + '/exec',
      jeton: 'j',
    });
    const posts: Record<string, unknown>[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_u: string, o?: RequestInit) => {
        if (o?.method === 'POST' && String(o.body).includes('"piecesTache"'))
          return new Response(JSON.stringify({ ok: true, categorie: { id: 'x', fichiers: [] } }));
        if (o?.method === 'POST') {
          posts.push(JSON.parse(String(o.body)) as Record<string, unknown>);
          return new Response(JSON.stringify({ ok: true, ligne: 2, valeurs: { devis: 2500 } }));
        }
        return new Response(JSON.stringify(creerReponseDemo(aujourdhuiParis())));
      }),
    );
    afficher(FICHE);
    await screen.findByRole('heading', { name: POSTE });
    fireEvent.change(screen.getByLabelText(/Devis retenu TTC/), { target: { value: '2 500' } });
    fireEvent.submit(screen.getByLabelText(/Devis retenu TTC/));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({
      action: 'ecrire',
      jeton: 'j',
      tableau: 'detail',
      cle: { lot: LOT, poste: POSTE },
      libelle: POSTE,
      colonne: 'devis',
      valeur: 2500,
    });
    expect(posts[0]).not.toHaveProperty('maison');
  });

  it('envoie l’ajout d’une tâche de la maison vendue', async () => {
    enregistrerReglages({
      ...REGLAGES_VIDES,
      urlScript: 'https://script.google.com/macros/s/' + 'test-identifiant-fictif' + '/exec',
      jeton: 'j',
    });
    const posts: Record<string, unknown>[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_u: string, o?: RequestInit) => {
        if (o?.method === 'POST' && String(o.body).includes('"piecesTache"'))
          return new Response(JSON.stringify({ ok: true, categorie: { id: 'x', fichiers: [] } }));
        if (o?.method === 'POST') {
          posts.push(JSON.parse(String(o.body)) as Record<string, unknown>);
          return new Response(JSON.stringify({ ok: true, ligne: 5 }));
        }
        return new Response(JSON.stringify(creerReponseDemo(aujourdhuiParis())));
      }),
    );
    afficher('/travaux/ajouter-tache?maison=vente&lot=02%20Jardin');
    fireEvent.change(await screen.findByLabelText('Tâche'), { target: { value: 'Tailler la haie' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({
      action: 'ajouterTravaux',
      jeton: 'j',
      ajout: { sorte: 'poste', maison: 'vente', lot: '02 Jardin', poste: 'Tailler la haie', tva: 0.1 },
    });
  });
});

describe('modification et suppression (démonstration)', () => {
  it('renomme une tâche et la change de poste depuis sa fiche', async () => {
    afficher(FICHE);
    await screen.findByRole('heading', { name: POSTE });
    const carte = screen.getByRole('heading', { name: 'Tâche' }).closest('section') ?? document.body;
    const enregistrer = within(carte as HTMLElement).getByRole('button', {
      name: 'Enregistrer le libellé et le poste',
    });
    expect(enregistrer).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Libellé de la tâche'), { target: { value: 'Ragréage' } });
    fireEvent.change(screen.getByLabelText('Poste'), { target: { value: '08 Sols' } });
    fireEvent.click(enregistrer);
    expect(await screen.findByRole('heading', { name: 'Ragréage' })).toBeInTheDocument();
    expect(screen.getByText('08 Sols', { selector: 'p' })).toBeInTheDocument();
  });

  it('supprime une tâche après confirmation', async () => {
    afficher(FICHE);
    await screen.findByRole('heading', { name: POSTE });
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer cette tâche…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Non, garder' }));
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer cette tâche…' }));
    expect(screen.getByRole('group', { name: 'Confirmer la suppression' })).toHaveTextContent(POSTE);
    fireEvent.click(screen.getByRole('button', { name: 'Oui, supprimer' }));
    expect(await screen.findByRole('heading', { name: 'Travaux' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: new RegExp(POSTE) })).not.toBeInTheDocument();
  });

  it('renomme un poste et change son enveloppe', async () => {
    afficher('/travaux?maison=vente');
    fireEvent.click(await screen.findByRole('link', { name: 'Modifier ou supprimer le poste 02 Jardin' }));
    const nom = await screen.findByLabelText('Nom du poste');
    expect(nom).toHaveValue('02 Jardin');
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    fireEvent.change(nom, { target: { value: 'TOTAL jardin' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('réservé');
    fireEvent.change(nom, { target: { value: '02 Jardin et haies' } });
    fireEvent.change(screen.getByLabelText(/Enveloppe/), { target: { value: '2 000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByRole('heading', { name: 'Postes de Maison des Saules' })).toBeInTheDocument();
    expect(screen.getByText('02 Jardin et haies')).toBeInTheDocument();
    expect(screen.queryByText('02 Jardin')).not.toBeInTheDocument();
  });

  it('supprime un poste et ses tâches après confirmation', async () => {
    afficher('/travaux/modifier-poste?maison=vente&lot=02%20Jardin');
    fireEvent.click(await screen.findByRole('button', { name: 'Supprimer ce poste…' }));
    expect(screen.getByRole('group', { name: 'Confirmer la suppression' })).toHaveTextContent(
      /Supprimer « 02 Jardin » et ses \d+ tâches? des onglets « Détail », « Suivi » et « Synthèse »/,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Oui, supprimer' }));
    expect(await screen.findByRole('heading', { name: 'Postes de Maison des Saules' })).toBeInTheDocument();
    expect(screen.queryByText('02 Jardin')).not.toBeInTheDocument();
    expect(screen.getByText('03 Petites réparations')).toBeInTheDocument();
  });

  it('envoie la suppression d’une tâche au script', async () => {
    enregistrerReglages({
      ...REGLAGES_VIDES,
      urlScript: 'https://script.google.com/macros/s/' + 'test-identifiant-fictif' + '/exec',
      jeton: 'j',
    });
    const posts: Record<string, unknown>[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_u: string, o?: RequestInit) => {
        if (o?.method === 'POST' && String(o.body).includes('"piecesTache"'))
          return new Response(JSON.stringify({ ok: true, categorie: { id: 'x', fichiers: [] } }));
        if (o?.method === 'POST') {
          posts.push(JSON.parse(String(o.body)) as Record<string, unknown>);
          return new Response(JSON.stringify({ ok: true, ligne: 2 }));
        }
        return new Response(JSON.stringify(creerReponseDemo(aujourdhuiParis())));
      }),
    );
    afficher(FICHE);
    await screen.findByRole('heading', { name: POSTE });
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer cette tâche…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Oui, supprimer' }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({
      action: 'modifierTravaux',
      jeton: 'j',
      modif: { sorte: 'supprimerTache', maison: 'achat', lot: LOT, poste: POSTE },
    });
  });
});

function FileEnvois() {
  useEnvoisMedias();
  return null;
}

describe('pièces jointes d’une tâche (démonstration)', () => {
  beforeEach(async () => {
    reinitialiserMediasDemo();
    await reinitialiserEnvois();
  });

  it('ajoute un document à la tâche et l’affiche dans sa fiche', async () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={[FICHE]}>
          <FileEnvois />
          <Routes>
            <Route path="/travaux/poste" element={<FichePoste />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const carte = await screen.findByRole('region', { name: 'Photos, vidéos et documents' });
    expect(await within(carte).findByText('Aucune pièce jointe pour l’instant.')).toBeInTheDocument();
    // Le statut est la première carte, juste sous le titre.
    const titre = screen.getByRole('heading', { name: POSTE });
    const statut = screen.getByRole('group', { name: 'Statut' });
    expect(titre.compareDocumentPosition(statut) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      statut.compareDocumentPosition(screen.getByRole('heading', { name: 'Chiffrage' })) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    fireEvent.change(within(carte).getByTestId('choisir-fichiers'), {
      target: { files: [new File(['devis'], 'Devis entreprise.docx', { type: '' })] },
    });
    // D'abord gardé sur l'appareil (« à envoyer »), puis envoyé (démonstration : Drive en mémoire).
    const region = () => screen.getByRole('region', { name: 'Photos, vidéos et documents' });
    await waitFor(
      () => {
        expect(within(region()).getByRole('link', { name: 'Devis entreprise.docx' })).toHaveAttribute(
          'href',
          expect.stringContaining('/medias/tache%3A'),
        );
        expect(within(region()).queryByText('à envoyer')).toBeNull();
        expect(within(region()).queryByText('Aucune pièce jointe pour l’instant.')).toBeNull();
      },
      { timeout: 4000 },
    );
    // Suppression depuis la carte : corbeille de la vignette, puis confirmation.
    fireEvent.click(within(region()).getByRole('button', { name: 'Supprimer « Devis entreprise.docx »' }));
    fireEvent.click(within(region()).getByRole('button', { name: 'Confirmer' }));
    await waitFor(
      () => {
        expect(within(region()).queryByRole('link', { name: 'Devis entreprise.docx' })).toBeNull();
        expect(within(region()).getByText('Aucune pièce jointe pour l’instant.')).toBeInTheDocument();
      },
      { timeout: 4000 },
    );
    fireEvent.change(within(region()).getByTestId('choisir-fichiers'), {
      target: { files: [new File(['x'], 'plan.dwg', { type: '' })] },
    });
    expect(await within(region()).findByRole('alert')).toHaveTextContent('plan.dwg : Format refusé');
  });
});

describe('appareil photo d’une tâche', () => {
  function RetourSysteme() {
    const naviguer = useNavigate();
    return (
      <button type="button" onClick={() => void naviguer(-1)}>
        Retour du téléphone
      </button>
    );
  }
  const rendre = () =>
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/travaux', FICHE]} initialIndex={1}>
          <RetourSysteme />
          <Routes>
            <Route path="/travaux" element={<ListeTravaux />} />
            <Route path="/travaux/poste" element={<FichePoste />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

  it('« retour » ferme l’appareil et reste sur la tâche', async () => {
    rendre();
    const carte = await screen.findByRole('region', { name: 'Photos, vidéos et documents' });
    fireEvent.click(within(carte).getByRole('button', { name: 'Photo' }));
    expect(await screen.findByRole('dialog', { name: 'Appareil photo' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retour du téléphone' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Appareil photo' })).toBeNull());
    expect(screen.getByRole('heading', { name: POSTE })).toBeInTheDocument();
  });

  it('le bouton de fermeture de l’appareil reste aussi sur la tâche', async () => {
    rendre();
    const carte = await screen.findByRole('region', { name: 'Photos, vidéos et documents' });
    fireEvent.click(within(carte).getByRole('button', { name: 'Photo' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Fermer l’appareil' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Appareil photo' })).toBeNull());
    expect(screen.getByRole('heading', { name: POSTE })).toBeInTheDocument();
    // Un second « retour » mène bien à la liste des travaux (pas d'étape en trop).
    fireEvent.click(screen.getByRole('button', { name: 'Retour du téléphone' }));
    expect(await screen.findByRole('heading', { name: /Travaux/ })).toBeInTheDocument();
  });
});

describe('cases d’avancement et retour à la liste', () => {
  it('la case passe de vide à en cours puis terminée, et la barre du poste suit', async () => {
    afficher('/travaux');
    await screen.findByRole('heading', { name: 'Travaux' });
    // Pas de chiffres dans le poste déplié, ni de statut sous le titre de la tâche.
    const details = screen.getByText(LOT, { selector: 'summary span span' }).closest('details')!;
    expect(within(details).queryByText('Devis retenus')).toBeNull();
    expect(within(details).queryByText('(chiffrage)')).toBeNull();
    const caseTache = () => screen.getByRole('checkbox', { name: new RegExp(`^« ${POSTE} »`) });
    const avant = caseTache().getAttribute('aria-checked');
    if (avant !== 'false') {
      // Le jeu d'essai peut commencer ailleurs : on ramène la tâche à « pas commencée ».
      while (caseTache().getAttribute('aria-checked') !== 'false') fireEvent.click(caseTache());
    }
    fireEvent.click(caseTache());
    await waitFor(() => expect(caseTache()).toHaveAttribute('aria-checked', 'mixed'));
    expect(caseTache()).toHaveAccessibleName(`« ${POSTE} » : en cours`);
    fireEvent.click(caseTache());
    await waitFor(() => expect(caseTache()).toHaveAttribute('aria-checked', 'true'));
    const barre = screen.getByRole('progressbar', { name: `Avancement : ${LOT}` });
    expect(barre.getAttribute('aria-valuetext')).toMatch(/^[1-9]\d* terminée/);
  });

  it('garde le poste déplié au retour d’une tâche', async () => {
    const { unmount } = afficher('/travaux');
    await screen.findByRole('heading', { name: 'Travaux' });
    const poste = screen.getByText(LOT, { selector: 'summary span span' }).closest('details')!;
    poste.open = true;
    fireEvent(poste, new Event('toggle'));
    unmount();
    afficher('/travaux');
    await screen.findByRole('heading', { name: 'Travaux' });
    expect(screen.getByText(LOT, { selector: 'summary span span' }).closest('details')!.open).toBe(true);
  });
});

describe('statut suivant d’une case', () => {
  it('pas commencée → En cours → Terminé → statut d’avant', async () => {
    const { statutSuivant } = await import('./travaux-chemins.ts');
    expect(statutSuivant('Devis signé', null)).toBe('En cours');
    expect(statutSuivant(null, null)).toBe('En cours');
    expect(statutSuivant('En cours', null)).toBe('Terminé');
    expect(statutSuivant('Terminé', 'Devis signé')).toBe('Devis signé');
    expect(statutSuivant('Terminé', 'En cours')).toBe('À chiffrer');
    expect(statutSuivant('Terminé', null)).toBe('À chiffrer');
    expect(statutSuivant('Abandonné', null)).toBe('En cours');
  });
});
