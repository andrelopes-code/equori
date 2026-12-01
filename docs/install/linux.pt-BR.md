English: [linux.md](linux.md)

# Instalar o equori no Linux

Um comando instala o equori com Docker Compose na pasta `~/equori`. O mesmo comando o atualiza depois.

## Requisitos

- Docker Engine com o plugin Compose: <https://docs.docker.com/engine/install/>.
- Um usuário que executa o Docker sem `sudo`: <https://docs.docker.com/engine/install/linux-postinstall/>.
- Um processador de 64 bits: x86 (amd64) ou Arm (arm64).

Os dois comandos abaixo imprimem uma versão, sem `sudo`, quando o Docker está pronto:

```sh
docker compose version
docker version --format '{{.Server.Version}}'
```

## Instalação

Execute em um terminal:

```sh
curl -fsSL https://github.com/andrelopes-code/equori/releases/latest/download/install.sh | sh
```

O comando imprime uma linha por etapa: `Docker`, `Arquivos da versão <versão>`, `Imagem`, `Contêineres` e `Resposta na porta <porta>`. O download da imagem é a etapa mais longa. A saída termina com:

```text
O equori está instalado em /home/<usuário>/equori.
Endereço: http://127.0.0.1:8080/setup#token=<token>
```

A porta é a primeira livre entre 8080 e 8099. O comando grava estes arquivos em `~/equori`:

| Arquivo | Conteúdo |
|---|---|
| `compose.yaml` | Os serviços `app` (equori) e `db` (PostgreSQL 18). Cada atualização o substitui. |
| `.env` | A senha do banco, a porta e a chave secreta. Nenhuma atualização o altera. |
| `env.example` | Todas as variáveis que o `.env` aceita, com a descrição de cada uma ([configuration.pt-BR.md](configuration.pt-BR.md)). |
| `copies/` | As cópias criptografadas dos backups ([backup.md](../operations/backup.md)). |
| `install.log` | A saída dos comandos do Docker da última execução. |

Copie o `.env` agora para um lugar longe dos backups, como um gerenciador de senhas ou outro disco. Ele contém a chave secreta. Sem a chave, o equori não lê as conexões bancárias, o segundo fator nem a senha das cópias que guarda.

## Primeiro acesso

Em um computador com ambiente gráfico, o navegador abre o endereço. Caso contrário, copie o endereço da saída.

O endereço responde apenas no computador que executa o equori (`127.0.0.1`). Em um servidor sem navegador, abra um túnel SSH a partir de outro computador e abra o endereço nele:

```sh
ssh -L 8080:127.0.0.1:8080 <usuário>@<servidor>
```

Troque os dois `8080` pela porta do endereço. Acesso pelo celular, pela rede local ou por um domínio: [remote-access.md](../operations/remote-access.md).

O formulário cria o primeiro usuário, um administrador: email, senha de pelo menos 12 caracteres, idioma, região, moeda base, nome do livro, fuso horário e a verificação de novas versões. O token do endereço vale até esse usuário existir. Enquanto nenhum usuário existe, uma nova execução do comando de instalação imprime o endereço de novo.

## Atualização

Com a verificação de novas versões ligada, a visão geral de um administrador mostra um aviso quando existe uma versão nova. O botão **Como atualizar** do aviso mostra o comando abaixo.

Execute o comando de instalação de novo, de qualquer pasta:

```sh
curl -fsSL https://github.com/andrelopes-code/equori/releases/latest/download/install.sh | sh
```

- A segunda etapa nomeia as duas versões: `Versão 1.0.0 → 1.1.0`. `Versão 1.1.0, já instalada` significa que não existe versão mais nova.
- Os dados ficam. Antes de alterar o banco, o equori grava o backup `pre-migration-<data>-s<N>.dump` no volume `backups`. Os 3 últimos ficam.
- O `.env` fica como está. O `compose.yaml` passa a ser o arquivo da versão nova. Uma alteração sua nos serviços vai em `compose.override.yaml`, em `~/equori`: o Docker Compose aplica esse arquivo sobre o `compose.yaml`, e o comando nunca o grava.

