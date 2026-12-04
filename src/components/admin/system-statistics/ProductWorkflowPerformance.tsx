"use client";

import { useRef, useState } from "react";
import {
  Activity,
  Box,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock3,
  Gauge,
  GitCompareArrows,
  History,
  Layers3,
  Timer,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";

import { getProductWorkflowAttempts, getProductWorkflowPerformance } from "@/api/system-statistics";
import type { ProductWorkflowRow } from "@/types/system-statistics";
import { useQuery } from "@tanstack/react-query";

export function ProductWorkflowPerformance() {
  const { t, i18n } = useTranslation("common");
  const [month, setMonth] = useState("");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("all");
  const [batch, setBatch] = useState<string>();
  const [workflow, setWorkflow] =
    useState<
      Pick<ProductWorkflowRow, "workflowId" | "workflowRevision" | "artworkCount" | "videoProfile">
    >();
  const [selected, setSelected] = useState<ProductWorkflowRow>();
  const pipelineRef = useRef<HTMLOListElement>(null);
  const report = useQuery({
    queryKey: ["product-workflow-performance", month, page, batch, workflow, status],
    queryFn: () =>
      getProductWorkflowPerformance(
        month,
        page,
        batch,
        workflow?.workflowId,
        workflow?.workflowRevision,
        workflow?.artworkCount,
        workflow?.videoProfile ?? undefined,
        status === "all" ? undefined : status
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
  const periodDate = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeZone: "Asia/Bangkok",
  });
  const periodRange = (from: string, to: string) =>
    periodDate.formatRange(
      new Date(from),
      new Date(Math.max(Date.parse(from), Date.parse(to) - 1))
    );
  const failureRate = (value: number | null) =>
    value == null ? label("noFailureData") : `${number.format(value)}%`;
  const stepName = (step: string) =>
    t(`productWorkflowPerformance.steps.${step}`, { defaultValue: step.replaceAll("-", " ") });
  const duration = (seconds: number | null) =>
    seconds == null
      ? label("insufficient")
      : t("productWorkflowPerformance.minutesValue", { value: minutes(seconds) });
  const stepDuration = (startedAt: string | null, finishedAt: string | null, status: string) => {
    if (!startedAt || !finishedAt)
      return status === "running" ? label("inProgress") : label("durationUnavailable");

    const seconds = Math.max(0, (Date.parse(finishedAt) - Date.parse(startedAt)) / 1000);
    return seconds < 60
      ? t("productWorkflowPerformance.secondsValue", { value: number.format(seconds) })
      : duration(seconds);
  };
  const runStatus = (status: string) =>
    label(
      status === "completed"
        ? "completed"
        : status === "cancelled"
          ? "cancelled"
          : status === "failed"
            ? "failed"
            : status === "running"
              ? "inProgress"
              : "incomplete"
    );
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
          <section
            aria-labelledby="workflow-insights-title"
            className="border-ink-200 bg-ink-50/60 my-4 rounded-xl border p-4"
          >
            <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="bg-card text-ink-600 grid size-8 place-items-center rounded-lg border">
                  <Activity className="size-4" aria-hidden="true" />
                </span>
                <h3 id="workflow-insights-title" className="text-sm font-semibold">
                  {label("insights")}
                </h3>
              </div>
              <dl className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
                {[
                  { key: "selectedPeriod", period: data.current },
                  { key: "previousRetries", period: data.previous },
                ].map(({ key, period }) => (
                  <div key={key} className="flex flex-wrap gap-x-1.5">
                    <dt>{label(key)}</dt>
                    <dd className="text-foreground font-medium">
                      {periodRange(period.fromUtc, period.toUtc)}
                    </dd>
                  </div>
                ))}
              </dl>
            </header>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                {
                  key: "failureRate",
                  icon: CircleAlert,
                  current: failureRate(data.current.recordedFailureRatePercent),
                  previous: failureRate(data.previous.recordedFailureRatePercent),
                  detail: data.current.observedCount
                    ? t("productWorkflowPerformance.failureSample", {
                        failed: number.format(data.current.failedProductCount),
                        observed: number.format(data.current.observedCount),
                        started: number.format(data.current.startedCount),
                      })
                    : undefined,
                  change: data.failureRateChangePoints,
                  positiveIsGood: false,
                  up: "failureUp",
                  down: "failureDown",
                },
                {
                  key: "speed",
                  icon: Gauge,
                  current: duration(data.current.averageSeconds),
                  previous: duration(data.previous.averageSeconds),
                  change: data.improvementPercent,
                  positiveIsGood: true,
                  up: "faster",
                  down: "slower",
                },
                {
                  key: "topFailure",
                  icon: Activity,
                  current: data.current.topErrors?.[0]
                    ? stepName(data.current.topErrors[0].nodeType)
                    : label(data.current.observedCount ? "noRecordedFailures" : "noFailureData"),
                  previous: data.previous.topErrors?.[0]
                    ? [
                        stepName(data.previous.topErrors[0].nodeType),
                        data.previous.topErrors[0].errorCode,
                        `${number.format(data.previous.topErrors[0].failureCount)} ${label("failures")}`,
                      ]
                        .filter(Boolean)
                        .join(" / ")
                    : label(data.previous.observedCount ? "noRecordedFailures" : "noFailureData"),
                  detail: data.current.topErrors?.[0]
                    ? [
                        data.current.topErrors[0].errorCode,
                        `${number.format(data.current.topErrors[0].failureCount)} ${label("failures")}`,
                        `${number.format(data.current.topErrors[0].productCount)} ${label("affected")}`,
                      ]
                        .filter(Boolean)
                        .join(" / ")
                    : undefined,
                },
                {
                  key: "unfinished",
                  icon: Clock3,
                  current: number.format(data.current.unfinishedCount ?? 0),
                  previous: number.format(data.previous.unfinishedCount ?? 0),
                  detail: label("atCutoff"),
                },
              ].map(
                ({
                  key,
                  icon: Icon,
                  current,
                  previous,
                  detail,
                  change,
                  positiveIsGood,
                  up,
                  down,
                }) => (
                  <article
                    key={key}
                    className="bg-card border-ink-200/80 flex min-w-0 flex-col rounded-xl border p-3.5 shadow-2xs"
                  >
                    <h4 className="text-muted-foreground flex items-start gap-2 text-xs font-medium">
                      <Icon className="mt-px size-4 shrink-0" aria-hidden="true" />
                      {label(key)}
                    </h4>
                    <p className="mt-3 text-lg leading-tight font-semibold tabular-nums">
                      {current}
                    </p>
                    {detail && (
                      <p className="text-muted-foreground mt-1 text-xs leading-relaxed">{detail}</p>
                    )}
                    {change != null && (
                      <p
                        className={`mt-2 w-fit rounded-md px-2 py-1 text-xs font-medium ${
                          change === 0
                            ? "bg-ink-100 text-muted-foreground"
                            : change > 0 === positiveIsGood
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                              : "bg-rose-500/10 text-rose-700 dark:text-rose-400"
                        }`}
                      >
                        {change === 0
                          ? label("unchanged")
                          : t(`productWorkflowPerformance.${change > 0 ? up : down}`, {
                              value: number.format(Math.abs(change)),
                            })}
                      </p>
                    )}
                    <div className="mt-auto pt-3">
                      <p className="text-muted-foreground border-ink-200/80 border-t pt-2 text-xs leading-relaxed">
                        {label("previousRetries")}{" "}
                        <span className="text-foreground font-medium">{previous}</span>
                      </p>
                    </div>
                  </article>
                )
              )}
            </div>
          </section>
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
          <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
            <label
              className="text-muted-foreground text-xs font-medium"
              htmlFor="product-status-filter"
            >
              {label("filterStatus")}
            </label>
            <select
              id="product-status-filter"
              className="border-ink-200 bg-card h-9 rounded-lg border px-3 text-sm"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
                setSelected(undefined);
              }}
            >
              <option value="all">{label("allStatuses")}</option>
              {["running", "completed", "failed", "cancelled"].map((value) => (
                <option key={value} value={value}>
                  {t(`productWorkflowPerformance.statuses.${value}`)}
                </option>
              ))}
            </select>
          </div>
          {data.products.length > 0 && (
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
                        {row.status === "completed" && row.completedAt ? (
                          formatDate(row.completedAt)
                        ) : (
                          <span
                            className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${row.status === "cancelled" ? "bg-ink-100 text-muted-foreground" : row.status === "failed" ? "bg-rose-500/10 text-rose-700 dark:text-rose-400" : "bg-amber-500/10 text-amber-700 dark:text-amber-400"}`}
                          >
                            {runStatus(row.status)}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 tabular-nums">{minutes(row.durationSeconds)}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex min-w-max items-center gap-2">
                          <button
                            className={`focus-visible:ring-ring inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium shadow-2xs transition-colors focus-visible:ring-2 focus-visible:outline-none ${selected?.runId === row.runId && selected?.productId === row.productId ? "border-primary/30 bg-primary/10 text-primary" : "bg-card text-foreground hover:border-ink-300 hover:bg-ink-50"}`}
                            type="button"
                            aria-expanded={
                              selected?.runId === row.runId && selected?.productId === row.productId
                            }
                            aria-controls="product-workflow-history"
                            onClick={() => setSelected(row)}
                          >
                            <History className="size-3.5" aria-hidden="true" />
                            {label("history")}
                          </button>
                          {!workflow && row.videoProfile && (
                            <button
                              className="bg-card text-foreground hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-ring inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium shadow-2xs transition-colors focus-visible:ring-2 focus-visible:outline-none"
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
                              <GitCompareArrows className="size-3.5" aria-hidden="true" />
                              {label("sameWorkflow")}
                            </button>
                          )}
                          {row.batchRunId && !batch && (
                            <button
                              className="bg-card text-foreground hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-ring inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium shadow-2xs transition-colors focus-visible:ring-2 focus-visible:outline-none"
                              type="button"
                              onClick={() => {
                                setBatch(row.batchRunId!);
                                setWorkflow(undefined);
                                setPage(1);
                                setSelected(undefined);
                              }}
                            >
                              <Layers3 className="size-3.5" aria-hidden="true" />
                              {label("batch")}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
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
        <section
          id="product-workflow-history"
          aria-labelledby="product-workflow-history-title"
          className="border-ink-200 bg-ink-50/60 mt-4 scroll-mt-24 overflow-hidden rounded-xl border"
        >
          <header className="bg-card border-ink-200 flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="bg-ink-100 text-ink-600 grid size-9 shrink-0 place-items-center rounded-lg">
                <History className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 id="product-workflow-history-title" className="text-sm font-semibold">
                  {label("history")}
                </h3>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <p className="text-muted-foreground max-w-64 truncate text-xs">
                    {selected.productName}
                  </p>
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${selected.status === "cancelled" ? "bg-ink-100 text-muted-foreground" : selected.status === "failed" ? "bg-rose-500/10 text-rose-700 dark:text-rose-400" : selected.status === "completed" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-amber-500/10 text-amber-700 dark:text-amber-400"}`}
                  >
                    {runStatus(selected.status)}
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              className="hover:bg-ink-100 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
              onClick={() => setSelected(undefined)}
            >
              <X className="size-3.5" aria-hidden="true" />
              {label("close")}
            </button>
          </header>
          <div className="p-4">
            {attempts.isPending && <p role="status">{label("loading")}</p>}
            {attempts.isError && <p role="alert">{label("error")}</p>}
            {attempts.data?.length === 0 && <p>{label("emptyHistory")}</p>}
            <div className="flex min-w-0 items-center gap-2">
              {attempts.data && attempts.data.length > 2 && (
                <button
                  type="button"
                  aria-label={label("pipelinePrevious")}
                  title={label("pipelinePrevious")}
                  className="bg-card hover:bg-ink-100 focus-visible:ring-ring grid size-8 shrink-0 place-items-center rounded-full border shadow-2xs focus-visible:ring-2 focus-visible:outline-none"
                  onClick={() => pipelineRef.current?.scrollBy({ left: -360, behavior: "smooth" })}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
              )}
              <ol
                ref={pipelineRef}
                className="flex min-w-0 flex-1 cursor-grab touch-pan-x items-center gap-2 overflow-x-auto px-1 py-2 select-none [scrollbar-width:none] active:cursor-grabbing [&::-webkit-scrollbar]:hidden"
                onPointerDown={(event) => {
                  if (event.pointerType === "mouse" && event.button === 0)
                    event.currentTarget.setPointerCapture(event.pointerId);
                }}
                onPointerMove={(event) => {
                  if (event.pointerType === "mouse" && event.buttons === 1)
                    event.currentTarget.scrollLeft -= event.movementX;
                }}
                onDragStart={(event) => event.preventDefault()}
              >
                {attempts.data?.map((attempt, index) => {
                  const tone =
                    attempt.status === "succeeded"
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      : attempt.status === "failed"
                        ? "bg-rose-500/10 text-rose-700 dark:text-rose-400"
                        : attempt.status === "cancelled"
                          ? "bg-ink-100 text-muted-foreground"
                          : "bg-amber-500/10 text-amber-700 dark:text-amber-400";
                  const StatusIcon =
                    attempt.status === "succeeded"
                      ? CircleCheck
                      : attempt.status === "failed"
                        ? CircleAlert
                        : attempt.status === "cancelled"
                          ? X
                          : Clock3;
                  return (
                    <li key={index} className="flex shrink-0 items-center gap-2">
                      <article className="border-ink-200 bg-card flex w-40 flex-col gap-2 rounded-xl border px-3 py-2.5 text-sm shadow-2xs">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`grid size-6 shrink-0 place-items-center rounded-full ${tone}`}
                          >
                            <StatusIcon className="size-3.5" aria-hidden="true" />
                          </span>
                          <span className="truncate text-xs font-semibold">
                            {t(`productWorkflowPerformance.steps.${attempt.nodeType}`, {
                              defaultValue: attempt.nodeType.replaceAll("-", " "),
                            })}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-muted-foreground truncate text-[11px]">
                            {t(`productWorkflowPerformance.statuses.${attempt.status}`, {
                              defaultValue: attempt.status,
                            })}
                          </span>
                          {!attempt.isNodeSnapshot && attempt.attemptNumber > 1 && (
                            <span className="text-muted-foreground shrink-0 text-[10px]">
                              #{attempt.attemptNumber}
                            </span>
                          )}
                        </div>
                        <span className="text-muted-foreground flex items-center gap-1 text-[11px] tabular-nums">
                          <Timer className="size-3" aria-hidden="true" />
                          {stepDuration(attempt.startedAt, attempt.finishedAt, attempt.status)}
                        </span>
                        {(attempt.errorCode || attempt.failureStage || attempt.errorSummary) && (
                          <p className="line-clamp-2 text-[10px] leading-tight text-rose-700 dark:text-rose-400">
                            {label("attemptError")}{" "}
                            {[attempt.errorCode, attempt.failureStage, attempt.errorSummary]
                              .filter(Boolean)
                              .join(" / ")}
                          </p>
                        )}
                      </article>
                      {index < (attempts.data?.length ?? 0) - 1 && (
                        <span
                          className={`h-0.5 w-5 shrink-0 ${attempt.status === "succeeded" ? "bg-emerald-400" : "bg-ink-200"}`}
                          aria-hidden="true"
                        />
                      )}
                    </li>
                  );
                })}
              </ol>
              {attempts.data && attempts.data.length > 2 && (
                <button
                  type="button"
                  aria-label={label("pipelineNext")}
                  title={label("pipelineNext")}
                  className="bg-card hover:bg-ink-100 focus-visible:ring-ring grid size-8 shrink-0 place-items-center rounded-full border shadow-2xs focus-visible:ring-2 focus-visible:outline-none"
                  onClick={() => pipelineRef.current?.scrollBy({ left: 360, behavior: "smooth" })}
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </section>
      )}
    </section>
  );
}
