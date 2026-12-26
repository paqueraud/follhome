import { Route, Routes } from 'react-router-dom';
import { Disposition } from './composants/Disposition.tsx';
import AVenir from './ecrans/AVenir.tsx';
import Echeances from './ecrans/Echeances.tsx';
import Plus from './ecrans/Plus.tsx';
import { FicheJalon, ListeJalons } from './ecrans/Jalons.tsx';
import { FicheDemarche, ListeAFaire } from './ecrans/AFaire.tsx';
import Vigilance from './ecrans/Vigilance.tsx';
import Frise from './ecrans/Frise.tsx';
import Ajouter from './ecrans/Ajouter.tsx';
import Finances from './ecrans/Finances.tsx';
import Entrees from './ecrans/Entrees.tsx';
import { AjoutPosteTravaux, AjoutTacheTravaux } from './ecrans/AjoutTravaux.tsx';
import { ModifPosteTravaux } from './ecrans/ModifTravaux.tsx';
import { FichePoste, ListeTravaux } from './ecrans/Travaux.tsx';
import Conseils from './ecrans/Conseils.tsx';
import Recherche from './ecrans/Recherche.tsx';
import Compromis from './ecrans/Compromis.tsx';
import Courtier from './ecrans/Courtier.tsx';
import { FicheMedia, GalerieMedias } from './ecrans/Medias.tsx';
import Config from './ecrans/Config.tsx';
import HorsLigne from './ecrans/HorsLigne.tsx';
import Reglages from './ecrans/Reglages.tsx';
import TableauDeBord from './ecrans/TableauDeBord.tsx';

export default function App() {
  return (
    <Disposition>
      <Routes>
        <Route path="/" element={<TableauDeBord />} />
        <Route path="/frise" element={<Frise />} />
        <Route path="/ajouter" element={<Ajouter />} />
        <Route path="/echeances" element={<Echeances />} />
        <Route path="/finances" element={<Finances />} />
        <Route path="/finances/entrees" element={<Entrees />} />
        <Route path="/travaux" element={<ListeTravaux />} />
        <Route path="/travaux/poste" element={<FichePoste />} />
        <Route path="/travaux/ajouter-poste" element={<AjoutPosteTravaux />} />
        <Route path="/travaux/ajouter-tache" element={<AjoutTacheTravaux />} />
        <Route path="/travaux/modifier-poste" element={<ModifPosteTravaux />} />
        <Route path="/conseils" element={<Conseils />} />
        <Route path="/recherche" element={<Recherche />} />
        <Route path="/compromis" element={<Compromis />} />
        <Route path="/courtier" element={<Courtier />} />
        <Route path="/medias" element={<GalerieMedias />} />
        <Route path="/medias/:categorie/:id" element={<FicheMedia />} />
        <Route path="/hors-ligne" element={<HorsLigne />} />
        <Route path="/jalons" element={<ListeJalons />} />
        <Route path="/jalons/:n" element={<FicheJalon />} />
        <Route path="/a-faire" element={<ListeAFaire />} />
        <Route path="/a-faire/:n" element={<FicheDemarche />} />
        <Route path="/vigilance" element={<Vigilance />} />
        <Route path="/plus" element={<Plus />} />
        <Route path="/config" element={<Config />} />
        <Route path="/reglages" element={<Reglages />} />
        <Route path="*" element={<AVenir titre="Page introuvable" />} />
      </Routes>
    </Disposition>
  );
}
