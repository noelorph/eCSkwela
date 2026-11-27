import { connection } from "next/server";
import { requireCurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import { AccountMenu } from "@/src/features/accounts/components/account-menu";

export async function AccountHeader() {
  await connection();
  const access = await requireCurrentAccess();
  return (
    <header className="account-site-header">
      <span>eCSkwela</span>
      {access && <AccountMenu />}
    </header>
  );
}
