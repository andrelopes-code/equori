# Instalar e manter o equori

O equori roda em uma de três formas. Cada forma tem os próprios comandos para atualizar, voltar de versão e fazer manutenção.

## A forma desta instalação {#forms}

- Docker Compose, no Linux e no macOS. O comando de instalação `install.sh` a grava na pasta `~/equori`, com `compose.yaml` e `.env`.
- Windows. O comando de instalação `install.ps1` a grava em `%LOCALAPPDATA%\equori`. Um ícone na área de notificação mostra que ela roda.
- Homebrew ou um contêiner, instalados à mão como o README mostra.

O guia de cada sistema traz cada passo e cada mensagem de erro:

- [Linux](https://github.com/andrelopes-code/equori/blob/main/docs/install/linux.pt-BR.md)
- [macOS](https://github.com/andrelopes-code/equori/blob/main/docs/install/macos.pt-BR.md)
- [Windows](https://github.com/andrelopes-code/equori/blob/main/docs/install/windows.pt-BR.md)

## Guarde a chave secreta à parte {#secret-key}

A chave secreta protege as conexões bancárias, o segundo fator e a senha das cópias. O backup não a contém.

- Docker Compose: a chave fica no arquivo `.env`.
- Windows: a chave fica no arquivo `data\secret.key`.
- Homebrew e um contêiner: a chave fica em `secret.key`, na pasta de dados.

Copie esse arquivo para um lugar longe dos backups, como um gerenciador de senhas.

## Atualizar {#upgrade}

Com a verificação de novas versões ligada, a visão geral mostra um aviso quando existe uma versão nova. O botão **Como atualizar** do aviso mostra os comandos de cada forma.

Docker Compose, em um terminal:

```sh
curl -fsSL https://github.com/andrelopes-code/equori/releases/latest/download/install.sh | sh
```

Windows, no PowerShell:

```powershell
irm https://github.com/andrelopes-code/equori/releases/latest/download/install.ps1 | iex
```

Os dados ficam. Antes de alterar o banco, o equori grava um backup `pre-migration-<data>-s<N>.dump`. Os 3 últimos ficam.

## Voltar à versão anterior {#going-back}

1. Execute o comando de instalação da versão anterior. Troque `latest/download` por `download/v<versão>`, como `download/v1.0.0`.
2. Quando o comando termina com o endereço, o equori roda essa versão. Os passos terminam aqui.
3. Caso contrário, o log diz "database schema is newer than this binary". Ele também diz "knows up to <N>".
4. Liste os backups e escolha o `pre-migration-<data>-s<número>.dump` mais recente cujo número seja no máximo `<N>`.
5. Pare o equori, restaure esse arquivo e inicie o equori de novo, com os comandos abaixo.

Docker Compose, em `~/equori`:

```sh
docker compose run --rm --no-deps --entrypoint ls app /backups
docker compose stop app
docker compose run --rm app restore /backups/<arquivo>
docker compose start app
```

Windows, no PowerShell. Depois abra "equori" pelo menu Iniciar:

```powershell
cd "$env:LOCALAPPDATA\equori"
Get-ChildItem data\backups\pre-migration-*
.\equori-cli.exe stop
.\equori-cli.exe restore data\backups\<arquivo>
```

O banco volta ao momento anterior à atualização. Os registros feitos depois da atualização se perdem.

## Comandos do dia a dia {#commands}

Docker Compose, em `~/equori`:

- Parar e iniciar: `docker compose stop`, `docker compose start`.
- Ler o log: `docker compose logs app`.
- Fazer backup agora: `docker compose exec app equori backup`.
- Definir uma senha nova para um usuário: `docker compose exec app equori user set-password --email <email>`.

Windows, no PowerShell, em `%LOCALAPPDATA%\equori`:

- Parar: `.\equori-cli.exe stop`, ou "Sair" no menu do ícone. Iniciar: "equori" no menu Iniciar.
- Ler o log: `Get-Content data\log\equori.log -Tail 50`.
- Fazer backup agora: `.\equori-cli.exe backup`.
- Definir uma senha nova para um usuário: `.\equori-cli.exe user set-password --email <email>`.

## Onde ficam os backups e as cópias {#backups}

- Docker Compose: os backups ficam no volume `backups`. As cópias criptografadas ficam na pasta `copies`, ao lado do `compose.yaml`. `EQUORI_COPY_FOLDER` no `.env` escolhe outra pasta.
- Windows: os backups ficam em `data\backups`.

Veja as datas e defina a senha das cópias em [Configurações](/settings), no painel **Backup**. Quando um backup ou uma cópia atrasa, veja [Solução de problemas](/help/troubleshooting).

## Remover o equori {#remove}

- Docker Compose: `docker compose down` mantém os dados. `docker compose down -v` também apaga o banco e os backups.
- Windows: Configurações → Apps → equori. A remoção pergunta se apaga os dados. A resposta padrão os mantém.
