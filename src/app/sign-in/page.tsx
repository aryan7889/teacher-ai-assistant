import { redirect } from "next/navigation";
import { routes } from "@/lib/site";

/** There are no accounts yet. The browser asks for the teacher password before it shows Home. */
export default function SignInPage() {
  redirect(routes.home);
}
