import type { components } from "@/api/schema.gen";
import { CategoryMark } from "@/features/categories";
import type { CategoryEntry } from "@/features/categories";

type StatementPosting = components["schemas"]["StatementPosting"];

export interface LineMarkProps {
  line: StatementPosting;
  category: CategoryEntry | undefined;
}

// The mark of a statement line as /transactions draws it: a payment moves money between accounts,
// any other line takes its category's mark (spec 2026-12-01-phone-statement-detail-design, SD6).
export function LineMark({ line, category }: LineMarkProps) {
  if (line.card_role === "payment") return <CategoryMark name="⇄" size="md" />;

  return (
    <CategoryMark
      name={category?.name ?? "?"}
      color={category?.color}
      icon={category?.icon}
      size="md"
    />
  );
}
