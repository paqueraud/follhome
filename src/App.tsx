import { Route, Routes } from 'react-router-dom';
import { Disposition } from './composants/Disposition.tsx';
import { NAV_SECONDAIRE } from './composants/navigation.ts';
import AVenir from './ecrans/AVenir.tsx';
import Echeances from './ecrans/Echeances.tsx';
import Plus from './ecrans/Plus.tsx';
import Config from './ecrans/Config.tsx';
import Reglages from './ecrans/Reglages.tsx';
import TableauDeBord from './ecrans/TableauDeBord.tsx';

export default function App() {
  return (
    <Disposition>
      <Routes>
        <Route path="/" element={<TableauDeBord />} />
        <Route path="/echeances" element={<Echeances />} />
        <Route path="/jalons" element={<AVenir titre="Jalons" />} />
        <Route path="/a-faire" element={<AVenir titre="À faire" />} />
        <Route path="/plus" element={<Plus />} />
        <Route path="/config" element={<Config />} />
        <Route path="/reglages" element={<Reglages />} />
        {NAV_SECONDAIRE.filter((e) => e.chemin !== '/reglages').map(({ chemin, libelle }) => (
          <Route key={chemin} path={chemin} element={<AVenir titre={libelle} />} />
        ))}
        <Route path="*" element={<AVenir titre="Page introuvable" />} />
      </Routes>
    </Disposition>
  );
}
