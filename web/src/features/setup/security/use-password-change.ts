import { toast } from "@slotted/react/toast";
import { useState } from "react";
import type { SubmitEvent } from "react";

import { ProblemError } from "@/api/problem";
import { useChangePassword } from "@/features/setup/api";
import { passwordCheck } from "@/features/setup/security/password-check";
import type {
  PasswordDraft,
  PasswordProblems,
} from "@/features/setup/security/password-check";
import { useT } from "@/i18n/i18n-provider";

const emptyDraft: PasswordDraft = { current: "", next: "", repeat: "" };

// The draft of the password change dialog (HA63): checked in the browser, then sent without the
// repetition.
export function usePasswordChange(onDone: () => void) {
  const t = useT();
  const change = useChangePassword();
  const [draft, setDraft] = useState<PasswordDraft>(emptyDraft);
  const [problems, setProblems] = useState<PasswordProblems>({});

  const wrongCurrent =
    change.error instanceof ProblemError &&
    change.error.problem.code === "password_invalid";
  const failure = wrongCurrent ? null : change.error;

  const setField = (field: keyof PasswordDraft) => (value: string) => {
    setDraft((previous) => ({ ...previous, [field]: value }));
  };

  const handleSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    change.reset();
    const found = passwordCheck(draft);
    setProblems(found);
    if (found.next !== undefined || found.repeat !== undefined) return;

    change.mutate(
      { current_password: draft.current, new_password: draft.next },
      {
        onSuccess: () => {
          toast.show({
            tone: "success",
            title: t("security.password.changed"),
            description: t("security.password.changedSessions"),
          });
          onDone();
        },
      },
    );
  };

  return {
    draft,
    problems,
    wrongCurrent,
    failure,
    pending: change.isPending,
    setField,
    handleSubmit,
  };
}
