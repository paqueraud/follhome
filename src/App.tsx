import { Route, Routes } from 'react-router-dom';
import { Disposition } from './composants/Disposition.tsx';
import { NAV_SECONDAIRE } from './composants/navigation.ts';
import AVenir from './ecrans/AVenir.tsx';
import Echeances from './ecrans/Echeances.tsx';
import Plus from './ecrans/Plus.tsx';
import { FicheJalon, ListeJalons } from './ecrans/Jalons.tsx';
import { FicheDemarche, ListeAFaire } from './ecrans/AFaire.tsx';
import Vigilance from './ecrans/Vigilance.tsx';
import Frise from './ecrans/Frise.tsx';
import Ajouter from './ecrans/Ajouter.tsx';
import Config from './ecrans/Config.tsx';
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
        <Route path="/jalons" element={<ListeJalons />} />
        <Route path="/jalons/:n" element={<FicheJalon />} />
        <Route path="/a-faire" element={<ListeAFaire />} />
        <Route path="/a-faire/:n" element={<FicheDemarche />} />
        <Route path="/vigilance" element={<Vigilance />} />
        <Route path="/plus" element={<Plus />} />
        <Route path="/config" element={<Config />} />
        <Route path="/reglages" element={<Reglages />} />
        {NAV_SECONDAIRE.filter((e) => !['/reglages', '/vigilance', '/echeances'].includes(e.chemin)).map(
          ({ chemin, libelle }) => (
            <Route key={chemin} path={chemin} element={<AVenir titre={libelle} />} />
          ),
        )}
        <Route path="*" element={<AVenir titre="Page introuvable" />} />
      </Routes>
    </Disposition>
  );
}
