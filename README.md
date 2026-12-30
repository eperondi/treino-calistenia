# Meu Treino

Aplicativo web (PWA) de acompanhamento de treinos de **Calistenia** e **Academia** para toda a família. Funciona offline, marca séries e cargas (kg × repetições), exibe tutoriais e vídeos, conta descanso/isometria com alerta sonoro, mantém a tela ligada durante o treino e sincroniza o progresso na nuvem por conta.

Publicado em [eperondi.github.io/treino-calistenia](https://eperondi.github.io/treino-calistenia/).

## Funcionalidades

- **Login obrigatório** com e-mail e senha (Firebase Authentication), cadastro de novos familiares e recuperação por "Esqueci a senha".
- **Perfil individual** com idade, sexo, peso, altura, cálculo de IMC (com aviso de limitação clínica), experiência em musculação, triagem PAR-Q+ e sugestão automática de nível inicial na Academia.
- **Duas modalidades:**
  - **Calistenia:** 5 níveis × 4 semanas × 4 dias.
  - **Academia:** 5 níveis × 4 semanas × 5 dias, com divisões específicas para masculino e feminino, registro de carga (kg × reps) por série e exibição da última carga usada no exercício.
- **Páginas integradas:** Tutoriais de execução/respiração/erros comuns de cada exercício, guia "Como usar" e referências científicas (`Fontes`).
- **Versionamento automático por commit:** o workflow do GitHub Pages grava o hash curto e a data/hora do commit (horário de Brasília) em `js/version.js` e atualiza automaticamente o cache do Service Worker.

## Configuração do Firebase

Veja o passo a passo completo em [docs/FIREBASE.md](docs/FIREBASE.md).

## Publicação

O deploy é automático via GitHub Actions ao fazer `git push` na branch `master`. O workflow gera `js/version.js` com o hash e horário do commit e substitui `__APP_VERSION__` no `index.html` e no `sw.js`.
