# Solução de problemas

Cada entrada nomeia um sintoma como a tela o mostra. Em seguida traz a causa, os passos e a página com mais detalhes.

## Um banco adicionado não aparece {#bank-missing}

O banco está no site do agregador, mas ainda não foi conectado ao equori.

1. Abra [Vínculos](/accounts/links) e escolha **Conectar banco**.
2. Escreva o **Nome do banco** e escolha **Continuar**.
3. Entre no agregador, escolha o banco e autorize.

Mais: [Conectar um banco](/help/connect-bank).

## Uma conexão aparece como Parada {#connection-stalled}

O banco não envia dados novos há algumas horas. [Vínculos](/accounts/links) mostra quantas.

1. Sincronize de novo. Escolha **Sincronizar agora** na aba **Sincronização** de uma conta da conexão.
2. Se o estado continuar, confira a conexão no site do agregador que a tela indica.

Mais: [Conectar um banco](/help/connect-bank).

## Uma conexão aparece como Consentimento a vencer {#consent-expiring}

A permissão dada ao agregador termina na data que [Vínculos](/accounts/links) mostra. Depois dessa data, a sincronização para.

1. Renove o consentimento no site do agregador que a tela indica.
2. Sincronize de novo.

Mais: [Conectar um banco](/help/connect-bank).

## O saldo difere do da instituição {#balance-differs}

A comparação achou uma diferença. Falta uma transação, um rendimento não foi registrado ou uma transação está duplicada.

1. Abra a conta e a aba **Conferência de saldo**.
2. Registre as transações que faltam e escolha **Já registrei o que faltava**.
3. Para um rendimento, escolha **Registrar rendimento de …**. Para uma diferença sem explicação, escolha **Registrar ajuste de …**.

Mais: [Conferir o saldo de uma conta](/help/check-balance).

## O valor de uma fatura difere do da instituição {#statement-differs}

A instituição pode ter cobrado uma compra feita perto do fechamento na fatura seguinte.

1. Abra a fatura em [Cartões](/cards).
2. Leia as compras que a tela sugere mover e mova as que a instituição cobrou depois.
3. Se os totais continuarem diferentes, escolha **Dados da instituição** e registre o total que a instituição informa.

![A página da fatura, com o total do ciclo marcado](statement-total "O total do ciclo fica no alto da página da fatura.")

Mais: [A tela da fatura](/help/statement).

## Uma transação aparece duas vezes {#transaction-twice}

Uma linha de extrato virou uma nova transação, enquanto a mesma compra já estava registrada à mão.

1. Abra a importação que contém a linha.
2. Anule ou corrija uma das duas transações.

Importar o mesmo arquivo duas vezes não duplica nada. Mais: [Importar um extrato](/help/import-statement).

## Uma transação não aparece {#transaction-missing}

Três causas são comuns:

- A data é anterior à data em que a conta **Importa a partir de**. Linhas anteriores a esse dia não são importadas.
- A linha está **Descartada** na importação.
- A conexão aparece como **Parada**.

Escolha **Trocar data inicial** na aba **Sincronização** para importar linhas anteriores. Confira a situação da linha na importação. Mais: [Importar um extrato](/help/import-statement).

## O acesso recusa o código do segundo fator {#second-factor}

O app autenticador ou a chave de acesso não está à mão.

1. Na tela de acesso, escolha **Usar um código de recuperação**.
2. Informe um **Código de recuperação**. Cada código vale uma vez.
3. Em [Configurações](/settings), painel **Segurança**, escolha **Gerar novos códigos**. Os códigos atuais deixam de valer.

## A senha foi esquecida {#password-forgotten}

O equori não envia e-mail, então a tela de acesso não tem link para redefinir a senha.

1. Peça ao operador da instância que execute o comando abaixo no servidor. Ele lê a nova senha e encerra todas as sessões da conta. Docker Compose, em `~/equori`: `docker compose exec app equori user set-password --email <email>`. Windows, em `%LOCALAPPDATA%\equori`: `.\equori-cli.exe user set-password --email <email>`.
2. Entre com a nova senha. O segundo fator, quando ativo, é pedido como antes.

Quem sabe a senha troca em [Configurações](/settings), painel **Segurança**, com **Trocar senha**. As outras sessões são encerradas.

## O último backup diário tem mais de 48 horas {#backup-late}

O painel **Backup** de [Configurações](/settings) mostra esta mensagem quando o último backup diário está atrasado.

1. Escolha **Fazer backup agora**.
2. Se o backup falhar, leia o log do servidor. Docker Compose: `docker compose logs app`, em `~/equori`. Windows: o arquivo `data\log\equori.log`, em `%LOCALAPPDATA%\equori`.

Os comandos de instalação ligam os backups automáticos. "Os backups automáticos estão desligados" aparece apenas onde o equori roda sobre um banco escolhido à parte; ali, defina `EQUORI_BACKUP_DIR` no ambiente dele. Mais: [Instalar e manter o equori](/help/installation).

## A cópia criptografada está atrasada {#copy-late}

O painel **Backup** de [Configurações](/settings) indica a causa:

- "Sem senha de cópia. Defina uma abaixo.": digite uma **Nova senha da cópia** de no mínimo 12 caracteres, repita-a e escolha **Salvar senha**.
- "Não foi possível gravar na pasta de cópia.": com Docker Compose no Linux, execute `mkdir -p copies && sudo chown 999:999 copies` em `~/equori`.
- "A última cópia falhou.": leia o log do servidor, como na entrada acima.

O próximo backup grava uma nova cópia. Mais: [Instalar e manter o equori](/help/installation).

## O equori não abre no navegador {#not-opening}

O comando de instalação imprime o endereço no fim. O endereço responde apenas no computador que executa o equori. Com Docker Compose, enquanto não existe usuário, executar o comando de novo imprime o endereço de novo.

O comando pode parar com "O equori não respondeu". Leia as linhas do log impressas acima. Docker Compose: `docker compose logs app`, em `~/equori`, as imprime de novo. Windows: o arquivo `data\log\equori.log` as contém.

O guia do sistema lista todas as mensagens da instalação, na seção Solução de problemas. Mais: [Instalar e manter o equori](/help/installation).
