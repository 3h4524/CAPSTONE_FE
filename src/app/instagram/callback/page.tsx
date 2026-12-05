import { Suspense } from "react";
import type { Metadata } from "next";

import { InstagramCallback } from "@/components/api-keys/instagram-callback";

export const metadata: Metadata = {
  title: "Connecting Instagram",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <Suspense><InstagramCallback /></Suspense>;
}
