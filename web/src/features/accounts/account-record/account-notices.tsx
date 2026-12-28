import type { components } from "@/api/schema.gen";
import { AccountSetupMessage } from "@/features/accounts/account-record/account-setup-message";
import { CashLeafNotice } from "@/features/accounts/account-record/cash-leaf-notice";
import { IdleCashNotice } from "@/features/accounts/account-record/idle-cash-notice";
import type { AccountTab } from "@/features/accounts/model/account-search";
import { OpenDifferenceNotice } from "@/features/accounts/reconciliation/open-difference-notice";

type Account = components["schemas"]["Account"];

interface AccountNoticesProps {
  account: Account;
  // A leaf balance account: the only one whose balance is compared with the institution's.
  leaf: boolean;
  tab: AccountTab;
  scale: (code: string) => number;
}

// What the account asks for, above its figures and tabs.
export function AccountNotices({
  account,
  leaf,
  tab,
  scale,
}: AccountNoticesProps) {
  return (
    <>
      <AccountSetupMessage accountId={account.id} />

      <CashLeafNotice account={account} />

      <IdleCashNotice account={account} />

      {/* K9: a property is valued, not compared with an institution. */}
      {leaf && account.kind !== "property" && tab !== "reconciliation" && (
        <OpenDifferenceNotice accountId={account.id} scale={scale} />
      )}
    </>
  );
}
