import { CodeBlock } from "@slotted/react/code-block";
import { Stack } from "@slotted/react/stack";
import { Text } from "@slotted/react/typography";

import { useT } from "@/i18n/i18n-provider";

// A195.2, A198: the install script upgrades compose on macOS and Linux; on Windows the script
// installs the native form, so a Docker instance there replaces compose.yaml by hand.
const download = "https://github.com/andrelopes-code/equori/releases/download";

interface UpgradeComposeProps {
  version: string;
}

export function UpgradeCompose({ version }: UpgradeComposeProps) {
  const t = useT();

  const unixCommand = `curl -fsSL ${download}/${version}/install.sh | sh`;
  const windowsCommand = [
    `curl.exe -fsSLo compose.yaml ${download}/${version}/compose.yaml`,
    "docker compose pull",
    "docker compose up -d",
  ].join("\n");

  return (
    <Stack gap={4}>
      <Text>{t("upgrade.compose.lead")}</Text>
      <CodeBlock
        code={unixCommand}
        language="shell"
        title={t("upgrade.compose.unix")}
      />
      <CodeBlock
        code={windowsCommand}
        language="powershell"
        title={t("upgrade.compose.windows")}
      />
      <Text tone="muted">{t("upgrade.backup")}</Text>
    </Stack>
  );
}
