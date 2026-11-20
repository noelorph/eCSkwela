import { redirect } from "next/navigation";

export default function ResetCompletePage(): never {
  redirect("/sign-in");
}
