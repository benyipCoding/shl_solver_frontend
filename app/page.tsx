import HomeV1 from "@/components/home/HomeV1";
import HomeV2 from "@/components/home/HomeV2";
import HomeV3 from "@/components/home/HomeV3";
import { getPublishedHomepageVersion } from "@/components/home/homepage-server";

export const dynamic = "force-dynamic";

export default async function Home() {
  const version = await getPublishedHomepageVersion();
  if (version === 3) return <HomeV3 />;
  if (version === 2) return <HomeV2 />;
  return <HomeV1 />;
}
