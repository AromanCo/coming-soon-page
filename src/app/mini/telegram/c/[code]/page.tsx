import CardNotFound from "@/app/c/[code]/not-found";
import { findPerfume } from "@/app/c/[code]/find-perfume";
import { FriendScreen } from "@/components/studio/visitor-screens";

/** A friend's card inside Telegram. A wrong code stays inside it too. */
export default async function MiniAppFriendPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const perfume = await findPerfume(code);
  return perfume ? <FriendScreen perfume={perfume} /> : <CardNotFound />;
}
