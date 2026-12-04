import { NumberField } from "@slotted/react/number-field";

interface DayInputProps {
  label: string;
  value: unknown;
  invalid: boolean;
  onChange: (day: number | null) => void;
}

export function DayInput({ label, value, invalid, onChange }: DayInputProps) {
  return (
    <NumberField
      aria-label={label}
      min={1}
      max={31}
      value={typeof value === "number" ? value : null}
      invalid={invalid}
      onValueChange={(next: number | null) => {
        onChange(next);
      }}
    />
  );
}
