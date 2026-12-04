import { Suspense } from "react";
import type { Metadata } from "next";

import { PageLoading } from "@/components/commons/layout/page-loading";
import { WorkflowProductsPage } from "@/components/workflow-products/workflow-products-page";
import { getPageMetadata } from "@/data/metadata";

export const metadata: Metadata = getPageMetadata({
  title: "My products",
  description: "Every product your workflows made, with the batch and run it came from.",
  pathname: "/products",
  robots: { index: false, follow: false },
});

export default function Page() {
  return (
    <Suspense fallback={<PageLoading label="Loading products" />}>
      <WorkflowProductsPage />
    </Suspense>
  );
}
