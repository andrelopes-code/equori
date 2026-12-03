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
import { EntityPicker } from "@slotted/react/entity-picker";
import type { Entity } from "@slotted/core/entity-picker";
import { Field, FieldError, FieldLabel } from "@slotted/react/field";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { errorText } from "@/api/problem";
import type { components } from "@/api/schema.gen";
import { useSetInstitutionIdentifier } from "@/features/accounts/api";
import {
  brandNamesQuery,
  catalogueEntries,
} from "@/features/accounts/institutions/institution-catalogue";
import { catalogueSource } from "@/features/accounts/institutions/catalogue-search";
import {
  ispbOf,
  logoIndexQuery,
  logoURL,
} from "@/features/accounts/model/institution-logo";
import { useAppLocale, useT } from "@/i18n/i18n-provider";
import { useStableCallback } from "@/ui/runtime/use-stable-callback";
import { useOverlayOpen } from "@/ui/dialogs/use-overlay-open";
import { InstitutionOption } from "@/features/accounts/institutions/institution-option";
import { usePickerOpenOn } from "@/ui/form-fields/use-picker-open-on";

type Institution = components["schemas"]["Institution"];

// The ISPB is the key of the logo (ADR 013): choosing a catalogue entry sets it.
export function SetLogoDialog({
  institution,
  onDone,
  onCancel,
}: {
  institution: Institution;
  onDone: () => void;
  onCancel: () => void;
}) {
  const openOn = usePickerOpenOn();
  const t = useT();
  const [locale] = useAppLocale();
  const overlayOpen = useOverlayOpen();
  const index = useQuery(logoIndexQuery);
  const brands = useQuery(brandNamesQuery);
  const save = useSetInstitutionIdentifier();
  const [ispb, setISPB] = useState<string | null>(ispbOf(institution) ?? null);
  const [error, setError] = useState<string | null>(null);
  const change = useStableCallback((open: boolean) => {
    if (!open) onCancel();
  });
  const items = useMemo((): Entity[] => {
    const logos = index.data;
    if (logos === undefined) return [];
    return catalogueEntries(logos, [], locale, brands.data).map((entry) => {
      const src = logoURL(logos, entry.ispb);
      return {
        id: entry.ispb,
        label: entry.name,
        description: entry.legalName,
        ...(entry.code === undefined ? {} : { meta: entry.code }),
        avatar: {
          ...(src === undefined ? {} : { src }),
          name: entry.name,
          shape: "square",
        },
      };
    });
  }, [index.data, brands.data, locale]);
  const source = useMemo(() => catalogueSource(items), [items]);
  return (
    <Dialog open={overlayOpen} size="sm" onOpenChange={change}>
      <DialogContent>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (ispb === null) return;
            setError(null);
            save
              .mutateAsync({
                id: institution.id,
                identifier: { scheme: "br_ispb", identifier: ispb },
              })
              .then(onDone)
              .catch((caught: unknown) => {
                setError(errorText(caught, t));
              });
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {t("institutions.setLogoOf", { name: institution.name })}
            </DialogTitle>
            <DialogDescription>
              {t("institutions.setLogoHint")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Field invalid={error !== null} required>
              <FieldLabel>{t("institutions.catalogueEntry")}</FieldLabel>
              <EntityPicker
                source={source}
                searchDelay={100}
                value={ispb}
                openOn={openOn}
                width="anchor"
                media="none"
                renderOption={(entity, state) => (
                  <InstitutionOption entity={entity} query={state.query} />
                )}
                onValueChange={(next) => {
                  setISPB(typeof next === "string" ? next : null);
                }}
              />
              {error !== null && <FieldError>{error}</FieldError>}
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" tone="secondary" onClick={onCancel}>
              {t("detail.cancel")}
            </Button>
            <Button
              type="submit"
              loading={save.isPending}
              disabled={ispb === null}
            >
              {t("detail.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
