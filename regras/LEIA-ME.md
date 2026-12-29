# Regras de acesso do banco (Firestore)

- `firestore.rules`: as regras.
- `regras.test.mjs`: testes em banco simulado (projeto `demo-`, não fala com o banco real).

## O que muda quando ativar

- Só as contas Google da lista `membros` da casa leem e gravam.
- Particular (`casas/{casa}/pessoas/{uid}/...`): só a própria pessoa. Quem administra o Firebase ainda vê pelo painel.
- O app antigo (index.html da `main`) para de funcionar, porque não tem login.
- O robô de avisos continua: ele usa a conta de serviço, que não passa pelas regras.
- A lista `membros` só muda pelo painel do Firebase.

## Como testar

Precisa de Java, `firebase-tools`, `firebase` e `@firebase/rules-unit-testing`. `MODULOS` é a pasta `node_modules` que tem os pacotes.

    MODULOS=<node_modules> firebase emulators:exec --only firestore --project demo-lar-em-dia "node --test regras.test.mjs"

## Como ativar

1. Publicar o app novo com o ajuste da tela "conta não autorizada" (`auth.tsx`).
2. Diego e Eliane: abrir o app novo com internet, conferir que não aparece "entrar de novo" e que está sincronizado.
   Lançamento guardado sem internet em aparelho sem login é recusado depois da ativação.
3. No Firebase, Firestore > Regras: copiar as regras atuais para um arquivo (para poder voltar).
4. Colar `firestore.rules` e publicar.
5. Conferir nos dois celulares: abrir, lançar e excluir um gasto, abrir a agenda. Sem login, a leitura tem de ser negada.

Para voltar atrás: colar de novo as regras copiadas no passo 3.
