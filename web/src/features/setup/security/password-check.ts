// HA58 and HA63 of docs/specs/2026-11-03-password-change-design.md, checked before the request.
const minLength = 12;
const maxLength = 256;

export interface PasswordDraft {
  current: string;
  next: string;
  repeat: string;
}

export interface PasswordProblems {
  next?: "tooShort" | "tooLong" | "same";
  repeat?: "mismatch";
}

// The problems of a draft; an empty object lets the change be sent. Length counts code points, as
// the server counts runes.
export function passwordCheck(draft: PasswordDraft): PasswordProblems {
  const length = Array.from(draft.next).length;

  if (length < minLength) return { next: "tooShort" };

  if (length > maxLength) return { next: "tooLong" };

  if (draft.next === draft.current) return { next: "same" };

  if (draft.repeat !== draft.next) return { repeat: "mismatch" };

  return {};
}
