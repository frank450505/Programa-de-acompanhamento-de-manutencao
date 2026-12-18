# Manutenção do carro

App para acompanhar a manutenção dos seus carros: troca de óleo, pneus, freios, revisões e o que mais precisar.
Mostra o que está vencendo por km ou por data e soma quanto você já gastou.

Cada pessoa cria a própria conta com **e-mail e senha** e vê só os próprios carros.
O login e os dados ficam no [Supabase](https://supabase.com), e a página fica no GitHub Pages.
Para uso pessoal, os dois são gratuitos.

## Arquivos

| Arquivo | O que é |
| --- | --- |
| `index.html` | A página (visual e telas) |
| `app.js` | A lógica: login, cadastro, carros e serviços |
| `config.js` | Endereço e chave pública do seu projeto Supabase |
| `supabase/schema.sql` | Tabelas e regras de acesso do banco |
| `vendor/supabase-2.120.0.js` | Biblioteca oficial do Supabase (v2.120.0) |
| `versao-claude/index.html` | Versão anterior, feita para rodar dentro do claude.ai (login pela conta Claude). Não é usada pelo site. |

## Passo a passo

### 1. Criar o projeto no Supabase

1. Crie uma conta em https://supabase.com e clique em **New project**.
2. Escolha um nome, uma senha para o banco (guarde-a, mas ela **não** vai no app) e a região **South America (São Paulo)**.
3. Espere o projeto ficar pronto (1 ou 2 minutos).

### 2. Criar as tabelas

1. No menu do projeto, abra **SQL Editor** e clique em **New query**.
2. Cole todo o conteúdo de `supabase/schema.sql` e clique em **Run**.
3. Deve aparecer "Success. No rows returned".

### 3. Pegar o endereço e a chave

1. Abra **Project Settings > API** (ou o botão **Connect** no topo).
2. Copie a **Project URL** (algo como `https://abcdxyz.supabase.co`).
3. Copie a chave **anon / public** (ou **publishable**).
4. Abra `config.js` e cole os dois no lugar de `SEU-PROJETO` e `COLE_AQUI_A_CHAVE_ANON`.

> A chave anon é pública e pode ficar no site: quem protege os dados são as regras do `schema.sql`.
> **Nunca** use a chave `service_role` / `secret` no app.

### 4. Publicar no GitHub Pages

1. Envie estes arquivos para um repositório no GitHub.
2. No repositório, vá em **Settings > Pages**.
3. Em **Source**, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`, e salve.
4. Em 1 ou 2 minutos o site fica em `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`.

### 5. Ajustar os links dos e-mails

Os e-mails de confirmação de conta e de nova senha precisam voltar para o seu site:

1. No Supabase, abra **Authentication > URL Configuration**.
2. Em **Site URL**, coloque o endereço do seu site (o do passo 4).
3. Em **Redirect URLs**, adicione o mesmo endereço.

### 6. (Opcional) Ajustes de login

Em **Authentication > Sign In / Providers > Email**:

- **Confirm email** ligado (padrão): a pessoa precisa clicar no link do e-mail antes de entrar. Recomendado.
- **Minimum password length**: coloque 8, igual ao app.

O e-mail gratuito do Supabase envia poucas mensagens por hora. Para muitos usuários, configure um SMTP próprio em **Authentication > Emails > SMTP Settings**.

Para traduzir os e-mails, edite os modelos em **Authentication > Emails > Templates**.

## Como funciona o login

- **Criar conta**: e-mail e senha (mínimo de 8 caracteres). O Supabase manda um link de confirmação.
- **Entrar**: e-mail e senha. A sessão fica salva no navegador até você clicar em **Sair**.
- **Esqueci minha senha**: o Supabase manda um link. Ao abrir, o app pede a nova senha.
- As senhas nunca passam pelo app de forma legível: o Supabase as guarda criptografadas.

## Testar no computador

Abra um servidor simples na pasta e acesse `http://localhost:8000`:

```bash
python3 -m http.server 8000
```

Abrir o `index.html` direto com dois cliques também funciona, mas os links dos e-mails só voltam para o endereço configurado no passo 5.

## Excluir uma conta

O app não tem botão para isso. Para apagar um usuário e todos os dados dele, vá em **Authentication > Users** no Supabase e exclua o usuário: os carros e serviços somem junto.
