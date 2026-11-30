import type { securityEn } from "@/i18n/catalog-security.en";

export const securityPtBR: Record<keyof typeof securityEn, string> = {
  "problem.totp_enabled": "O app autenticador já está ativado.",
  "problem.totp_code_invalid":
    "O código está errado ou expirou. Digite o código atual do app.",
  "problem.password_invalid": "A senha está incorreta.",
  "problem.passkey_invalid":
    "Não foi possível verificar a chave de acesso. Tente de novo.",
  "problem.passkey_not_found": "A chave de acesso não existe mais.",
  "problem.second_factor_invalid":
    "O código ou a chave de acesso não é válido.",
  "problem.second_factor_missing":
    "Ative o app autenticador ou adicione uma chave de acesso antes.",
  "settings.security.title": "Segurança",
  "settings.summary.security":
    "Senha, autenticador, chaves de acesso e códigos.",
  "security.on": "Ativado",
  "security.off": "Desativado",
  "security.done": "Concluir",
  "security.copy": "Copiar",
  "security.copied": "Copiado",
  "security.copyFailed": "Não copiou: selecione o texto",
  "security.confirm": "Confirmar",
  "security.password.title": "Senha",
  "security.password.description":
    "Pedida em cada entrada, antes do segundo fator.",
  "security.password.row": "Senha de entrada",
  "security.password.change": "Trocar senha",
  "security.password.dialogHint":
    "Encerra as outras sessões; esta continua aberta.",
  "security.password.current": "Senha atual",
  "security.password.new": "Nova senha",
  "security.password.newHelp": "De 12 a 256 caracteres.",
  "security.password.repeat": "Repita a nova senha",
  "security.password.tooShort": "Use ao menos 12 caracteres.",
  "security.password.tooLong": "Use no máximo 256 caracteres.",
  "security.password.same": "Escolha uma senha diferente da atual.",
  "security.password.mismatch": "As duas senhas digitadas são diferentes.",
  "security.password.save": "Trocar senha",
  "security.password.changed": "Senha trocada",
  "security.password.changedSessions": "As outras sessões foram encerradas.",
  "security.totp.title": "App autenticador",
  "security.totp.description":
    "Um código de seis dígitos de um app autenticador, pedido depois da senha.",
  "security.totp.enable": "Configurar",
  "security.totp.disable": "Desativar",
  "security.totp.dialogTitle": "Configurar o app autenticador",
  "security.totp.scan":
    "Adicione esta conta a um app autenticador e confirme com o código que ele mostrar.",
  "security.totp.step1": "Leia o QR code com o app",
  "security.totp.keyHint": "Sem câmera? Digite esta chave no app.",
  "security.totp.step2": "Digite o código de 6 dígitos",
  "security.totp.qr": "QR code para o app autenticador",
  "security.totp.secret": "Chave",
  "security.totp.code": "Código do app",
  "security.totp.confirm": "Ativar",
  "security.totp.disableTitle": "Desativar o app autenticador?",
  "security.totp.disableHint":
    "O login deixa de pedir o código. Digite sua senha para confirmar.",
  "security.passkeys.title": "Chaves de acesso",
  "security.passkeys.description":
    "Um dispositivo ou um gerenciador de senhas confirma o login depois da senha.",
  "security.passkeys.empty": "Nenhuma chave de acesso.",
  "security.passkeys.add": "Adicionar chave de acesso",
  "security.passkeys.unavailable":
    "Chaves de acesso exigem HTTPS ou localhost. Neste endereço, use o app autenticador.",
  "security.passkeys.name": "Nome",
  "security.passkeys.name.help":
    "Onde a chave fica guardada, como o celular ou o computador.",
  "security.passkeys.create": "Criar chave de acesso",
  "security.passkeys.created": "Adicionada em {date}",
  "security.passkeys.lastUsed": "Último uso em {date}",
  "security.passkeys.remove": "Remover",
  "security.passkeys.removeTitle": "Remover {name}?",
  "security.passkeys.removeHint":
    "A chave deixa de valer para esta conta. Digite sua senha para confirmar.",
  "security.passkeys.cancelled": "O navegador não criou a chave de acesso.",
  "security.recovery.title": "Códigos de recuperação",
  "security.recovery.description":
    "Cada código substitui o segundo fator uma vez, quando o app ou a chave não estiver à mão.",
  "security.recovery.left": "Códigos restantes: {count}",
  "security.recovery.none":
    "Os códigos de recuperação existem enquanto um segundo fator está ativo.",
  "security.recovery.copyAll": "Copiar todos os códigos",
  "security.recovery.regenerate": "Gerar novos códigos",
  "security.recovery.regenerateTitle": "Gerar novos códigos de recuperação?",
  "security.recovery.regenerateHint":
    "Os códigos atuais deixam de valer. Digite sua senha para confirmar.",
  "security.recovery.dialogHint":
    "Guarde estes códigos fora deste dispositivo. Cada um vale uma vez, e eles não são mostrados de novo.",
  "login.secondFactor.title": "Confirme que é você",
  "login.secondFactor.subtitle":
    "Esta conta pede um segundo fator depois da senha.",
  "login.secondFactor.passkey": "Usar chave de acesso",
  "login.secondFactor.totp": "Código do app autenticador",
  "login.secondFactor.recovery": "Código de recuperação",
  "login.secondFactor.useRecovery": "Usar um código de recuperação",
  "login.secondFactor.useTotp": "Usar o app autenticador",
  "login.secondFactor.submit": "Confirmar",
  "login.secondFactor.back": "Voltar",
  "login.secondFactor.expired": "O login expirou. Digite a senha de novo.",
  "login.secondFactor.passkeyFailed":
    "O navegador não retornou a chave de acesso.",
};
