# Integra Dados | Gestão de informações

Aplicacao de automacao de dados com frontend HTML/CSS/JS, API Node.js e SQLite.

## Executar localmente

1. Instale o Node.js LTS: https://nodejs.org/
2. No terminal, entre na pasta `frontend/automacao`.
3. Instale as dependencias:

```bash
npm install
```

4. Inicie a API:

```bash
npm start
```

5. Abra `http://localhost:3000`.

O banco sera criado automaticamente em `data/fluxo.sqlite`. Essa pasta esta ignorada pelo Git para nao versionar os dados locais.

## Estado atual nesta máquina

Esta máquina não possui Node.js instalado. Por isso, o frontend está configurado em modo local e usa `localStorage`; a integração SQLite/Node permanece documentada e preparada, mas desativada em `script.js` por `ENABLE_SQLITE = false`.

## Retomar em outra máquina

Na outra máquina, dentro de `frontend/automacao`:

```bash
npm install
npm start
```

Depois, abra `http://localhost:3000`. Para ativar login e SQLite, altere `ENABLE_SQLITE` para `true` em `script.js`. O servidor criará `data/fluxo.sqlite` automaticamente.

## Estrutura principal

```text
automacao/
├── index.html       # Aplicação principal
├── styles.css       # Interface responsiva
├── script.js        # Regras da aplicação
├── server.js        # API, autenticação e SQLite
├── package.json     # Dependências e comandos
└── data/            # Banco SQLite local (não versionado)
```

## API

- `POST /api/auth/register` cria uma conta.
- `POST /api/auth/login` inicia uma sessao.
- `GET /api/workspaces` lista os workspaces do usuario autenticado.
- `POST /api/workspaces` cria um workspace.
- `PUT /api/workspaces/:id` salva campos e registros.
- `DELETE /api/workspaces/:id` remove um workspace.

O frontend usa um token de sessao no navegador e envia os dados para o SQLite por meio dessas rotas quando `ENABLE_SQLITE` está ativo.
