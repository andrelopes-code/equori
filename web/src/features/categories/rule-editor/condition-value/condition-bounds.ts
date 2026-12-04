// A range condition ("between") holds its value as [lower, upper]; an empty one is null.
export function bounds(value: unknown): readonly unknown[] {
  return (value as unknown[] | null) ?? [null, null];
}

export function withBound(
  range: readonly unknown[],
  index: 0 | 1,
  next: unknown,
): unknown[] {
  if (index === 0) {
    return [next, range[1] ?? null];
  }

  return [range[0] ?? null, next];
}
