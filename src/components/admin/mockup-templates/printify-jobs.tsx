"use client";

import { CheckCircle2, Loader2, TriangleAlert, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { adminPrintifyKeys, dismissPrintifyTemplateJob, isJobRunning, jobsPollInterval, listPrintifyTemplateJobs, type PrintifyTemplateJob } from "@/api/admin-mockup-printify";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/helpers/error-message";
import { jobStepText } from "@/helpers/printify-job-step";
import { showToast } from "@/helpers/toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

/**
 * The measuring jobs of the last hour no template was made from yet. A job goes on when its window is closed, and
 * making the template takes a choice of photo: this is the way back to it.
 */
export const PrintifyJobs = ({ onOpen }: { onOpen: (job: PrintifyTemplateJob) => void }) => {
  const { t } = useTranslation("common");
  const queryClient = useQueryClient();
  const { data: jobs } = useQuery({
    queryKey: adminPrintifyKeys.jobs,
    queryFn: ({ signal }) => listPrintifyTemplateJobs(signal),
    refetchInterval: (query) => jobsPollInterval(query.state.data),
  });
  const dismiss = useMutation({
    mutationFn: dismissPrintifyTemplateJob,
    onError: (error) => showToast("error", getErrorMessage(error)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: adminPrintifyKeys.jobs }),
  });
  if (!jobs || jobs.length === 0) return null;

  return (
    <section aria-label={t("admin.mockups.jobs.title")} className="bg-card divide-y rounded-lg border">
      {jobs.map((job) => {
        const running = isJobRunning(job);
        const failed = job.status === "failed";
        const name = `${job.blueprintTitle} (${job.printProviderTitle})`;
        return (
          <div key={job.jobId} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
            {running ? (
              <Loader2 className="text-ink-400 size-4 shrink-0 animate-spin" aria-hidden="true" />
            ) : failed ? (
              <TriangleAlert className="size-4 shrink-0 text-red-600" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-ink-900 truncate text-sm font-medium">{name}</p>
              <p className="text-muted-foreground truncate text-xs">
                {running ? `${jobStepText(job.step, t)}…` : failed ? job.error : t("admin.mockups.jobs.ready")}
              </p>
            </div>
            <Button type="button" size="sm" variant={running || failed ? "outline" : "default"} onClick={() => onOpen(job)}>
              {running ? t("admin.mockups.jobs.follow") : failed ? t("admin.mockups.jobs.seeWhy") : t("admin.mockups.jobs.choosePhoto")}
            </Button>
            {!running && (
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                disabled={dismiss.isPending}
                aria-label={t("admin.mockups.jobs.dismiss", { name })}
                onClick={() => dismiss.mutate(job.jobId)}
              >
                <X aria-hidden="true" />
              </Button>
            )}
          </div>
        );
      })}
    </section>
  );
};
