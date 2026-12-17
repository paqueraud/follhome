// Rendez-vous avec le courtier : questions à poser et points de vigilance sur le financement.
import { CLE_COURTIER, RUBRIQUES_COURTIER } from '../data/courtier.ts';
import ListeQuestions from './ListeQuestions.tsx';

export default function Courtier() {
  return (
    <ListeQuestions
      cle={CLE_COURTIER}
      titre="Rendez-vous courtier"
      sousTitre="Questions à poser et points de vigilance sur le financement"
      rubriques={RUBRIQUES_COURTIER}
      titrePartage="Rendez-vous courtier : questions et réponses"
    />
  );
}
