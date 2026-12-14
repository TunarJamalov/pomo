import { redirect } from "next/navigation";

// /az has no page of its own: the Azerbaijani section starts at "About us"
export default function AzIndex() {
  redirect("/az/about");
}
