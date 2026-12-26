import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App.tsx';
import { reinitialiserEcritures } from '../data/ecritures.ts';
import { ajouterEnvoi, reinitialiserEnvois, traiterEnvois, useEnvois } from '../data/envois.ts';
import { reinitialiserMediasDemo } from '../data/medias.ts';
import { enregistrerReglages, REGLAGES_VIDES, type Reglages } from '../data/reglages.ts';
import { creerFichierDessin } from '../noyau/dessin.ts';

// L'éditeur réel a ses propres tests ; ici, un faux qui enregistre tout de suite.
vi.mock('../composants/EditeurDessin.tsx', () => ({
  default: (p: {
    original: { id: string; nom: string };
    onEnregistrer: (r: { image: Blob; dessin: unknown }) => Promise<void>;
  }) => (
    <button
      type="button"
      onClick={() =>
        void p.onEnregistrer({
          image: new Blob(['jpeg'], { type: 'image/jpeg' }),
          dessin: creerFichierDessin({
            original: p.original,
            largeur: 400,
            hauteur: 300,
            operations: [
              {
                type: 'droite',
                id: 'a',
                couleur: '#ff0000',
                epaisseur: 4,
                de: { x: 1, y: 2 },
                a: { x: 30, y: 40 },
              },
            ],
          }),
        })
      }
    >
      Faux enregistrer
    </button>
  ),
}));

const URL_TEST = 'https://script.google.com/macros/s/' + 'test-identifiant-fictif' + '/exec';
const SCRIPT: Reglages = { ...REGLAGES_VIDES, urlScript: URL_TEST, jeton: 'j' };

function afficher(chemin: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[chemin]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function enLigne(oui: boolean) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => oui });
}

beforeEach(async () => {
  localStorage.clear();
  reinitialiserEcritures();
  reinitialiserMediasDemo();
  await reinitialiserEnvois();
  enLigne(true);
});
afterEach(() => {
  vi.unstubAllGlobals();
  enLigne(true);
});

