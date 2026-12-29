import type { Visibilidade } from '../lib/dia';
import { usePrefs } from '../data/preferencias';
import { Seg } from '../ui/base';
import { Icone } from '../ui/icones';

export const SoEu = ({ vis }: { vis?: Visibilidade }) => (vis === 'eu' ? <span className="tag md-eu"><Icone nome="pessoa" tam={11} traco={2.4} /> Só eu</span> : null);

/** Quem vê a tarefa, a rotina ou o compromisso. */
export function QuemVe({ vis, set, criadoPor }: { vis: Visibilidade; set: (v: Visibilidade) => void; criadoPor?: string }) {
  const { quem } = usePrefs();
  // o que a outra pessoa criou para a casa não some da lista dela
  if (criadoPor && criadoPor !== quem) return <div className="note">Criado por {criadoPor}. Os dois veem.</div>;
  return (
    <div><label className="l">Quem vê</label>
      <Seg className="tog" valor={vis} onChange={set} opcoes={[['casa', 'Todos da casa'], ['eu', 'Só eu']]} />
      {vis === 'eu' && <div className="note" style={{ marginTop: 6 }}>{quem === 'Diego' ? 'Eliane' : 'Diego'} não vê nem recebe este item.</div>}
    </div>
  );
}
