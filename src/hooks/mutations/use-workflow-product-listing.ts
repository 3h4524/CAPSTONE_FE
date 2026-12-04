"use client";

import { updateListingContent } from "@/api/listing-content";
import { reviewMockupAsset, videoWorkflowKeys } from "@/api/video-workflow";
import { pushWorkflowProductListing, workflowProductKeys } from "@/api/workflow-products";
import { useMutation } from "@/hooks/mutations/use-mutation";
import { importAllGeneratedMockups } from "@/hooks/use-sync-generated-mockups";
import { useQueryClient } from "@tanstack/react-query";

/** Saves the seller's listing; every design of the product shows it, so the whole list is read again. */
export const useUpdateProductListing = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateListingContent,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: workflowProductKeys.all });
    },
  });
};

export const usePushProductListing = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: pushWorkflowProductListing,
    onSuccess: async (_, runId) => {
      await queryClient.invalidateQueries({ queryKey: workflowProductKeys.detail(runId) });
    },
  });
};

/**
 * Stores the mock-ups an edit made, so the product shows them in place of the ones they replace: a moved mock-up is a
 * new composite, and only a stored one is listed. Moving the design of an approved mock-up is the seller's own change, so
 * the new pictures stay approved and go to Printify on the next push.
 */
export const useStoreEditedMockups = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ productId, made, keepApproved }: { productId: string; made: string[]; keepApproved: boolean }) => {
      const stored = await importAllGeneratedMockups(productId);
      const waiting = keepApproved
        ? (stored.mockups ?? []).filter((asset) => made.includes(asset.id) && asset.approvalStatus !== "approved")
        : [];
      for (const asset of waiting) await reviewMockupAsset({ id: asset.id, revision: asset.revision, approved: true });
      return stored;
    },
    suppressErrorToast: true,
    onSettled: async (result, _error, { productId }) => {
      if (result?.mockups) queryClient.setQueryData(videoWorkflowKeys.assets(productId), result.mockups);
      await queryClient.invalidateQueries({ queryKey: videoWorkflowKeys.assets(productId) });
      await queryClient.invalidateQueries({ queryKey: workflowProductKeys.all });
    },
  });
};
