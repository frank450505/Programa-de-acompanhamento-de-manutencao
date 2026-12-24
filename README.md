# Manutenção do carro

App para acompanhar a manutenção dos seus carros: troca de óleo, pneus, freios, revisões e o que mais precisar.
Mostra o que está vencendo por km ou por data e soma quanto você já gastou.
A tela **Vencidos** reúne, de todos os carros, os serviços atrasados e os que vencem em breve (até 1.000 km ou 30 dias).

Só entra quem o administrador autorizar: cada pessoa recebe um **e-mail e senha** e vê só os próprios carros.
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
| `sw.js` | Guarda os arquivos do app no aparelho para abrir sem internet |
| `manifest.webmanifest`, `icons/` | Nome, cores e ícones do app instalado no celular |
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

### 6. Fechar o cadastro: só entra quem você autorizar

O app não tem botão de "Criar conta". Para que ninguém consiga se cadastrar por fora do app, feche o cadastro no Supabase:

1. Abra **Authentication > Sign In / Providers**.
2. Desligue **Allow new users to sign up** e clique em **Save**.

### 7. Criar a conta de cada pessoa

1. Abra **Authentication > Users** e clique em **Add user > Create new user**.
2. Digite o e-mail e uma senha (mínimo de 8 caracteres).
3. Deixe marcado **Auto Confirm User** e clique em **Create user**.
4. Passe o e-mail e a senha para a pessoa.

Para tirar o acesso de alguém, exclua o usuário na mesma tela: os carros e serviços dele são apagados junto.

### Trocar a senha de alguém

O e-mail gratuito do Supabase só entrega mensagens para a equipe do projeto, então o link de "nova senha" não chega para os outros usuários. Troque a senha pelo **SQL Editor**:

```sql
update auth.users
set encrypted_password = extensions.crypt('NOVA_SENHA', extensions.gen_salt('bf')),
    email_confirmed_at = coalesce(email_confirmed_at, now())
where email = lower('email@da.pessoa');
```

Depois apague essa consulta do histórico do SQL Editor, porque a senha fica salva nela.

## Atualizações do banco

Se você criou as tabelas antes de uma atualização do app, rode no **SQL Editor** o comando da atualização:

- **Data da última atualização do km** (dezembro de 2026):

```sql
alter table public.cars add column if not exists km_at timestamptz;
```

Rodar o `schema.sql` inteiro de novo também funciona: ele não apaga dados.

## Como funciona o login

- **Contas**: só o administrador cria, no painel do Supabase (passo 7).
- **Entrar**: e-mail e senha. A sessão fica salva no navegador até a pessoa clicar em **Sair**.
- **Esqueci minha senha**: a pessoa fala com o administrador, que troca a senha (veja acima).
- As senhas nunca passam pelo app de forma legível: o Supabase as guarda criptografadas.

## Instalar no celular ou no computador (como app)

O site pode ser instalado na tela inicial e abre em tela cheia, como um app. Os dados e o login são os mesmos do site, e as atualizações chegam sozinhas.

- **iPhone / iPad:** abra o site no **Safari**, toque em **Compartilhar** (quadrado com seta para cima) e depois em **Adicionar à Tela de Início**.
- **Android:** abra no **Chrome**, toque no botão **Instalar** que aparece no aviso do app ou, no menu **⋮**, em **Instalar app** (ou **Adicionar à tela inicial**).

- **Computador (Windows, Mac ou Linux), no Chrome ou no Edge:** clique no ícone de **instalar** no fim da barra de endereço (um monitor com uma seta) ou, no menu **⋮**, em **Transmitir, salvar e compartilhar > Instalar página como app** (Chrome) ou **Aplicativos > Instalar este site como um aplicativo** (Edge). O app abre numa janela própria e ganha atalho no menu Iniciar ou na pasta Aplicativos.
- **Mac, no Safari:** menu **Arquivo > Adicionar ao Dock**.
- O Firefox não instala sites como app; use o Chrome ou o Edge.

O app mostra esse passo a passo num aviso na parte de baixo da tela. Os ícones ficam em `icons/` e o nome e as cores em `manifest.webmanifest`.

## Usar sem internet

Depois de entrar uma vez com internet, o app abre e funciona sem conexão (instalado ou no navegador):

- Os arquivos do app ficam guardados no aparelho (`sw.js`).
- Uma cópia dos seus carros e serviços fica salva no aparelho e aparece quando não há internet. Uma faixa avisa "Sem internet" e mostra de quando é a cópia.
- O que você registrar sem internet entra numa fila e é enviado sozinho quando a conexão volta, na ordem em que foi feito.
- Se o login expirar enquanto estava sem internet, o app pede para entrar de novo e então envia a fila.
- **Sair** apaga a cópia e a fila deste aparelho. Com alterações ainda não enviadas, o app não deixa sair sem internet, para não perdê-las.
- O primeiro acesso em cada aparelho precisa de internet.

## Testar no computador

Abra um servidor simples na pasta e acesse `http://localhost:8000`:

```bash
python3 -m http.server 8000
```

Abrir o `index.html` direto com dois cliques também funciona, mas os links dos e-mails só voltam para o endereço configurado no passo 5.

## Excluir uma conta

O app não tem botão para isso. Para apagar um usuário e todos os dados dele, vá em **Authentication > Users** no Supabase e exclua o usuário: os carros e serviços somem junto.
