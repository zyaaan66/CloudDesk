import { redirect } from "next/navigation";

// "/" has no content of its own: signed-in users land on the dashboard and the
// auth gate there sends everyone else to /login.
export default function RootPage() {
  redirect("/dashboard");
}
