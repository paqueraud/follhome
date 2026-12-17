// Signature du compromis : points de vigilance et questions pour le notaire.
import { CLE_COMPROMIS, RUBRIQUES_COMPROMIS } from '../data/compromis.ts';
import ListeQuestions from './ListeQuestions.tsx';

export default function Compromis() {
  return (
    <ListeQuestions
      cle={CLE_COMPROMIS}
      titre="Signature du compromis"
      sousTitre="Points de vigilance et questions pour le notaire"
      rubriques={RUBRIQUES_COMPROMIS}
      titrePartage="Compromis de vente : questions et réponses"
    />
  );
}
