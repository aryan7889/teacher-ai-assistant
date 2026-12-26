import { redirect } from "next/navigation";
import { routes } from "@/lib/site";

/** There are no accounts yet, so this opens Home too, like Sign In. */
export default function GetStartedPage() {
  redirect(routes.home);
}
