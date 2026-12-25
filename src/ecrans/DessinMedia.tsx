// Dessin sur une photo : l'original n'est jamais modifié. L'enregistrement ajoute, dans la même
// rubrique, l'image annotée (« … – annotée.jpg ») et son dessin modifiable (« … – annotée.dessin »).
// Les deux partent par la file d'envoi : on peut dessiner sans réseau.
// Reprendre une image annotée rouvre la photo d'origine avec le dessin, pour le corriger.
import { lazy, Suspense, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Chargement } from '../composants/Base.tsx';
import { IconeCrayon } from '../composants/Icones.tsx';
import { ajouterEnvoi, demanderCorbeille, versMediaLocal } from '../data/envois.ts';
import { chargerFichier, estAffichable, messageEnvoi, useMedias } from '../data/medias.ts';
import { lireFichierDessin, serialiser, type FichierDessin } from '../noyau/dessin.ts';
import { nomAnnotee, nomDessin, type CategorieMedia, type Media } from '../noyau/medias.ts';

const EditeurDessin = lazy(() => import('../composants/EditeurDessin.tsx'));

interface Session {
  image: Blob;
  original: { id: string; nom: string };
  initial?: FichierDessin['operations'];
  /** Image annotée et dessin qu'on corrige : remplacés à l'enregistrement. */
  remplace: Media[];
}

/** Nom libre dans la rubrique : « X – annotée.jpg », sinon « X – annotée (2).jpg »… */
function nomLibre(base: string, pris: Set<string>): string {
  if (!pris.has(base)) return base;
  const sans = base.replace(/\.jpg$/, '');
  for (let k = 2; ; k++) {
    const n = `${sans} (${k}).jpg`;
    if (!pris.has(n)) return n;
  }
}

export function BoutonDessiner({
  c,
  m,
  dessin,
  liste,
}: {
  c: CategorieMedia;
  m: Media;
  /** Dessin modifiable de cette image, si c'est une image annotée. */
  dessin: Media | undefined;
  /** Médias de la rubrique (noms déjà pris). */
  liste: Media[];
}) {
  const naviguer = useNavigate();
  const { data } = useMedias();
  const [session, setSession] = useState<Session | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [ouverture, setOuverture] = useState(false);

  if (!estAffichable(m)) return null;

  const ouvrir = async () => {
    setErreur(null);
    setOuverture(true);
    try {
      if (dessin) {
        // Image annotée : on repart de la photo d'origine et du dessin enregistré.
        const fichier = lireFichierDessin(await (await chargerFichier(dessin)).text());
        const origine = fichier
          ? data?.categories.flatMap((x) => x.fichiers).find((x) => x.id === fichier.original.id)
          : undefined;
        if (fichier && origine) {
          setSession({
            image: await chargerFichier(origine),
            original: fichier.original,
            initial: fichier.operations,
            remplace: [m, dessin],
          });
          return;
        }
      }
      setSession({ image: await chargerFichier(m), original: { id: m.id, nom: m.nom }, remplace: [] });
    } catch (e) {
      setErreur(`Ouverture impossible : ${messageEnvoi(e)}`);
    } finally {
      setOuverture(false);
    }
  };

  const enregistrer = async (s: Session, r: { image: Blob; dessin: FichierDessin }) => {
    const remplaces = new Set(s.remplace.map((x) => x.nom));
    const pris = new Set(liste.map((x) => x.nom).filter((n) => !remplaces.has(n)));
    const nom = nomLibre(nomAnnotee(s.original.nom), pris);
    const image = await ajouterEnvoi(c.id, new File([r.image], nom, { type: 'image/jpeg' }));
    await ajouterEnvoi(c.id, new File([serialiser(r.dessin)], nomDessin(nom), { type: 'application/json' }));
    for (const ancien of s.remplace) await demanderCorbeille(c.id, ancien);
    setSession(null);
    naviguer(`/medias/${encodeURIComponent(c.id)}/${encodeURIComponent(versMediaLocal(image).id)}`, {
      replace: true,
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void ouvrir()}
        disabled={ouverture}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-3 text-sm font-semibold text-white disabled:opacity-60 dark:bg-teal-400 dark:text-slate-950"
      >
        <IconeCrayon className="text-lg" />
        {ouverture ? 'Ouverture…' : dessin ? 'Reprendre le dessin' : 'Dessiner sur la photo'}
      </button>
      {erreur && (
        <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-300">
          {erreur}
        </p>
      )}
      {session && (
        <Suspense fallback={<Chargement />}>
          <EditeurDessin
            image={session.image}
            titre={m.nom}
            original={session.original}
            {...(session.initial ? { initial: session.initial } : {})}
            onEnregistrer={(r) => enregistrer(session, r)}
            onFermer={() => setSession(null)}
          />
        </Suspense>
      )}
    </>
  );
}
