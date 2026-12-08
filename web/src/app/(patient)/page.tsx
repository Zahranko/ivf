import { redirect } from "next/navigation";

// proxy.ts sends "/" to the right home before this renders; this is the
// fallback if it ever doesn't.
export default function Root() {
  redirect("/login");
}
