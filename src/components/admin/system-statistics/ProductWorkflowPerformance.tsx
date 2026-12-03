"use client";

import { useState } from "react";
import { Box, CalendarDays, Clock3, Gauge, History, Timer } from "lucide-react";
import { useTranslation } from "react-i18next";

import { getProductWorkflowAttempts, getProductWorkflowPerformance } from "@/api/system-statistics";
import type { ProductWorkflowRow } from "@/types/system-statistics";
import { useQuery } from "@tanstack/react-query";

export function ProductWorkflowPerformance() {
  const { t, i18n } = useTranslation("common");
  const [month, setMonth] = useState("");
  const [page, setPage] = useState(1);
  const [batch, setBatch] = useState<string>();
  const [workflow, setWorkflow] =
    useState<
      Pick<ProductWorkflowRow, "workflowId" | "workflowRevision" | "artworkCount" | "videoProfile">
    >();
  const [selected, setSelected] = useState<ProductWorkflowRow>();
  const report = useQuery({
    queryKey: ["product-workflow-performance", month, page, batch, workflow],
    queryFn: () =>
      getProductWorkflowPerformance(
        month,
        page,
        batch,
        workflow?.workflowId,
        workflow?.workflowRevision,
        workflow?.artworkCount,
        workflow?.videoProfile ?? undefined
      ),
  });
  const attempts = useQuery({
    queryKey: ["product-workflow-attempts", selected?.runId, selected?.productId],
    queryFn: () => getProductWorkflowAttempts(selected!.runId, selected!.productId),
    enabled: Boolean(selected),
  });
  const label = (key: string) => t(`productWorkflowPerformance.${key}`);
  const number = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 });
  const date = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Bangkok",
  });
  const formatDate = (value: string | null) => (value ? date.format(new Date(value)) : "—");
  const minutes = (seconds: number | null) =>
    seconds === null ? "—" : number.format(seconds / 60);
  const data = report.data;

  return (
    <section className="border-ink-200/80 bg-card mb-4.5 min-w-0 rounded-2xl border p-5 shadow-2xs max-md:order-2 max-md:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="bg-ink-100 text-ink-600 grid size-9 shrink-0 place-items-center rounded-xl">
            <Timer className="size-4" aria-hidden="true" />
          </span>
          <h2 className="text-sm font-semibold sm:text-base">{label("title")}</h2>
        </div>
        <input
          aria-label={label("month")}
          className="border-ink-200 bg-card h-9 max-w-full rounded-lg border px-2.5 text-sm focus-visible:outline-2"
          type="month"
          value={month || data?.month || ""}
          onChange={(event) => {
            setMonth(event.target.value);
            setPage(1);
            setSelected(undefined);
          }}
        />
      </div>
      {report.isPending && <p role="status">{label("loading")}</p>}
      {report.isError && <p role="alert">{label("error")}</p>}
      {data && (
        <>
          <div className="my-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {[
              { key: "completedCount", value: number.format(data.current.count), icon: Box },
              { key: "total", value: minutes(data.current.totalSeconds), icon: Clock3 },
              { key: "average", value: minutes(data.current.averageSeconds), icon: Gauge },
              {
                key: "previousAverage",
                value: minutes(data.previous.averageSeconds),
                icon: History,
              },
            ].map(({ key, value, icon: Icon }) => (
              <div
                key={key}
                className="border-ink-200/80 bg-ink-50/70 min-w-0 rounded-xl border p-3.5"
              >
                <p className="text-muted-foreground flex items-start gap-2 text-xs font-medium">
                  <Icon aria-hidden="true" className="mt-px size-3.5 shrink-0" />
                  {label(key)}
                </p>
                <p className="mt-2 text-2xl leading-none font-semibold tabular-nums">{value}</p>
              </div>
            ))}
          </div>
          <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            <span className="text-muted-foreground">
              {label("change")}{" "}
              <strong
                className={
                  data.improvementPercent === null || data.improvementPercent === 0
                    ? "text-foreground"
                    : data.improvementPercent > 0
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-rose-700 dark:text-rose-400"
                }
              >
                {data.improvementPercent === null
                  ? label("insufficient")
                  : `${number.format(data.improvementPercent)}%`}
              </strong>
            </span>
            {data.current.count > 0 && (
              <span className="text-muted-foreground">
                {label("recordedRetries")}{" "}
                <strong className="text-foreground">
                  {data.current.recordedRetriedCount}/{data.current.count}
                </strong>
                {data.previous.count > 0 && (
                  <>
                    {" "}
                    · {label("previousRetries")} {data.previous.recordedRetriedCount}/
                    {data.previous.count}
                  </>
                )}
              </span>
            )}
          </div>
          {data.current.errors.length > 0 && (
            <div className="mb-3">
              <h3 className="font-medium">{label("recordedErrors")}</h3>
              <ul>
                {data.current.errors.map((error) => (
                  <li className="text-sm" key={`${error.nodeType}/${error.errorCode}`}>
                    {error.nodeType} · {error.errorCode ?? "—"} · {error.failureCount}{" "}
                    {label("failures")}
                    {" · "}
                    {error.productCount} {label("affected")}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {batch && (
            <button
              className="mb-3 underline"
              type="button"
              onClick={() => {
                setBatch(undefined);
                setPage(1);
                setSelected(undefined);
              }}
            >
              {label("clearBatch")}
            </button>
          )}
          {workflow && (
            <button
              className="mb-3 ml-2 underline"
              type="button"
              onClick={() => {
                setWorkflow(undefined);
                setPage(1);
                setSelected(undefined);
              }}
            >
              {label("clearWorkflow")}
            </button>
          )}
          {data.products.length > 0 ? (
            <div className="border-ink-200/80 overflow-x-auto rounded-xl border">
              <table className="w-full min-w-max text-left text-sm">
                <thead className="bg-ink-50 text-muted-foreground text-xs">
                  <tr>
                    {["product", "started", "finished", "duration", "history"].map((key) => (
                      <th className="px-3 py-2.5 font-medium" key={key}>
                        {label(key)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.products.map((row) => (
                    <tr
                      className="border-ink-200/80 hover:bg-ink-50/50 border-t"
                      key={`${row.runId}/${row.productId}`}
                    >
                      <td className="px-3 py-3 font-medium">{row.productName}</td>
                      <td className="px-3 py-3 tabular-nums">{formatDate(row.startedAt)}</td>
                      <td className="px-3 py-3 tabular-nums">
                        {row.completedAt
                          ? formatDate(row.completedAt)
                          : row.hasFailure
                            ? label("failed")
                            : label("incomplete")}
                      </td>
                      <td className="px-3 py-3 tabular-nums">{minutes(row.durationSeconds)}</td>
                      <td className="space-x-2 px-3 py-3 text-xs">
                        <button
                          className="underline"
                          type="button"
                          onClick={() => setSelected(row)}
                        >
                          {label("history")}
                        </button>
                        {!workflow && row.videoProfile && (
                          <button
                            className="underline"
                            type="button"
                            onClick={() => {
                              setWorkflow({
                                workflowId: row.workflowId,
                                workflowRevision: row.workflowRevision,
                                artworkCount: row.artworkCount,
                                videoProfile: row.videoProfile,
                              });
                              setBatch(undefined);
                              setPage(1);
                              setSelected(undefined);
                            }}
                          >
                            {label("sameWorkflow")}
                          </button>
                        )}
                        {row.batchRunId && !batch && (
                          <button
                            className="underline"
                            type="button"
                            onClick={() => {
                              setBatch(row.batchRunId!);
                              setWorkflow(undefined);
                              setPage(1);
                              setSelected(undefined);
                            }}
                          >
                            {label("batch")}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="border-ink-200 bg-ink-50/50 flex flex-col items-center rounded-xl border border-dashed px-4 py-7 text-center">
              <span className="bg-card text-muted-foreground mb-2 grid size-9 place-items-center rounded-lg border">
                <CalendarDays className="size-4" aria-hidden="true" />
              </span>
              <p className="text-sm font-medium">{label("empty")}</p>
              <p className="text-muted-foreground mt-1 text-xs">{label("emptyDescription")}</p>
            </div>
          )}
          {data.rowCount > data.pageSize && (
            <div className="mt-3 flex justify-end gap-2 text-xs [&>button]:rounded-lg [&>button]:border [&>button]:px-3 [&>button]:py-1.5 [&>button:disabled]:opacity-40">
              <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>
                {label("back")}
              </button>
              <button
                type="button"
                disabled={page * data.pageSize >= data.rowCount}
                onClick={() => setPage(page + 1)}
              >
                {label("next")}
              </button>
            </div>
          )}
        </>
      )}
      {selected && (
        <div className="border-ink-200 bg-ink-50/60 mt-4 rounded-xl border p-3.5">
          <button type="button" className="underline" onClick={() => setSelected(undefined)}>
            {label("close")}
          </button>
          {attempts.isPending && <p>{label("loading")}</p>}
          {attempts.isError && <p>{label("error")}</p>}
          {attempts.data?.length === 0 && <p>{label("emptyHistory")}</p>}
          <ul>
            {attempts.data?.map((attempt, index) => (
              <li key={index} className="py-1 text-sm">
                {attempt.nodeType} · #{attempt.attemptNumber} · {attempt.trigger} · {attempt.status}{" "}
                · {formatDate(attempt.requestedAt)} {attempt.failureStage} {attempt.errorCode}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
