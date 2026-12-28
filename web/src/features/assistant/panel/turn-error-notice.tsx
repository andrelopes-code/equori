import {
  Alert,
  AlertContent,
  AlertDescription,
  AlertTitle,
} from "@slotted/react/alert";

import { problemMessage } from "@/api/problem";
import type { AssistantProblem } from "@/features/assistant/model/sse";
import { useT } from "@/i18n/i18n-provider";

// The chat state answers these codes; the stored conversation shows a failed turn (P6, P7).
const stateCodes = new Set([
  "assistant_exhausted",
  "assistant_unavailable",
  "assistant_failed",
]);

export function TurnErrorNotice({ error }: { error: AssistantProblem | null }) {
  const t = useT();

  if (error === null) return null;

  // The provider's own words say why the turn failed (AQ10); the chat state does not show them.
  if (error.code === "assistant_failed" && error.provider_message) {
    return (
      <Alert tone="danger" live="polite">
        <AlertContent>
          <AlertTitle>{t("assistant.refused.title")}</AlertTitle>
          <AlertDescription>{error.provider_message}</AlertDescription>
        </AlertContent>
      </Alert>
    );
  }

  if (stateCodes.has(error.code)) return null;

  return (
    <Alert tone="danger" live="polite">
      <AlertContent>
        <AlertTitle>{t("assistant.failed.title")}</AlertTitle>
        <AlertDescription>{problemMessage(error, t)}</AlertDescription>
      </AlertContent>
    </Alert>
  );
}
