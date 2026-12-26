# Guia de instalação

Como rodar a DaskClinic numa máquina com Windows, do zero. Na primeira vez, leva perto de uma hora, quase toda de downloads.

O banco roda no Docker. A API e o front rodam no Node. Tudo fica só na sua máquina.

## 1. Instalar os programas

Abra o **PowerShell** (menu Iniciar, digite "PowerShell") e rode um comando de cada vez:

```powershell
winget install --id Git.Git -e
```

```powershell
winget install --id OpenJS.NodeJS.22 -e
```

```powershell
winget install --id Docker.DockerDesktop -e
```

Já tem algum deles? Pule o comando. O Node precisa ser o 22.22.2 ou mais novo.

Depois:

1. **Reinicie o computador.** O Docker precisa disso.
2. Abra o **Docker Desktop** e aceite os termos. Não é preciso criar conta. Espere aparecer "Engine running" no canto de baixo.
3. Abra um **PowerShell novo** e confira:

```powershell
git --version
node --version
npm --version
docker compose version
```

Cada linha responde com um número de versão. Se alguma der erro, veja os [problemas comuns](#problemas-comuns).

## 2. Baixar o projeto

O repositório é privado: aceite antes o convite que chegou por e-mail do GitHub. No PowerShell, vá até a pasta onde quer guardar o projeto e baixe:

```powershell
cd $HOME\Documents
git clone https://github.com/rodrisoares/daskclinic.git
cd daskclinic
```

Na primeira vez, o Git abre o navegador para você entrar no GitHub.

## 3. Subir o banco

Com o Docker Desktop aberto, na pasta `daskclinic`:

```powershell
docker compose up -d --wait
```

Na primeira vez ele baixa o PostgreSQL. No fim, aparece `Healthy`. O banco volta sozinho sempre que o Docker Desktop abrir.

Se aparecer que a porta 5432 está ocupada, veja [Porta 5432 ocupada](#porta-5432-ocupada).

## 4. Preparar a API

```powershell
cd backend
npm ci
npm run setup
```

O `npm ci` pode terminar falando em `vulnerabilities` e sugerir um `npm audit fix`. Não rode: não impede nada, e o comando mudaria as versões do projeto.

O `npm run setup` faz três coisas:

- cria o arquivo `backend/.env`, com uma senha e as chaves do login, tudo sorteado;
- cria no banco o usuário que a API usa;
- cria as tabelas.

Ele termina com `[setup] pronto`. Se o `.env` já existir, ele não muda nada no arquivo.

Depois, ponha os dados de exemplo:

```powershell
npm run seed
```

Ele cria oito clínicas, os documentos de exemplo, os avisos do sino e as contas para entrar, que estão em [Contas de exemplo](#contas-de-exemplo). Rodar de novo volta os exemplos ao original e não mexe no que você cadastrou.

## 5. Subir a API

Ainda na pasta `backend`:

```powershell
npm run start:dev
```

Espere aparecer `Nest application successfully started`: na primeira vez pode levar um minuto. Deixe esta janela aberta, porque fechar a janela desliga a API. Para conferir, abra <http://localhost:3002/api/health> no navegador. A resposta começa com `{"status":"ok"`.

## 6. Subir as telas

Abra **outra** janela do PowerShell:

```powershell
cd $HOME\Documents\daskclinic\frontend
npm ci
npm run dev
```

Deixe esta janela aberta também e abra <http://localhost:5173> no navegador.

**Deu certo se** aparecer o site de vendas da DaskClinic, com os preços no fim da seção "Perfis". Clique em "Entrar" e use uma das [contas de exemplo](#contas-de-exemplo) para ver o menu dela. As configurações da clínica, os serviços, os profissionais e os pacientes já funcionam; a agenda e outras telas ainda dizem "em construção". Em <http://localhost:5173/dev/componentes>, a seção "Conversa com a API" deve dizer que o banco está no ar.

Com tudo no ar, siga para [Agora teste](#agora-teste), no fim deste guia.

## Contas de exemplo

A senha de todas é `Modelo#2026`.

| E-mail | Quem é | O que acontece ao entrar |
|---|---|---|
| `ana.lima@exemplo.com` | titular da Clínica Modelo e da Clínica Modelo Jardins | escolhe a clínica |
| `fernanda.lopes@exemplo.com` | recepção da Clínica Modelo | vai direto ao Início |
| `carla.souza@exemplo.com` | profissional nas duas clínicas | escolhe a clínica e aceita os Termos de uso novos |
| `lucas.pereira@exemplo.com` | recepção da Clínica Modelo | precisa trocar a senha temporária, que vale 24 horas, e aceitar os Termos de uso e a Política de privacidade |
| `paulo.andrade@exemplo.com` | dono da Clínica Modelo, sem ser titular | vai direto ao Início |
| `beatriz.melo@exemplo.com` | profissional da Clínica Modelo | vai direto ao Início |
| `marina.castro@exemplo.com` | titular do Instituto Aurora, uma clínica nova | aceita o Contrato de tratamento de dados novo. O Início mostra "Continue de onde parou", que abre o passo a passo inicial |
| `marina.torres@exemplo.com` | profissional desativada da Clínica Modelo | não entra em nenhuma clínica, até ser reativada em Usuários |
| `renata.dias@exemplo.com` | titular do Espaço Bella Pele, com o pagamento atrasado há 3 dias | vê no Início o aviso do atraso, e tudo funciona |
| `sofia.martins@exemplo.com` | titular da Clínica Serena, em somente leitura | vê tudo, mas só muda as vagas, em Meu plano |
| `diego.nunes@exemplo.com` | recepção da Clínica Serena | vê a faixa de somente leitura |
| `larissa.prado@exemplo.com` | profissional da Clínica Serena | vê a faixa de somente leitura |
| `helena.rocha@exemplo.com` | titular do Studio Derme, cancelado há 2 dias | vê no Início as datas do cancelamento |
| `vera.campos@exemplo.com` | titular da Pele & Laser Moema, bloqueada | só vê a tela da clínica bloqueada |
| `bruno.teixeira@daskclinic.com.br` | super admin da plataforma | precisa configurar a verificação em duas etapas. Cuida de Clínicas, Planos e preços e Documentos |
| `julia.ramos@daskclinic.com.br` | atendente da plataforma | digita o código da verificação em duas etapas. Vê as clínicas, sem os valores |

**O código da Júlia:** num aplicativo autenticador, como o Google Authenticator, adicione uma conta pela chave `K5QWG3DJNZUWGZLYMFWXA3DFOJSXG5DF`. Sem o aplicativo, use um destes códigos de recuperação, que valem uma vez cada:

`X7PM-4QXB`, `9TFB-2KWC`, `H5NV-8RZA`, `Q63D-5MYF`, `W2XK-7PGN`, `R8B7-3HQN`, `M4TC-6WJS`, `C9KQ-2DXW`, `T5GH-8VBX`, `B3WY-7CFP`

**Convites:** a Clínica Modelo tem um pendente, da Marina Castro, e um vencido, da Tatiane Moura. Para ter o link, entre como Ana, abra Administração › Usuários e clique em "Reenviar convite", no da Marina, ou em "Enviar convite novo", no da Tatiane. O Espaço Vitta Estética espera a titular, Simone Barros: entre como Bruno, abra a clínica e reenvie o convite. O link sai na janela da API.

**Para repetir um teste,** como a senha temporária vencida do Lucas, a configuração do Bruno ou o aceite dos documentos, rode o `npm run seed` de novo: as contas voltam a este estado.

**Os e-mails** do sistema, como o do link para criar uma senha nova, não são enviados na sua máquina: o texto, com o link, aparece na janela da API.

**Para testar o cadastro de uma clínica,** abra <http://localhost:5173/cadastro> ou clique em "Testar 7 dias grátis" no site. O código e o link de confirmação aparecem na janela da API. Depois de confirmar, o passo a passo inicial prepara a clínica: horários, serviços e equipe.

**As clínicas de exemplo** mostram cada situação da assinatura:

| Clínica | Situação |
|---|---|
| Clínica Modelo | ativa, com 4 vagas |
| Clínica Modelo Jardins | em teste, com 2 vagas e 3 dias pela frente |
| Instituto Aurora | em teste de 7 dias, com 1 vaga |
| Espaço Bella Pele | atrasada, ainda no prazo extra |
| Clínica Serena | em somente leitura |
| Studio Derme | cancelada |
| Pele & Laser Moema | bloqueada |
| Espaço Vitta Estética | em teste, com o convite da titular pendente |

**Para testar os cadastros,** use a Clínica Modelo: ela já tem serviços, profissionais e pacientes de exemplo. A Ana muda tudo, a Fernanda cadastra pacientes e a Beatriz só consulta.

**Para testar o acesso de suporte,** entre como Júlia ou Bruno, abra a página de uma clínica e clique em "Entrar pelo acesso de suporte". Você vê o sistema como a pessoa escolhida, só para leitura, por 15 minutos. Os donos recebem um aviso no sino.

## No dia a dia

1. Abra o Docker Desktop.
2. Numa janela, na pasta `backend`: `npm run start:dev`.
3. Em outra, na pasta `frontend`: `npm run dev`.

Para desligar, aperte `Ctrl + C` em cada janela.

## Pegar uma versão nova

Desligue a API e as telas com `Ctrl + C`. Depois, na pasta `daskclinic`:

```powershell
git pull
docker compose up -d --wait
cd backend
npm ci
npm run setup
npm run seed
cd ..\frontend
npm ci
```

Se o `npm run setup` disser que faltam chaves no `backend/.env`, rode `npm run secrets` na pasta `backend`, cole no fim desse arquivo as linhas que ele mostrar e rode o `npm run setup` de novo.

E suba a API e as telas de novo.

## Recomeçar com o banco vazio

**Isto apaga todos os dados do banco do Docker, sem volta.** Com a API desligada, na pasta `daskclinic`:

```powershell
docker compose down -v
docker compose up -d --wait
cd backend
npm run setup
npm run seed
```

## Problemas comuns

### "A execução de scripts foi desabilitada neste sistema"

O Windows bloqueou o `npm`. Rode uma vez, responda `S` e tente de novo:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

### O comando não é reconhecido (`git`, `node`, `docker`)

Feche o PowerShell e abra outro: a janela antiga não conhece os programas novos. Se continuar, reinicie o computador.

### "error during connect" ou "Cannot connect to the Docker daemon"

O Docker Desktop está fechado ou ainda abrindo. Abra e espere "Engine running". Se ele reclamar do WSL, rode `wsl --update` e reinicie o computador.

### Porta 5432 ocupada

Aparece como `ports are not available` ou `port is already allocated` no passo 3, ou como `senha recusada para o papel "postgres"` no passo 4. Já há outro PostgreSQL na máquina. Ponha o do projeto em outra porta, na pasta `daskclinic`:

```powershell
Set-Content -Path .env -Value "DB_PORT=5434" -Encoding ascii
docker compose up -d --wait
```

E siga do passo 4. Se o `backend/.env` já existia, troque nele o `5432` por `5434` nas duas URLs antes.

### "o Postgres não respondeu"

O banco está desligado. Abra o Docker Desktop e, na pasta `daskclinic`, rode `docker compose up -d --wait`.

### A API ou as telas dizem que a porta está em uso

A 3002 ou a 5173 já está ocupada, quase sempre por outra janela em que o projeto ficou aberto. Procure a janela e aperte `Ctrl + C` nela.

### A tela diz "Sem conexão com o servidor"

A API não está no ar, ou ainda está subindo. Confira a janela do passo 5 e o endereço <http://localhost:3002/api/health>.

### O `npm run seed` diz "Faltam migrations neste banco"

O projeto foi atualizado, e o banco ainda não. Na pasta `backend`, rode `npm run setup` e depois `npm run seed` de novo.

### Outra coisa

Mande uma foto da janela do PowerShell inteira, com o comando e a mensagem. **Não mande o arquivo `.env`:** ele tem senhas.

## Agora teste

O roteiro fica na página [Teste manual da DaskClinic](https://claude.ai/artifact/WwWvh9pCmDb98Hai58YdK9). Ela só abre para quem recebeu o convite: entre no claude.ai com a sua conta.

Siga os passos na ordem e marque cada um como OK, Bug, Layout, Texto, Ideia ou Pular. O seu nome aparece ao lado do que você marcar. A primeira parte do roteiro é a própria instalação, então anote também o que faltou ou confundiu neste guia.
