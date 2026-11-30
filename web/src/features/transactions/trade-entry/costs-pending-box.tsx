import { Checkbox } from "@slotted/react/checkbox";

import { useT } from "@/i18n/i18n-provider";

interface CostsPendingBoxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
}

// The mark of a trade recorded before its brokerage note (A274 TC9).
export function CostsPendingBox({ checked, onChange }: CostsPendingBoxProps) {
  const t = useT();

  return (
    <Checkbox
      checked={checked}
      description={t("trade.costsPendingHelp")}
      onCheckedChange={onChange}
    >
      {t("trade.costsPending")}
    </Checkbox>
  );
}
