# Regras de acesso do banco (Firestore)

- `firestore.rules`: as regras.
- `regras.test.mjs`: testes em banco simulado (projeto `demo-`, não fala com o banco real).

## O que muda quando ativar

- Só as contas Google da lista `membros` da casa leem e gravam.
- Particular (`casas/{casa}/pessoas/{uid}/...`): só a própria pessoa. Quem administra o Firebase ainda vê pelo painel.
- O app antigo (index.html da `main`) não funciona mais, porque não tem login; ele só leva ao Lar em Dia.
- O robô de avisos continua: ele usa a conta de serviço, que não passa pelas regras.
- A lista `membros` só muda pelo painel do Firebase.

## Como testar

Precisa de Java, `firebase-tools`, `firebase` e `@firebase/rules-unit-testing`. `MODULOS` é a pasta `node_modules` que tem os pacotes.

    MODULOS=<node_modules> firebase emulators:exec --only firestore --project demo-lar-em-dia "node --test regras.test.mjs"

## Como ativar

Não é preciso mexer nos celulares: o app se atualiza sozinho, o endereço antigo leva ao novo e, se algum aparelho estiver sem a conta, ele mostra "Entrar com Google".

1. No Firebase, Firestore > Regras: copiar as regras atuais para um arquivo (para poder voltar).
2. Colar `firestore.rules` e publicar.
3. Conferir que a leitura sem login é negada.

Para voltar atrás: colar de novo as regras copiadas no passo 1. O app volta a funcionar sozinho em menos de meio minuto.
