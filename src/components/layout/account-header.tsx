import { connection } from "next/server";
import { requireCurrentAccess } from "@/src/lib/access/require-current-access";
import { AccountMenu } from "@/src/components/account/account-menu";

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