describe('rubrique Visite (démonstration)', () => {
  it('range les médias par jour de visite et filtre les panoramas', async () => {
    afficher('/medias');
    expect(await screen.findByRole('region', { name: 'Visite du 17/01/2026' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Visite du 10/01/2026' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Panoramas' }));
    const liens = screen
      .getAllByRole('link')
      .filter((a) => a.getAttribute('href')?.startsWith('/medias/visite/'));
    expect(liens).toHaveLength(1);
    fireEvent.click(liens[0]!);
    // Vue immersive (son rendu WebGL a ses propres tests).
    expect(await screen.findByRole('img', { name: /^Panorama : Panorama 2026-01-10/ })).toBeInTheDocument();
  });

  it('garde une vidéo prise hors connexion puis l’envoie au retour du réseau', async () => {
    afficher('/medias');
    await screen.findByRole('region', { name: 'Visite du 17/01/2026' });
    enLigne(false);
    const video = new File([new Uint8Array(2000)], 'video.mp4', {
      type: 'video/mp4',
      lastModified: new Date(2026, 11, 21, 14, 5, 12).getTime(),
    });
    fireEvent.change(screen.getByTestId('prise-video'), { target: { files: [video] } });

    const attente = await screen.findByRole('region', { name: 'Envois en attente' });
    expect(within(attente).getByText('Visite 2026-12-21 14-05-12 – vidéo.mp4')).toBeInTheDocument();
    expect(within(attente).getByText(/hors connexion/)).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Visite du 21/12/2026' })).toBeInTheDocument();
    expect(screen.getAllByText('à envoyer').length).toBeGreaterThan(0);

    enLigne(true);
    await act(async () => {
      window.dispatchEvent(new Event('online'));
      await traiterEnvois();
    });
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Envois en attente' })).toBeNull());
    // Désormais dans la liste (démonstration : « Drive » en mémoire), sans la mention « à envoyer ».
    const jour = await screen.findByRole('region', { name: 'Visite du 21/12/2026' });
    expect(
      within(jour).getByRole('link', { name: 'Visite 2026-12-21 14-05-12 – vidéo.mp4' }),
    ).toBeInTheDocument();
    expect(within(jour).queryByText('à envoyer')).toBeNull();
  });

  it('refuse un format inconnu avant de le garder', async () => {
    afficher('/medias');
    await screen.findByRole('region', { name: 'Visite du 17/01/2026' });
    fireEvent.change(screen.getByTestId('choisir-fichiers'), {
      target: { files: [new File(['x'], 'plan.dwg', { type: '' })] },
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('plan.dwg : Format refusé');
  });
});

describe('dessin sur une photo', () => {
  it('ajoute une image annotée et son dessin, sans toucher l’original', async () => {
    afficher('/medias/photos-avant/demo-photos-avant-0');
    fireEvent.click(await screen.findByRole('button', { name: 'Dessiner sur la photo' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Faux enregistrer' }));

    // On arrive sur l'image annotée (pas encore envoyée, puis envoyée : démonstration).
    expect(await screen.findByText('facade – annotée.jpg')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: '‹ Photos avant' }));
    await waitFor(() => {
      const noms = screen.getAllByRole('link').map((a) => a.getAttribute('aria-label'));
      expect(noms).toContain('facade.svg');
      expect(noms).toContain('facade – annotée.jpg');
      // Le dessin modifiable n'apparaît pas dans la galerie.
      expect(noms.some((n) => n?.endsWith('.dessin'))).toBe(false);
    });
  });
});

describe('file d’envoi avec le script', () => {
  function Etat() {
    const e = useEnvois();
    return <p data-testid="etat">{e.envois.map((x) => `${x.sorte}:${x.erreur ?? 'ok'}`).join(',')}</p>;
  }

  it('garde l’envoi tant que le réseau manque, puis l’envoie', async () => {
    enregistrerReglages(SCRIPT);
    const reseau = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    vi.stubGlobal('fetch', reseau);
    render(<Etat />);
    await act(async () => {
      await ajouterEnvoi('visite', new File(['abc'], 'Mémo.m4a', { type: 'audio/mp4' }));
      await traiterEnvois();
    });
    expect(screen.getByTestId('etat')).toHaveTextContent('fichier:ok');

    const corps: Record<string, unknown>[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_u: string, o?: RequestInit) => {
        const c = JSON.parse(String(o?.body)) as Record<string, unknown>;
        corps.push(c);
        if (c.action === 'televerserDebut')
          return new Response(JSON.stringify({ ok: true, televersement: 't-123' }));
        return new Response(
          JSON.stringify({
            ok: true,
            termine: true,
            media: { id: 'id-drive-123', nom: 'Mémo.m4a', mime: 'audio/mp4', taille: 3, modifieLe: '' },
          }),
        );
      }),
    );
    await act(async () => {
      await traiterEnvois();
    });
    expect(corps.map((c) => c.action)).toEqual(['televerserDebut', 'televerserMorceau']);
    expect(corps[0]).toMatchObject({ categorie: 'visite', nom: 'Mémo.m4a', mime: 'audio/mp4' });
    expect(screen.getByTestId('etat')).toHaveTextContent(/^$/);
  });

  it('signale un refus définitif sans bloquer les suivants', async () => {
    enregistrerReglages(SCRIPT);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_u: string, o?: RequestInit) => {
        const c = JSON.parse(String(o?.body)) as Record<string, unknown>;
        if (c.action === 'televerserDebut' && c.categorie === 'visite')
          return new Response(JSON.stringify({ ok: false, erreur: 'categorie_inconnue' }));
        if (c.action === 'televerserDebut')
          return new Response(JSON.stringify({ ok: true, televersement: 't-456' }));
        return new Response(
          JSON.stringify({
            ok: true,
            termine: true,
            media: { id: 'id-drive-456', nom: 'b.jpg', mime: 'image/jpeg', taille: 1, modifieLe: '' },
          }),
        );
      }),
    );
    render(<Etat />);
    await act(async () => {
      await ajouterEnvoi('visite', new File(['a'], 'a.jpg', { type: 'image/jpeg' }));
      await ajouterEnvoi('photos-avant', new File(['b'], 'b.jpg', { type: 'image/jpeg' }));
      await traiterEnvois();
    });
    expect(screen.getByTestId('etat').textContent).toMatch(/^fichier:Rubrique inconnue du script/);
  });

  it('envoie dans une rubrique créée dans Drive ; un dossier disparu ne bloque rien', async () => {
    enregistrerReglages(SCRIPT);
    const corps: Record<string, unknown>[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_u: string, o?: RequestInit) => {
        const c = JSON.parse(String(o?.body)) as Record<string, unknown>;
        corps.push(c);
        if (c.action === 'televerserDebut' && c.categorie === 'dossier-supprime')
          return new Response(JSON.stringify({ ok: false, erreur: 'categorie_inconnue' }));
        if (c.action === 'televerserDebut')
          return new Response(JSON.stringify({ ok: true, televersement: 't-789' }));
        return new Response(
          JSON.stringify({
            ok: true,
            termine: true,
            media: { id: 'id-drive-789', nom: 'p.pdf', mime: 'application/pdf', taille: 1, modifieLe: '' },
          }),
        );
      }),
    );
    render(<Etat />);
    await act(async () => {
      await ajouterEnvoi('dossier-supprime', new File(['a'], 'a.pdf', { type: 'application/pdf' }));
      await ajouterEnvoi('photos-plans', new File(['p'], 'p.pdf', { type: 'application/pdf' }));
      await traiterEnvois();
    });
    expect(corps.filter((c) => c.action === 'televerserDebut').map((c) => c.categorie)).toEqual([
      'dossier-supprime',
      'photos-plans',
    ]);
    expect(screen.getByTestId('etat').textContent).toMatch(/^fichier:Rubrique inconnue du script/);
    expect(screen.getByTestId('etat').textContent).not.toContain('fichier:ok');
  });
});

