# Configuração do Firebase — Meu Treino

Este guia explica o que precisa ser conferido e publicado no Console do Firebase para ativar o login obrigatório, preservar o progresso legado de Calistenia e proteger o Firestore.

> **Importante:** este repositório é público no GitHub. Nenhum endereço de e-mail, senha ou chave privada aparece no código — apenas os UIDs internos do Firebase Authentication.

---

## 1. Conferir o provedor E-mail/Senha

1. Acesse o [Console do Firebase](https://console.firebase.google.com/) e abra o projeto **calistenia-emerson-joselene**.
2. Em **Authentication** → **Sign-in method**, confirme que o provedor **E-mail/senha** está ativado.

---

## 2. UIDs legados já vinculados

Os UIDs das contas já criadas foram preenchidos em `js/app.js` (`LEGACY_DOCS`) e em `firestore.rules`:

- `5zzzIcMWdAamPhvT1wIZ8wx8EEA2` → `progress/emerson`
- `3YWqTdOR7qRpFF9LDYWsfd4om723` → `progress/joselene`

> Novos familiares podem criar a própria conta diretamente pelo botão **Criar conta** na tela de login do app.

---

## 3. Publicar as regras de segurança do Firestore

### Opção A — Pelo Console do Firebase (mais simples)
1. No menu lateral, clique em **Firestore Database** → aba **Regras** (Rules).
2. Copie todo o conteúdo do arquivo `firestore.rules` da raiz do repositório e cole no editor.
3. Clique em **Publicar**.

### Opção B — Via Firebase CLI
```bash
firebase login
firebase use calistenia-emerson-joselene
firebase deploy --only firestore:rules
```

---

## 4. Primeiro acesso com "Esqueci a senha"

1. Abra o site publicado após o `git push` e o deploy do GitHub Pages.
2. Na tela de login, clique em **Esqueci a senha**, informe seu e-mail e envie.
3. Abra o link recebido por e-mail e cadastre sua senha definitiva.
4. Faça login no app: na primeira entrada, o progresso legado de Calistenia é copiado automaticamente para `progress/{uid}` (com prefixo `calistenia:` e `schemaVersion: 2`), sem sobrescrever nada.
5. Preencha seu perfil inicial para receber a sugestão de nível na modalidade Academia.
