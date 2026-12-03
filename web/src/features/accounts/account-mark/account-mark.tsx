import { AccountLogo } from "@/features/accounts/account-mark/account-logo";
import { AccountMarkRing } from "@/features/accounts/account-mark/account-mark-ring";
import type { AccountShape } from "@/features/accounts/model/account-shape";
import styles from "@/features/accounts/account-mark/account-mark.module.css";

// Families read: avatar, icon. An avatar draws a person as a circle of initials or a photo;
// an account needs its outline to tell its kind, a progress ring for a reserve with a goal, a
// card badge for a credit card and its institution's logo, so the mark is the app's own. Its
// kind is always written beside it, and it stays out of the accessibility tree.
export function AccountMark({
  shape,
  name,
  color,
  logo,
  logoPending = false,
  progress,
  size = "md",
  disabled = false,
  plastic = false,
  step = false,
  room = false,
}: {
  shape: AccountShape;
  // The institution's name, else the account's: the source of the monogram.
  name: string;
  color?: number | undefined;
  logo?: string | undefined;
  // The logo is still being resolved: a placeholder holds its place instead of the monogram.
  logoPending?: boolean;
  // Basis points of a reserve's goal, 0 to 10000; drawn only on a circle.
  progress?: number | undefined;
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
  // A card drawn as the plastic itself, where a list must tell a card at a glance from the
  // accounts beside it whatever groups it (spec 2026-12-01-phone-accounts-design, PA3).
  plastic?: boolean;
  // In a list narrower than 22rem the mark steps down to the small size, so the names beside it
  // keep their words (spec 2026-12-01-phone-accounts-design, PA8).
  step?: boolean;
  // The mark keeps the room its card badge takes past its box, beside a text it would cover.
  room?: boolean;
}) {
  const ring = shape === "circle" && progress !== undefined;

  if (plastic && shape === "card")
    return (
      <span
        className={styles.mark}
        data-shape="plastic"
        data-size={size}
        data-step={step || undefined}
        data-color={color}
        data-disabled={disabled || undefined}
        aria-hidden="true"
      >
        <span className={styles.plastic} />
      </span>
    );

  return (
    <span
      className={styles.mark}
      data-shape={shape}
      data-size={size}
      data-step={step || undefined}
      data-color={color}
      data-ring={ring || undefined}
      data-room={(room && shape === "card") || undefined}
      data-disabled={disabled || undefined}
      aria-hidden="true"
    >
      {logo === undefined && !logoPending ? (
        <span className={styles.face}>{monogram(name)}</span>
      ) : (
        <AccountLogo src={logo} />
      )}
      {shape === "card" && <span className={styles.badge} />}
      {ring && <AccountMarkRing progress={progress} size={size} />}
    </span>
  );
}

// Two letters: the initials of the first two words, or the first two letters of one word.
export function monogram(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => /\p{L}|\p{N}/u.test(w));
  const letters =
    words.length >= 2
      ? [Array.from(words[0] ?? "")[0], Array.from(words[1] ?? "")[0]]
      : Array.from(words[0] ?? "").slice(0, 2);
  return letters.join("").toLocaleUpperCase();
}
