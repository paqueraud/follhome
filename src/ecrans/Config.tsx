// Lecture d'un lien de configuration : #/config?u=<adresse du script>&j=<jeton>.
// Les paramètres sont enregistrés puis effacés de la barre d'adresse (navigation avec remplacement).
import { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { enregistrerReglages, lireReglages, verifierUrlScript } from '../data/reglages.ts';

export default function Config() {
  const [params] = useSearchParams();
  const naviguer = useNavigate();
  const fait = useRef(false);

  useEffect(() => {
    if (fait.current) return;
    fait.current = true;
    const urlScript = (params.get('u') ?? '').trim();
    const jeton = (params.get('j') ?? '').trim();
    const valide = urlScript && jeton && verifierUrlScript(urlScript) === null;
    if (valide) enregistrerReglages({ ...lireReglages(), urlScript, jeton });
    naviguer(valide ? '/reglages?configure=1' : '/reglages?configure=0', { replace: true });
  }, [params, naviguer]);

  return <p className="p-4">Configuration…</p>;
}
