import type { ReactNode } from "react";

import { AuthProvider } from "@/providers/global/auth-provider";

export default function TestReportsLayout({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}