describe('écran Hors connexion (démonstration)', () => {
  it('télécharge tout et le dit', async () => {
    afficher('/hors-ligne');
    expect(await screen.findByRole('heading', { name: 'Hors connexion' })).toBeInTheDocument();
    // Une case par rubrique, y compris celles créées dans Drive.
    expect(await screen.findByRole('checkbox', { name: /^Plans/ })).toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: /^Maquettes 3D/ }));
    expect(screen.getByRole('checkbox', { name: /^Maquettes 3D/ })).not.toBeChecked();
    expect(JSON.parse(localStorage.getItem('follhome.hors-ligne.rubriques')!)).toMatchObject({
      decochees: ['3d'],
    });
    const bouton = await screen.findByRole('button', { name: /^Tout télécharger/ });
    fireEvent.click(bouton);
    expect(
      await screen.findByText(/Prêt pour le hors connexion : \d+ fichiers sur l’appareil/),
    ).toBeInTheDocument();
  });
});

describe('bandeau des envois de médias', () => {
  const TACHE = 'tache:' + JSON.stringify(['vente', '02 Jardin', 'Tailler la haie']);

  it('mène à la fiche de la tâche quand un envoi de pièce jointe attend le réseau', async () => {
    enLigne(false);
    await act(async () => {
      await ajouterEnvoi(TACHE, new File(['%PDF'], 'Devis.pdf', { type: 'application/pdf' }));
    });
    afficher('/plus');
    const lien = await screen.findByRole('link', { name: /1 média en attente du réseau/ });
    expect(lien).toHaveAttribute(
      'href',
      `/travaux/poste?${new URLSearchParams({ lot: '02 Jardin', poste: 'Tailler la haie', maison: 'vente' }).toString()}`,
    );
  });

  it('passe en rouge et mène à la rubrique quand un envoi a échoué', async () => {
    enregistrerReglages(SCRIPT);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_u: string, o?: RequestInit) => {
        const c = o?.body ? (JSON.parse(String(o.body)) as Record<string, unknown>) : {};
        if (c.action === 'televerserDebut')
          return new Response(JSON.stringify({ ok: false, erreur: 'noyau_absent' }));
        return new Response(JSON.stringify({ ok: false, erreur: 'jeton_invalide' }));
      }),
    );
    await act(async () => {
      await ajouterEnvoi('photos-avant', new File(['x'], 'facade.jpg', { type: 'image/jpeg' }));
      await traiterEnvois();
    });
    afficher('/plus');
    const lien = await screen.findByRole('link', {
      name: /1 envoi de média en échec : toucher pour le régler/,
    });
    expect(lien).toHaveAttribute('href', '/medias?c=photos-avant');
    fireEvent.click(lien);
    const attente = await screen.findByRole('region', { name: 'Envois en attente' });
    expect(within(attente).getByText(/Noyau\.gs manque/)).toBeInTheDocument();
    expect(within(attente).getByRole('button', { name: /Réessayer/ })).toBeInTheDocument();
  });

  it('propose Photo, Vidéo, Galerie et Documents dans les pièces d’une tâche', async () => {
    afficher(
      '/travaux/poste?' +
        new URLSearchParams({ lot: '00 Préparation', poste: 'Préparation – poste 1' }).toString(),
    );
    const carte = await screen.findByRole('region', { name: 'Photos, vidéos et documents' });
    // « Documents » ouvre l'explorateur de fichiers (aucun type image ou vidéo), « Galerie » la galerie.
    const docs = within(carte).getByTestId('choisir-fichiers').getAttribute('accept') ?? '';
    expect(docs).toContain('.pdf');
    expect(docs).toContain('.docx');
    expect(docs).not.toMatch(/image|video|\.jpg|\.mp4/);
    expect(within(carte).getByTestId('choisir-galerie')).toHaveAttribute('accept', 'image/*,video/*');
    expect(within(carte).getByRole('button', { name: 'Photo' })).toBeInTheDocument();
    // « Vidéo » filme directement avec l'appareil du téléphone.
    expect(within(carte).getByRole('button', { name: 'Vidéo' })).toBeInTheDocument();
    const video = within(carte).getByTestId('prise-video');
    expect(video).toHaveAttribute('accept', 'video/*');
    expect(video).toHaveAttribute('capture', 'environment');
  });
});
