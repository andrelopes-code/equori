import { Button } from "@slotted/react/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@slotted/react/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@slotted/react/field";
import { TextField } from "@slotted/react/text-field";

import { errorText } from "@/api/problem";
import { usePasswordChange } from "@/features/setup/security/use-password-change";
import { useT } from "@/i18n/i18n-provider";
import { FormLayout } from "@/ui/form-layout/form-layout";
import { FormNotice } from "@/ui/form-layout/form-notice";

interface ChangePasswordDialogProps {
  onClose: () => void;
}

// HA63: the current password, the new one and its repetition; the other sessions end.
export function ChangePasswordDialog({ onClose }: ChangePasswordDialogProps) {
  const t = useT();
  const change = usePasswordChange(onClose);
  const { draft, problems } = change;

  const handleOpenChange = (open: boolean) => {
    if (!open && !change.pending) onClose();
  };

  return (
    <Dialog open size="md" onOpenChange={handleOpenChange}>
      <DialogContent>
        <form onSubmit={change.handleSubmit}>
          <DialogHeader>
            <DialogTitle>{t("security.password.change")}</DialogTitle>
            <DialogDescription>
              {t("security.password.dialogHint")}
            </DialogDescription>
          </DialogHeader>

          <DialogBody>
            <FormLayout>
              <Field required invalid={change.wrongCurrent}>
                <FieldLabel>{t("security.password.current")}</FieldLabel>
                <TextField
                  type="password"
                  autoComplete="current-password"
                  value={draft.current}
                  onValueChange={change.setField("current")}
                />
                {change.wrongCurrent && (
                  <FieldError live="assertive">
                    {t("problem.password_invalid")}
                  </FieldError>
                )}
              </Field>

              <Field required invalid={problems.next !== undefined}>
                <FieldLabel>{t("security.password.new")}</FieldLabel>
                <TextField
                  type="password"
                  autoComplete="new-password"
                  value={draft.next}
                  onValueChange={change.setField("next")}
                />
                {problems.next !== undefined && (
                  <FieldError live="assertive">
                    {t(`security.password.${problems.next}`)}
                  </FieldError>
                )}
                <FieldDescription>
                  {t("security.password.newHelp")}
                </FieldDescription>
              </Field>

              <Field required invalid={problems.repeat !== undefined}>
                <FieldLabel>{t("security.password.repeat")}</FieldLabel>
                <TextField
                  type="password"
                  autoComplete="new-password"
                  value={draft.repeat}
                  onValueChange={change.setField("repeat")}
                />
                {problems.repeat !== undefined && (
                  <FieldError live="assertive">
                    {t(`security.password.${problems.repeat}`)}
                  </FieldError>
                )}
              </Field>

              {change.failure !== null && (
                <FormNotice>{errorText(change.failure, t)}</FormNotice>
              )}
            </FormLayout>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              tone="secondary"
              disabled={change.pending}
              onClick={onClose}
            >
              {t("detail.cancel")}
            </Button>
            <Button type="submit" loading={change.pending}>
              {t("security.password.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
