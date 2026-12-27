import { redirect } from "next/navigation";

/** The first quiz lived here; its shared links now lead to the new one. */
export default function ScentQuestPage() {
  redirect("/quiz");
}
