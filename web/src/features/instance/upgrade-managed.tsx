import { CodeBlock } from "@slotted/react/code-block";
import { Stack } from "@slotted/react/stack";
import { Text } from "@slotted/react/typography";

import { useT } from "@/i18n/i18n-provider";

// A198: managed mode runs as the Windows installation, the Homebrew service or the standalone
// container; the dialog cannot tell them apart, so each block names its form.
const download = "https://github.com/andrelopes-code/equori/releases/download";
const image = "ghcr.io/andrelopes-code/equori";

interface UpgradeManagedProps {
  version: string;
}

export function UpgradeManaged({ version }: UpgradeManagedProps) {
  const t = useT();

  const tag = `${image}:${version.replace(/^v/, "")}-standalone`;
  const windowsCommand = `irm ${download}/${version}/install.ps1 | iex`;
  const brewCommand = [
    "brew upgrade equori",
    "brew services restart equori",
  ].join("\n");
  const containerCommand = [
    `docker pull ${tag}`,
    "docker stop equori",
    "docker rm equori",
    `docker run -d --name equori -p 8080:8080 -v equori:/data ${tag}`,
  ].join("\n");

  return (
    <Stack gap={4}>
      <Text>{t("upgrade.managed")}</Text>
      <CodeBlock
        code={windowsCommand}
        language="powershell"
        title={t("upgrade.managed.windows")}
      />
      <CodeBlock
        code={brewCommand}
        language="shell"
        title={t("upgrade.managed.brew")}
      />
      <CodeBlock
        code={containerCommand}
        language="shell"
        title={t("upgrade.managed.container")}
      />
      <Text tone="muted">{t("upgrade.backup")}</Text>
    </Stack>
  );
}
