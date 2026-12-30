import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { manterAtualizado } from './atualizar';
import { lerVoltaGoogle } from './data/google';
import { lerVersaoApk, ligarWidgetSozinho } from './lib/aplicativo';
import { App } from './App';
import { CasaProvider } from './data/store';
import { ToastProvider } from './ui/base';
import { AcoesProvider } from './telas/Acoes';
import { PrefsProvider } from './data/preferencias';
import { auth, AuthProvider, useAuth } from './data/auth';
import { Entrar } from './telas/Entrar';
import { AgendaProvider } from './data/agenda';
import { DiaProvider } from './data/dia';
import '@fontsource-variable/inter';
import './styles.css';
import './visual.css';

manterAtualizado();
lerVersaoApk();
lerVoltaGoogle();

/** Só carrega os dados da casa depois do login e da conta estar ligada a Diego ou Eliane. */
function Portao() {
  const { estado } = useAuth();
  const pessoa = estado.fase === 'dentro' ? estado.pessoa : null;
  useEffect(() => (pessoa ? ligarWidgetSozinho(() => auth.currentUser?.refreshToken, pessoa) : undefined), [pessoa]);
  if (estado.fase !== 'dentro') return <Entrar />;
  return (
    <CasaProvider>
      <PrefsProvider>
        <AgendaProvider>
          <DiaProvider>
            <AcoesProvider>
              <App />
            </AcoesProvider>
          </DiaProvider>
        </AgendaProvider>
      </PrefsProvider>
    </CasaProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <AuthProvider>
        <Portao />
      </AuthProvider>
    </ToastProvider>
  </StrictMode>
);
