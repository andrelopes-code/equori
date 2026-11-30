// The codes a row names before it counts the rest: two fit the title in one line at 390 px.
const listedCodes = 2;

export function shownCodes(codes: readonly string[]): string {
  const [first] = codes;
  if (first === undefined || codes.length <= listedCodes) {
    return codes.join(", ");
  }

  return `${first} +${String(codes.length - 1)}`;
}
