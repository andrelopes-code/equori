English: [windows.md](windows.md)

# Instalar o equori no Windows

Um comando instala o equori na pasta `%LOCALAPPDATA%\equori`, sem Docker e sem direitos de administrador. O mesmo comando o atualiza depois. Quem usa Docker segue [Docker no Windows](#docker-no-windows).

## Requisitos

- Windows 10 versão 1803 ou mais recente, ou Windows 11.
- Um processador x64, ou um processador Arm pela emulação x64 do Windows.
- Controle Inteligente de Aplicativos desligado: ele bloqueia o equori, que não tem assinatura digital ([w5](#w5-smart-app-control-ligado)).

## Instalação

Abra o PowerShell pelo menu Iniciar e execute:

```powershell
irm https://github.com/andrelopes-code/equori/releases/latest/download/install.ps1 | iex
```

O comando imprime uma linha por etapa: `Verificações`, `Download`, `SHA-256`, `Arquivos`, `Atalhos` e `Início`. `SHA-256` compara o download com o `SHA256SUMS` da versão. A saída termina com:

```text
O equori está instalado.
  Endereço     http://127.0.0.1:8080/setup#token=<token>
  Pasta        C:\Users\<usuário>\AppData\Local\equori
  Abrir        Menu Iniciar → equori, ou o ícone na bandeja
  Atualizar    execute de novo o mesmo comando
  Desinstalar  Configurações → Apps → equori
```

Duas variáveis, definidas na mesma janela do PowerShell antes do comando, o alteram:

- `$env:EQUORI_DIR = 'D:\equori'` instala em outra pasta.
- `$env:EQUORI_LANG = 'pt-BR'` imprime o comando em português; `'en'` imprime em inglês. Sem a variável, o idioma do Windows decide.

A pasta contém:

| Caminho | Conteúdo |
|---|---|
| `equori.exe` | O equori, com o ícone na área de notificação (bandeja) |
| `equori-cli.exe` | Os comandos do terminal ([Comandos do dia a dia](#comandos-do-dia-a-dia)) |
| `postgresql\` | O PostgreSQL 18 |
| `install.ps1` | O comando de instalação desta versão; a remoção o executa |
| `data\` | O banco, `equori.env`, `secret.key`, `backups\` e o log `log\equori.log`. Nenhuma atualização o altera. |

Copie `data\secret.key` agora para um lugar longe dos backups, como um gerenciador de senhas ou outro disco. Sem a chave, o equori não lê as conexões bancárias, o segundo fator nem a senha das cópias que guarda.

## Primeiro acesso

O navegador abre o endereço. O formulário cria o primeiro usuário, um administrador: email, senha de pelo menos 12 caracteres, idioma, região, moeda base, nome do livro, fuso horário e a verificação de novas versões.

O equori responde apenas neste computador (`127.0.0.1`). Acesso pelo celular: [remote-access.md](../operations/remote-access.md).

## Uso diário

O ícone da bandeja tem um menu:

- **Abrir equori** abre o equori no navegador. Um clique no ícone faz o mesmo.
- **Iniciar com o Windows** inicia o equori ao entrar no Windows. A primeira instalação o liga. Configurações → Apps → Inicialização mostra o mesmo interruptor.
- **Sair** para o equori e o PostgreSQL dele.

Depois de **Sair**, a entrada **equori** do menu Iniciar o inicia de novo. Uma segunda partida abre o navegador no equori em execução. Para usar o equori em uma janela própria, abra-o no Edge ou no Chrome e escolha "Instalar este site como um aplicativo".

### Comandos do dia a dia

Os comandos rodam no PowerShell, na pasta da instalação:

```powershell
cd "$env:LOCALAPPDATA\equori"
```

| Tarefa | Comando |
|---|---|
| Versão em uso | `.\equori-cli.exe version` |
| Backup agora, em `data\backups` | `.\equori-cli.exe backup` |
| Parar o equori, esperando até 90 segundos | `.\equori-cli.exe stop` |
| Definir uma senha nova para um usuário | `.\equori-cli.exe user set-password --email <email>` |
| Remover o segundo fator de um usuário | `.\equori-cli.exe user reset-second-factor --email <email>` |
| Imprimir a chave secreta | `.\equori-cli.exe secrets key` |
| Últimas linhas do log | `Get-Content data\log\equori.log -Tail 50` |

Restauração de um backup: [Voltar à versão anterior](#voltar-à-versão-anterior), passo 5. Backups e cópias: [backup.md](../operations/backup.md).

### Outra porta

O equori escuta em `127.0.0.1:8080`. Para outra porta:

1. Grave a linha `EQUORI_HTTP_ADDR=127.0.0.1:8081` em `data\equori.env`:

   ```powershell
   Add-Content -Encoding ASCII "$env:LOCALAPPDATA\equori\data\equori.env" 'EQUORI_HTTP_ADDR=127.0.0.1:8081'
   ```

2. Escolha **Sair** no menu da bandeja e abra **equori** pelo menu Iniciar.

Todas as variáveis: [configuration.pt-BR.md](configuration.pt-BR.md).

## Atualização

Com a verificação de novas versões ligada, a visão geral de um administrador mostra um aviso quando existe uma versão nova. O botão **Como atualizar** do aviso mostra o comando abaixo.

Execute o comando de instalação de novo:

```powershell
irm https://github.com/andrelopes-code/equori/releases/latest/download/install.ps1 | iex
```

- A primeira linha nomeia as duas versões: `equori 1.1.0 · atualização de 1.0.0 em <pasta>`. A etapa `Parada` para o equori em execução.
- A saída termina com `O equori foi atualizado para 1.1.0.` `O equori 1.1.0 já está instalado em <pasta>.` significa que não existe versão mais nova.
- Os dados ficam. Antes de alterar o banco, o equori grava o backup `pre-migration-<data>-s<N>.dump` em `data\backups`. Os 3 últimos ficam.
- O estado de **Iniciar com o Windows** fica como estava.

Uma versão específica troca `latest/download` por `download/v<versão>`:

```powershell
irm https://github.com/andrelopes-code/equori/releases/download/v1.0.0/install.ps1 | iex
```

A opção `-Reinstall` instala a mesma versão de novo e repara os arquivos do programa:

```powershell
& ([scriptblock]::Create((irm https://github.com/andrelopes-code/equori/releases/latest/download/install.ps1))) -Reinstall
```

## Voltar à versão anterior

1. Execute o comando de instalação da versão anterior, com `<versão>` trocado pelo número dela, como `1.0.0`:

   ```powershell
   irm https://github.com/andrelopes-code/equori/releases/download/v<versão>/install.ps1 | iex
   ```

   Quando a saída termina com `O equori foi atualizado para <versão>.`, o equori está na versão anterior e os passos abaixo não são necessários.

2. Quando a atualização alterou o banco, a versão anterior o recusa. O comando espera 120 segundos e para com [w9](#w9-equori-nao-inicia). As linhas de log acima da mensagem contêm:

   ```text
   database schema is newer than this binary: database at version <M>, this binary knows up to <N>
   ```

3. Liste os backups:

   ```powershell
   cd "$env:LOCALAPPDATA\equori"
   Get-ChildItem data\backups\pre-migration-*
   ```

4. Escolha o arquivo `pre-migration-<data>-s<número>.dump` mais recente cujo número seja no máximo `<N>`, o número depois de "knows up to".

5. Pare o equori e restaure o arquivo, com `<arquivo>` trocado pelo nome dele:

   ```powershell
   .\equori-cli.exe stop
   .\equori-cli.exe restore data\backups\<arquivo>
   ```

6. Abra **equori** pelo menu Iniciar.

O banco volta ao momento anterior à atualização. Os registros feitos depois da atualização se perdem.

## Remoção

Configurações → Apps → equori → Desinstalar para o equori e remove os arquivos do programa, a entrada do menu Iniciar e **Iniciar com o Windows**. Depois pergunta:

```text
Apagar os dados em <pasta>\data, backups incluídos? [s/N]
```

A resposta padrão, Não, mantém `<pasta>\data`. Uma instalação posterior na mesma pasta o usa.

A mesma remoção roda pelo PowerShell. `-KeepData` mantém os dados sem perguntar; `-Yes` os apaga sem perguntar:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\equori\install.ps1" -Uninstall -KeepData
```

Quando um programa segura um arquivo da pasta, a remoção lista até cinco caminhos e para. Feche os programas que os usam e execute a remoção de novo.

## Limites

- O Controle Inteligente de Aplicativos bloqueia o `equori.exe`, porque a versão não tem assinatura digital. O comando para em [w5](#w5-smart-app-control-ligado). O equori roda apenas com o Controle Inteligente de Aplicativos desligado.
- O comando não mostra aviso do SmartScreen. O aviso aparece quando um navegador baixa o zip da versão no lugar do comando.

## Solução de problemas

Toda parada do comando de instalação imprime o erro, a correção e um link para uma entrada abaixo. `{dir}`, `{url}`, `{port}`, `{process}`, `{ver}`, `{arch}` e `{error}` representam valores que o comando imprime.

### w1 Windows antigo

Erro: "O equori precisa do Windows 10 versão 1803 ou mais recente; este computador usa {ver}."

Correção: Atualize o Windows em Configurações → Windows Update e execute o comando de novo.

### w2 Processador sem suporte

Erro: "O equori roda em processadores x64 e Arm; este computador informa {arch}."

Correção: Use um computador com processador x64 ou Arm. O Windows de 32 bits não executa o equori.

### w3 Pasta sem escrita

Erro: "{dir} não aceita arquivos novos."

Correção: Escolha outra pasta e execute o comando de novo na mesma janela:

```powershell
$env:EQUORI_DIR = 'D:\equori'
irm https://github.com/andrelopes-code/equori/releases/latest/download/install.ps1 | iex
```

### w4 Porta em uso

Erro: "A porta {port} está em uso por {process}."

Correção: Feche esse programa ou mova o equori para outra porta:

```powershell
New-Item -ItemType Directory -Force "$env:LOCALAPPDATA\equori\data" | Out-Null
Add-Content -Encoding ASCII "$env:LOCALAPPDATA\equori\data\equori.env" 'EQUORI_HTTP_ADDR=127.0.0.1:8081'
```

Depois execute o comando de novo. Com `EQUORI_DIR` definida, o arquivo é `{dir}\data\equori.env`.

### w5 Smart App Control ligado

Erro: "O Controle Inteligente de Aplicativos está ligado: o Windows bloqueia programas sem assinatura digital, e o equori não tem."

Correção: Desligue-o em Segurança do Windows → Controle de aplicativos e do navegador → Controle Inteligente de Aplicativos e execute o comando de novo. Religá-lo pode exigir a redefinição do Windows.

### w6 Download falhou

Erro: "O download de {url} falhou após 3 tentativas: {error}."

Correção: Verifique a conexão com a internet e execute o comando de novo. `{error}` nomeia a causa informada pelo Windows.

### w7 Checksum diferente

Erro: "O arquivo baixado não confere com o SHA256SUMS do release."

Correção: Execute o comando de novo. Quando o erro se repetir, relate em <https://github.com/andrelopes-code/equori/issues>.

<a id="w8-equori-nao-para"></a>

### w8 equori não para

Erro: "O equori em execução não parou em 90 segundos."

Correção: Escolha **Sair** no menu da bandeja e execute o comando de novo.

<a id="w9-equori-nao-inicia"></a>

### w9 equori não inicia

Erro: "O equori não respondeu em {url}healthz em 120 segundos; as últimas linhas do log estão acima."

Correção: As linhas de log acima do erro nomeiam a causa; `{dir}\data\log\equori.log` contém todas. "database schema is newer than this binary" está em [Voltar à versão anterior](#voltar-à-versão-anterior).

## Docker no Windows

O equori também roda no Docker Desktop, com os arquivos da forma Linux. O comando de instalação não instala essa forma: no Windows ele instala a forma nativa das seções acima.

### Requisitos do Docker

- Subsistema do Windows para Linux: execute `wsl --install` no PowerShell aberto como administrador e reinicie o Windows (<https://learn.microsoft.com/windows/wsl/install>).
- Docker Desktop com Settings → General → "Use the WSL 2 based engine" ligado (<https://docs.docker.com/desktop/setup/install/windows-install/>).

### Instalação com Docker

1. Crie a pasta e baixe os arquivos da versão:

   ```powershell
   New-Item -ItemType Directory -Force "$env:USERPROFILE\equori" | Out-Null
   cd "$env:USERPROFILE\equori"
   curl.exe -fsSLo compose.yaml https://github.com/andrelopes-code/equori/releases/latest/download/compose.yaml
   curl.exe -fsSLo env.example https://github.com/andrelopes-code/equori/releases/latest/download/env.example
   Copy-Item env.example .env
   ```

2. Gere uma senha e uma chave. Cada comando imprime um valor:

   ```powershell
   docker run --rm alpine sh -c 'tr -dc A-Za-z0-9 </dev/urandom | head -c 32; echo'
   docker run --rm alpine sh -c 'head -c 32 /dev/urandom | base64'
   ```

3. No `.env`, defina `POSTGRES_PASSWORD` com a senha, `EQUORI_SECRET_KEY` com a chave e `EQUORI_PORT=8080`.
4. Inicie o equori e imprima o endereço do primeiro acesso:

   ```powershell
   docker compose up -d
   docker compose logs app | Select-String 'first user setup'
   ```

Copie o `.env` para um lugar longe dos backups: ele contém a chave secreta.

### Atualização com Docker

Em `%USERPROFILE%\equori`, troque o `compose.yaml` pelo arquivo da versão nova e inicie-o:

```powershell
curl.exe -fsSLo compose.yaml https://github.com/andrelopes-code/equori/releases/latest/download/compose.yaml
docker compose pull
docker compose up -d
```

Para voltar, baixe o `compose.yaml` da versão anterior em `releases/download/v<versão>/compose.yaml`, execute `docker compose up -d` e siga os passos 2 a 5 de [Voltar à versão anterior no guia do Linux](linux.pt-BR.md#voltar-à-versão-anterior). Os comandos são os mesmos no PowerShell.

Comandos do dia a dia, remoção e as mensagens do equori: [linux.pt-BR.md](linux.pt-BR.md#comandos-do-dia-a-dia), da seção "Comandos do dia a dia" em diante. As entradas I1 a I8 daquele guia pertencem ao comando de instalação do Linux e não se aplicam aqui.