Uma versão específica troca `latest/download` por `download/v<versão>`:

```sh
curl -fsSL https://github.com/andrelopes-code/equori/releases/download/v1.0.0/install.sh | sh
```

`docker compose exec app equori version`, em `~/equori`, imprime a versão em uso na primeira linha.

## Voltar à versão anterior

1. Execute o comando de instalação da versão anterior, com `<versão>` trocado pelo número dela, como `1.0.0`:

   ```sh
   curl -fsSL https://github.com/andrelopes-code/equori/releases/download/v<versão>/install.sh | sh
   ```

   Quando a saída termina com o endereço, o equori está na versão anterior e os passos abaixo não são necessários.

2. Quando a atualização alterou o banco, a versão anterior o recusa. O comando espera 180 segundos e para com `O equori não respondeu`. As linhas de log acima da mensagem contêm:

   ```text
   database schema is newer than this binary: database at version <M>, this binary knows up to <N>
   ```

3. Em `~/equori`, liste os backups:

   ```sh
   docker compose run --rm --no-deps --entrypoint ls app /backups
   ```

4. Escolha o arquivo `pre-migration-<data>-s<número>.dump` mais recente cujo número seja no máximo `<N>`, o número depois de "knows up to".

5. Restaure-o, com `<arquivo>` trocado pelo nome dele, e inicie o equori:

   ```sh
   docker compose stop app
   docker compose run --rm app restore /backups/<arquivo>
   docker compose start app
   ```

O banco volta ao momento anterior à atualização. Os registros feitos depois da atualização se perdem.

## Comandos do dia a dia

Cada comando roda em `~/equori` (`cd ~/equori`).

| Tarefa | Comando |
|---|---|
| Parar o equori | `docker compose stop` |
| Iniciar o equori | `docker compose start` |
| Estado dos serviços | `docker compose ps` |
| Log | `docker compose logs app` |
| Versão em uso | `docker compose exec app equori version` |
| Backup agora, no volume `backups` | `docker compose exec app equori backup` |
| Copiar um backup para `~/equori` | `docker compose cp app:/backups/<arquivo> .` |
| Definir uma senha nova para um usuário | `docker compose exec app equori user set-password --email <email>` |
| Remover o segundo fator de um usuário | `docker compose exec app equori user reset-second-factor --email <email>` |
| Imprimir a chave secreta | `docker compose exec app equori secrets key` |

Quando o serviço do Docker inicia com o computador, ele inicia os dois serviços de novo, a menos que `docker compose stop` os tenha parado. Backups, cópias e restauração: [backup.md](../operations/backup.md).

## Remoção

Em `~/equori`:

- `docker compose down` remove os contêineres e mantém os dados. O comando de instalação instala de novo sobre os mesmos dados.
- `docker compose down -v` também apaga os volumes: o banco, os backups e o volume `appdata`. Nada os recupera.

Depois de `docker compose down -v`, `rm -rf ~/equori` apaga o `.env` e as cópias.

## Solução de problemas

Toda parada do comando de instalação termina com a linha `Como resolver: <link>`, que abre uma entrada abaixo. Cada entrada cita a mensagem e dá a correção.

### I1 Docker ausente

Mensagem: "O Docker não está instalado ou não está no PATH. Instale o Docker e execute este comando de novo."

