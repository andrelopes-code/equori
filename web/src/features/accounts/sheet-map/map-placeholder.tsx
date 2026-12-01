import { Skeleton } from "@slotted/react/skeleton";

import styles from "@/features/accounts/sheet-map/sheet-map.module.css";

// The widths of a row's name, amount and second line, varied as real accounts are.
const groups = [
  [
    { name: "7rem", amount: "5.5rem", detail: "5rem" },
    { name: "9rem", amount: "5rem", detail: "6.5rem" },
    { name: "6rem", amount: "4.5rem", detail: "4rem" },
  ],
  [
    { name: "10rem", amount: "6rem", detail: "5.5rem" },
    { name: "8rem", amount: "5rem", detail: "4.5rem" },
    { name: "7.5rem", amount: "5.5rem", detail: "6rem" },
  ],
];

// The money map while the balances load, in its own anatomy (spec 2026-12-01-phone-accounts-design,
// PA9; waiting-states): each group's head over its scale, and rows of a mark, a name, an amount,
// a second line and a graphic, at the heights the rows will take.
export function MapPlaceholder() {
  return (
    <div className={styles.placeholder} aria-busy="true">
      {groups.map((rows, g) => (
        <section key={g} className={styles.group}>
          <div className={styles.head}>
            <span className={styles.headName}>
              <Skeleton inlineSize="6rem" />
            </span>
            <span className={styles.headTotal}>
              <Skeleton inlineSize="7rem" />
            </span>
            <span className={styles.scale} />
          </div>

          <ul className={styles.panel}>
            {rows.map((row, r) => (
              <li key={r} className={styles.item}>
                <span className={styles.row}>
                  <span className={styles.mark}>
                    <Skeleton
                      shape="block"
                      inlineSize="var(--slotted-mark-size)"
                      blockSize="var(--slotted-mark-size)"
                    />
                  </span>
                  <span className={styles.name}>
                    <Skeleton inlineSize={row.name} />
                  </span>
                  <span className={styles.amount}>
                    <Skeleton inlineSize={row.amount} />
                  </span>
                  <span className={styles.detail}>
                    <Skeleton inlineSize={row.detail} />
                  </span>
                  <span className={styles.graphic}>
                    <Skeleton inlineSize="100%" />
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
