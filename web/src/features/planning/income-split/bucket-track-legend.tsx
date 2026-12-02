import { Text } from "@slotted/react/typography";

import styles from "@/features/planning/income-split/bucket-track.module.css";
import { useT } from "@/i18n/i18n-provider";

interface BucketTrackLegendProps {
  // Whether a mark of the strips carries the tick of a changed split.
  changed: boolean;
  // Whether the month on screen is in progress, its squares drawn as open.
  open: boolean;
}

// What the gauge's mark and the strip's squares mean.
export function BucketTrackLegend({ changed, open }: BucketTrackLegendProps) {
  const t = useT();

  return (
    <div className={styles.legend}>
      <span className={styles.key}>
        <span className={styles.swatch} data-state="kept" />
        <Text size="xs" tone="muted">
          {t("track.legend.kept")}
        </Text>
      </span>
      <span className={styles.key}>
        <span className={styles.swatch} data-state="missed" />
        <Text size="xs" tone="muted">
          {t("track.legend.missed")}
        </Text>
      </span>
      <span className={styles.key}>
        <span className={styles.swatch} data-state="none" />
        <Text size="xs" tone="muted">
          {t("track.legend.none")}
        </Text>
      </span>
      {open && (
        <span className={styles.key}>
          <span className={styles.swatch} data-state="open" />
          <Text size="xs" tone="muted">
            {t("track.legend.open")}
          </Text>
        </span>
      )}
      {changed && (
        <span className={styles.key}>
          <span className={styles.changedTick} />
          <Text size="xs" tone="muted">
            {t("track.legend.changed")}
          </Text>
        </span>
      )}
      <span className={styles.key}>
        <span className={styles.legendTick} />
        <Text size="xs" tone="muted">
          {t("track.legend.target")}
        </Text>
      </span>
    </div>
  );
}