Correção: Instale o Docker Engine e o plugin Compose como em [Requisitos](#requisitos) e execute o comando de instalação de novo.

### I2 Docker sem resposta

Mensagem: "O Docker não responde. Abra o Docker Desktop ou, no Linux, inicie o serviço docker e inclua o usuário no grupo docker."

Correção:

1. Inicie o serviço e inclua o usuário no grupo `docker`:

   ```sh
   sudo systemctl enable --now docker
   sudo usermod -aG docker "$USER"
   ```

2. Saia da sessão e entre de novo: o grupo vale apenas para uma sessão nova.
3. Confira que `docker info` roda sem `sudo` e execute o comando de instalação de novo.

### I3 Docker Compose v2 ausente

Mensagem: "O Docker Compose v2 está ausente: docker compose version falha. Instale o plugin Compose."

Correção: Instale o pacote `docker-compose-plugin` do repositório do Docker (<https://docs.docker.com/compose/install/linux/>). Quando `docker compose version` imprimir uma versão, execute o comando de instalação de novo.

### I5 compose.yaml sem .env

Mensagem: "<pasta> tem compose.yaml sem .env: uma instalação feita sem este script. Grave o .env com a senha do banco dessa instalação; o guia mostra como."

Causa: a pasta contém uma instalação feita à mão. Uma senha nova não abre o banco dela, por isso o comando não grava `.env` ali.

Correção, nessa pasta:

1. Baixe o modelo e copie-o para `.env`:

   ```sh
   curl -fsSLo env.example https://github.com/andrelopes-code/equori/releases/latest/download/env.example
   cp env.example .env
   chmod 600 .env
   ```

2. No `.env`, defina `POSTGRES_PASSWORD` com a senha dessa instalação. As instruções manuais do README usavam `change-me`. Uma instalação sem a variável usa `equori`.
3. Defina `EQUORI_SECRET_KEY` com a saída de `openssl rand -base64 32`.
4. Defina `EQUORI_PORT=8080`.
5. Execute o comando de instalação de novo.

### I6 Falha no download

Mensagem: "O download de <url> falhou. Verifique a conexão com a internet e execute este comando de novo."

Correção: Confira que `curl -fsSI https://github.com` responde e execute o comando de instalação de novo.

### I7 Nenhuma porta livre

Mensagem: "As portas 8080 a 8099 estão todas em uso. Encerre um programa que use uma delas e execute este comando de novo."

Correção: `sudo ss -ltnp | grep ':80[89][0-9] '` lista os programas nessas portas. Encerre um deles e execute o comando de instalação de novo.

### I8 equori sem resposta

Mensagem: "O equori não respondeu em http://127.0.0.1:<porta>/healthz em 180 segundos; as últimas linhas do log estão acima."

Correção: As linhas de log acima da mensagem nomeiam a causa. `docker compose logs app`, em `~/equori`, as imprime de novo. As entradas abaixo cobrem as causas frequentes; "database schema is newer than this binary" está em [Voltar à versão anterior](#voltar-à-versão-anterior).

### C1 Configuração inválida

Mensagem: `invalid configuration (docs/install/configuration.md):`, seguida de uma linha por variável inválida.

Correção: Corrija essas linhas do `.env` e execute `docker compose up -d`. [configuration.pt-BR.md](configuration.pt-BR.md) lista cada variável e os valores aceitos.

### C2 Variável desconhecida

Mensagem: `environment variable unknown`, com o nome da variável.

Correção: O equori inicia e ignora a variável. Corrija o nome dela no `.env` e execute `docker compose up -d`.

### C3 Banco inacessível

Mensagem: `cannot connect to the database of EQUORI_DATABASE_URL`

Correção: `docker compose ps db` mostra o estado do serviço do banco; ele deve ler `healthy`. Um `POSTGRES_PASSWORD` alterado no `.env` depois da primeira partida não altera a senha dentro do banco: volte ao valor anterior e execute `docker compose up -d`.

### C4 Porta em uso

Mensagem, do Docker em `docker compose up -d`: `port is already allocated` ou `address already in use`.

Correção: Outro programa ocupou a porta de `EQUORI_PORT`. Defina uma porta livre no `.env` e execute `docker compose up -d`. O endereço do equori passa a usar essa porta.

### C5 Chave secreta ausente

Mensagem: `EQUORI_SECRET_KEY is not set: bank connections, the second factor and the copy password are unavailable`

Correção: O `.env` não tem a chave, como em uma instalação feita à mão. Defina `EQUORI_SECRET_KEY` com a saída de `openssl rand -base64 32` e execute `docker compose up -d`.
