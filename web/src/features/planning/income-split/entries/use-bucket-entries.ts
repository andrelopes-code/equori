import { useState } from "react";

export interface EntriesTarget {
  // A bucket id, or "outside" for the spending outside the split.
  bucket: string;
  month: string;
}

// The entries drawer of Track: which bucket and month it shows, and whether it stands open. The
// target outlives the close, so the drawer plays its exit with the last bucket on screen.
export function useBucketEntries() {
  const [target, setTarget] = useState<EntriesTarget | undefined>();
  const [shown, setShown] = useState(false);

  return {
    target,
    shown,
    open: (bucket: string, month: string) => {
      setTarget({ bucket, month });
      setShown(true);
    },
    setMonth: (month: string) => {
      setTarget((current) =>
        current === undefined ? current : { ...current, month },
      );
    },
    close: () => {
      setShown(false);
    },
  };
}
