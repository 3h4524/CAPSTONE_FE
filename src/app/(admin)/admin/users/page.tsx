"use client";

import React, { useEffect, useState } from "react";
import {
  Activity,
  Calendar,
  Copy,
  CreditCard,
  DollarSign,
  Download,
  Search,
  Shield,
  Users,
  Zap,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import {
  getAdminDashboardMetrics,
  getAdminPlans,
  getAdminUsers,
  suspendAdminUser,
  unlockAdminUser} from "@/api/admin";
import { USER_DIALOG_ON_PHONE } from "@/components/admin/users/admin-user-parts";
import { AdminUsersTable } from "@/components/admin/users/admin-users-table";
import { BanUserModal } from "@/components/admin/users/ban-user-modal";
import { EditUserModal } from "@/components/admin/users/edit-user-modal";
import { PhonePager } from "@/components/commons/data-display/phone-pager";
import { PageHeader } from "@/components/commons/layout/page-header";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAdminOperations } from "@/hooks/queries/use-admin-operations";
import { useIsPhone } from "@/hooks/use-is-phone";
import type { AdminUserDto, GetUsersRequest } from "@/types/admin";
import { cn } from "@/utils/cn";
import { formatVnd } from "@/utils/format-currency";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

const DESKTOP_PAGE_SIZE = 10;
const PHONE_PAGE_SIZE = 5;

export default function AdminUsersPage() {
  const queryClient = useQueryClient();
  const isPhone = useIsPhone();
  const { t, i18n } = useTranslation("common");

  const [request, setRequest] = useState<GetUsersRequest>({
    pageIndex: 1,
    pageSize: DESKTOP_PAGE_SIZE,
    searchTerm: "",
    role: "All",
    plan: "All",
    status: "All",
    sortBy: "LatestJoined",
    sortDesc: true,
  });

  // Other admin pages link here with ?search=<email> (e.g. Content Safety's sellers); it fills the search once.
  useEffect(() => {
    const search = new URLSearchParams(window.location.search).get("search")?.trim();
    if (search) setRequest((prev) => ({ ...prev, searchTerm: search, pageIndex: 1 }));
  }, []);

  const [selectedUser, setSelectedUser] = useState<AdminUserDto | null>(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isBanModalOpen, setIsBanModalOpen] = useState(false);
  const [userToBan, setUserToBan] = useState<AdminUserDto | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const pageRequest = { ...request, pageSize: isPhone ? PHONE_PAGE_SIZE : DESKTOP_PAGE_SIZE };
  const { data: result, isLoading, isError } = useQuery({
    queryKey: ["adminUsers", pageRequest],
    queryFn: () => getAdminUsers(pageRequest),
  });

  const { data: metrics } = useQuery({
    queryKey: ["adminMetrics"],
    queryFn: () => getAdminDashboardMetrics("year"),
  });

  const { data: operations } = useAdminOperations("year");
  const paidShare = metrics?.totalUsers ? Math.round((metrics.activePaidUsers / metrics.totalUsers) * 100) : 0;

  const { data: plansData } = useQuery({
    queryKey: ["adminPlans"],
    queryFn: getAdminPlans,
  });

  const suspendMutation = useMutation({
    mutationFn: (params: { id: string, durationDays: number | null, reason: string }) => suspendAdminUser(params),
    onSuccess: () => {
      toast.success(t("admin.pages.users.toasts.suspendSuccess"));
      queryClient.invalidateQueries({ queryKey: ["adminUsers"] });
      setIsBanModalOpen(false);
    },
    onError: () => toast.error(t("admin.pages.users.toasts.suspendError")),
  });

  const unlockMutation = useMutation({
    mutationFn: unlockAdminUser,
    onSuccess: () => {
      toast.success(t("admin.pages.users.toasts.unlockSuccess"));
      queryClient.invalidateQueries({ queryKey: ["adminUsers"] });
    },
    onError: () => toast.error(t("admin.pages.users.toasts.unlockError")),
  });

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    setRequest((prev) => ({ ...prev, searchTerm: e.target.value, pageIndex: 1 }));
  };

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id);
    toast.success(t("admin.pages.users.toasts.copySuccess"));
  };

  const handlePageChange = (newIndex: number) => {
    setRequest((prev) => ({ ...prev, pageIndex: newIndex }));
  };

  const handleExportCSV = async () => {
    try {
      setIsExporting(true);
      
      const exportRequest = { ...request, pageIndex: 1, pageSize: 999999 };
      const data = await getAdminUsers(exportRequest);
      
      if (!data || data.items.length === 0) {
        toast.error(t("admin.pages.users.toasts.noExportData"));
        return;
      }

      const headers = [t("admin.pages.users.csv.id"), t("admin.pages.users.csv.name"), t("admin.pages.users.csv.email"), t("admin.pages.users.csv.role"), t("admin.pages.users.csv.plan"), t("admin.pages.users.csv.status"), t("admin.pages.users.csv.joinedAt"), t("admin.pages.users.stats.activeJobs"), t("admin.pages.users.csv.planPriceVnd")];
      const csvContent = data.items.map(u => {
        const name = `"${u.fullName.replace(/"/g, '""')}"`;
        const email = `"${u.email}"`;
        const roles = `"${u.roles.join(", ")}"`;
        const date = new Date(u.createdAt).toLocaleDateString();
        const cost = Math.round(u.monthlyApiCost).toString();
        
        return [u.id, name, email, roles, u.plan, u.accountStatus, date, u.totalJobs, cost].join(",");
      });

      const csvData = [headers.join(","), ...csvContent].join("\n");
      const blob = new Blob([csvData], { type: "text/csv;charset=utf-8;" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.setAttribute("hidden", "");
      a.setAttribute("href", url);
      a.setAttribute("download", `apcs_users_export_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      
      toast.success(t("admin.pages.users.toasts.exportedUsers", { count: data.items.length }));
    } catch {
      toast.error(t("admin.pages.users.toasts.exportError"));
    } finally {
      setIsExporting(false);
    }
  };

  const handleViewUser = (user: AdminUserDto) => {
    setSelectedUser(user);
    setIsViewModalOpen(true);
  };

  const handleEditUser = (user: AdminUserDto) => {
    setSelectedUser(user);
    setIsEditModalOpen(true);
  };

  const handleSuspendUser = (user: AdminUserDto) => {
    setUserToBan(user);
    setIsBanModalOpen(true);
  };

  return (
    <>
      <div className="flex h-full flex-col gap-6 p-0 max-md:gap-3">
        <PageHeader
          title={
            <>
              {t("admin.pages.users.title")}<span className="max-md:hidden">{t("admin.pages.users.titleSuffix")}</span>
            </>
          }
          description={t("admin.pages.users.description")}
          actions={
            <Button
              variant="outline"
              size="page-action"
              className="gap-2"
              onClick={handleExportCSV}
              disabled={(!result || result.items.length === 0) || isExporting}
            >
              <Download className="h-4 w-4" />
              {isExporting ? t("admin.pages.users.exporting") : t("admin.pages.users.exportCsv")}
            </Button>
          }
        />

        <div className="grid grid-cols-1 gap-4 max-md:grid-cols-2 max-md:gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="border-ink-200/80 bg-card relative overflow-hidden rounded-xl border p-5 shadow-sm max-md:p-3.5">
            <div className="flex items-center justify-between">
              <p className="text-ink-500 text-sm font-medium">{t("admin.pages.users.stats.totalUsers")}</p>
              <Users className="text-ink-400 h-4 w-4" />
            </div>
            <div className="mt-2">
              <p className="text-ink-900 text-2xl font-bold">{metrics?.totalUsers || 0}</p>
              <p className="text-ink-400 mt-1 text-xs">
                {operations ? t("admin.pages.users.stats.activeSellersThisYear", { count: operations.activeSellers.toLocaleString() }) : t("admin.pages.users.stats.allRegisteredAccounts")}
              </p>
            </div>
          </div>
          <div className="border-ink-200/80 bg-card relative overflow-hidden rounded-xl border p-5 shadow-sm max-md:p-3.5">
            <div className="flex items-center justify-between">
              <p className="text-ink-500 text-sm font-medium">{t("admin.pages.users.stats.activePaidUsers")}</p>
              <CreditCard className="text-ink-400 h-4 w-4" />
            </div>
            <div className="mt-2">
              <p className="text-ink-900 text-2xl font-bold">{metrics?.activePaidUsers || 0}</p>
              <p className="text-ink-400 mt-1 text-xs">{t("admin.pages.users.stats.ofAllUsers", { share: paidShare })}</p>
            </div>
          </div>
          {/* The Dashboard shows this and Active Jobs: a phone goes straight on to the users. */}
          <div className="border-ink-200/80 bg-card relative overflow-hidden rounded-xl border p-5 shadow-sm max-md:hidden">
            <div className="flex items-center justify-between">
              <p className="text-ink-500 text-sm font-medium">{t("admin.pages.users.stats.totalRevenue")}</p>
              <DollarSign className="text-ink-400 h-4 w-4" />
            </div>
            <div className="mt-2">
              <p className="text-ink-900 text-2xl font-bold">
                {formatVnd(metrics?.totalRevenue || 0, i18n.language)}
              </p>
              <p className="text-ink-400 mt-1 text-xs">{t("admin.pages.users.stats.collectedThisYear")}</p>
            </div>
          </div>
          <div className="border-ink-200/80 bg-card relative overflow-hidden rounded-xl border p-5 shadow-sm max-md:hidden">
            <div className="flex items-center justify-between">
              <p className="text-ink-500 text-sm font-medium">{t("admin.pages.users.stats.activeJobs")}</p>
              <Activity className="text-ink-400 h-4 w-4" />
            </div>
            <div className="mt-2">
              <p className="text-ink-900 text-2xl font-bold">{metrics?.activeBatchJobs || 0}</p>
              <p className="text-ink-400 mt-1 text-xs">{t("admin.pages.users.stats.jobsInTotal", { count: (metrics?.totalBatchJobs ?? 0).toLocaleString() })}</p>
            </div>
          </div>
        </div>

        <div className="border-ink-200/80 bg-card flex flex-col gap-4 rounded-xl border p-4 shadow-sm max-md:gap-3 max-md:border-0 max-md:bg-transparent max-md:p-0 max-md:shadow-none">
          {/* Top Filters & Search */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 max-[359px]:grid-cols-2 max-md:grid max-md:w-full max-md:grid-cols-3 max-md:gap-2">
              <div className="relative w-72 max-md:col-span-full max-md:w-full">
                <Search className="text-ink-400 absolute top-2.5 left-2.5 h-4 w-4" />
                <Input
                  placeholder={t("admin.pages.users.filters.searchPlaceholder")}
                  className="bg-card w-full pl-9"
                  value={request.searchTerm}
                  onChange={handleSearch}
                />
              </div>

              <Select
                value={request.role}
                onValueChange={(val) => setRequest((prev) => ({ ...prev, role: val, pageIndex: 1 }))}
              >
                <SelectTrigger className="bg-card w-[120px] max-md:w-full max-md:px-2 max-md:text-xs">
                  <SelectValue placeholder={t("admin.pages.users.filters.allRoles")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">{t("admin.pages.users.filters.allRoles")}</SelectItem>
                  <SelectItem value="Admin">Admin</SelectItem>
                  <SelectItem value="Seller">Seller</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={request.plan}
                onValueChange={(val) => setRequest((prev) => ({ ...prev, plan: val, pageIndex: 1 }))}
              >
                <SelectTrigger className="bg-card w-[120px] max-md:w-full max-md:px-2 max-md:text-xs">
                  <SelectValue placeholder={t("admin.pages.users.filters.allPlans")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">{t("admin.pages.users.filters.allPlans")}</SelectItem>
                  {plansData?.map((planName) => (
                    <SelectItem key={planName} value={planName}>{planName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={request.status}
                onValueChange={(val) => setRequest((prev) => ({ ...prev, status: val, pageIndex: 1 }))}
              >
                <SelectTrigger className="bg-card w-[130px] max-[359px]:col-span-2 max-md:w-full max-md:px-2 max-md:text-xs">
                  <SelectValue placeholder={t("admin.pages.users.filters.allStatuses")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">{t("admin.pages.users.filters.allStatuses")}</SelectItem>
                  <SelectItem value="Active">{t("admin.users.statusActive")}</SelectItem>
                  <SelectItem value="Suspended">{t("admin.users.statusSuspended")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>



          {/* Data Table */}
          <div className="mt-2">
            {isLoading ? (
              <div className="text-ink-500 flex h-64 items-center justify-center text-sm">
                {t("admin.pages.users.table.loadingUsers")}
              </div>
            ) : isError ? (
              <div className="flex h-64 items-center justify-center text-sm text-rose-500">
                {t("admin.pages.users.table.loadError")}
              </div>
            ) : result && result.items.length === 0 ? (
              <div className="text-ink-500 flex h-64 items-center justify-center text-sm">
                {t("admin.pages.users.table.noMatch")}
              </div>
            ) : result ? (
              <div className="flex flex-col gap-4">
                <AdminUsersTable
                  users={result.items}
                  onView={handleViewUser}
                  onEdit={handleEditUser}
                  onSuspend={handleSuspendUser}
                  onUnlock={(user) => unlockMutation.mutate(user.id)}
                  onCopyId={handleCopyId}
                />
                <div className="flex items-center justify-between max-md:flex-col max-md:items-stretch max-md:gap-3">
                  <p className="text-ink-500 text-sm max-md:text-center max-md:text-xs">
                    {t("admin.pages.users.table.showingOf", { count: result.items.length, total: result.totalCount })}
                  </p>
                  {isPhone ? (
                    <PhonePager
                      page={request.pageIndex || 1}
                      pageCount={result.totalPages}
                      onPageChange={handlePageChange}
                      label={t("admin.pages.users.table.userPages")}
                    />
                  ) : (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={(request.pageIndex || 1) <= 1}
                      onClick={() => handlePageChange((request.pageIndex || 1) - 1)}
                    >
                      {t("admin.pages.users.table.previous")}
                    </Button>
                    <div className="text-ink-600 px-2 text-sm">
                      {t("admin.pages.users.table.pageOf", { page: result.pageNumber, total: result.totalPages })}
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={(request.pageIndex || 1) >= result.totalPages}
                      onClick={() => handlePageChange((request.pageIndex || 1) + 1)}
                    >
                      {t("admin.pages.users.table.next")}
                    </Button>
                  </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <Dialog open={isViewModalOpen} onOpenChange={setIsViewModalOpen}>
        <DialogContent className={cn("border-ink-200/50 bg-ink-50 max-w-[480px] overflow-hidden rounded-[24px] border p-0 shadow-2xl", USER_DIALOG_ON_PHONE)}>
          <div className="relative p-8 max-md:p-5">
            {/* Header: Clean & Centered */}
            <div className="flex flex-col items-center text-center">
              <div className="border-ink-100 bg-card flex size-24 items-center justify-center rounded-full border p-1.5 shadow-sm max-md:size-16">
                <div className="bg-ink-900 text-card flex h-full w-full items-center justify-center rounded-full text-3xl font-bold max-md:text-xl">
                  {selectedUser?.fullName.substring(0, 2).toUpperCase()}
                </div>
              </div>
              <DialogTitle className="text-ink-900 mt-5 text-2xl font-bold tracking-tight wrap-anywhere max-md:mt-3 max-md:text-xl">
                {selectedUser?.fullName}
              </DialogTitle>
              <p className="text-ink-500 mt-1.5 text-sm font-medium wrap-anywhere">
                {selectedUser?.email}
              </p>
              <div className="mt-4">
                {selectedUser?.accountStatus.toLowerCase() === "active" && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100/60 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-emerald-700 ring-1 ring-emerald-600/20 ring-inset dark:bg-emerald-500/15 dark:text-emerald-300">
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    {t("admin.pages.users.viewModal.activeAccount")}
                  </span>
                )}
                {selectedUser?.accountStatus.toLowerCase() === "suspended" && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100/60 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-rose-700 ring-1 ring-rose-600/20 ring-inset dark:bg-rose-500/15 dark:text-rose-300">
                    <span className="size-1.5 rounded-full bg-rose-500" />
                    {t("admin.pages.users.viewModal.suspendedAccount")}
                  </span>
                )}
              </div>
            </div>

            {selectedUser && (
              <div className="mt-8 flex flex-col gap-6">
                {/* Info Blocks */}
                <div className="flex flex-col gap-4">
                  {/* Row 1: ID & Role */}
                  <div className="grid grid-cols-2 gap-4 max-md:gap-2.5">
                    <div className="border-ink-100/60 bg-card rounded-2xl border p-4 shadow-sm transition-shadow hover:shadow-md max-md:p-3">
                      <div className="mb-2 flex items-center gap-2">
                        <Shield className="text-ink-400 size-4" />
                        <span className="text-ink-400 text-[10px] font-bold tracking-wider uppercase">{t("admin.pages.users.viewModal.userIdLabel")}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-ink-700 mr-2 truncate font-mono text-sm font-semibold" title={selectedUser.id}>{selectedUser.id.substring(0, 8)}...</span>
                        <button onClick={() => handleCopyId(selectedUser.id)} aria-label={t("admin.users.copyUserId")} className="text-ink-400 hover:text-ink-900 transition-colors">
                          <Copy className="size-4" />
                        </button>
                      </div>
                    </div>
                    <div className="border-ink-100/60 bg-card rounded-2xl border p-4 shadow-sm transition-shadow hover:shadow-md max-md:p-3">
                      <div className="mb-2 flex items-center gap-2">
                        <Users className="text-ink-400 size-4" />
                        <span className="text-ink-400 text-[10px] font-bold tracking-wider uppercase">{t("admin.users.roleLabel")}</span>
                      </div>
                      <span className="text-ink-900 text-sm font-semibold">{selectedUser.roles.join(", ") || t("admin.pages.users.viewModal.roleNone")}</span>
                    </div>
                  </div>

                  {/* Row 2: Plan & Date */}
                  <div className="grid grid-cols-2 gap-4 max-md:gap-2.5">
                    <div className="border-ink-100/60 bg-card rounded-2xl border p-4 shadow-sm transition-shadow hover:shadow-md max-md:p-3">
                      <div className="mb-2 flex items-center gap-2">
                        <Zap className="size-4 text-amber-500" />
                        <span className="text-ink-400 text-[10px] font-bold tracking-wider uppercase">{t("admin.pages.users.viewModal.planLabel")}</span>
                      </div>
                      <span className="text-ink-900 text-sm font-semibold">{selectedUser.plan}</span>
                    </div>
                    <div className="border-ink-100/60 bg-card rounded-2xl border p-4 shadow-sm transition-shadow hover:shadow-md max-md:p-3">
                      <div className="mb-2 flex items-center gap-2">
                        <Calendar className="text-ink-400 size-4" />
                        <span className="text-ink-400 text-[10px] font-bold tracking-wider uppercase">{t("admin.pages.users.viewModal.joinedDate")}</span>
                      </div>
                      <span className="text-ink-900 text-sm font-semibold">{new Date(selectedUser.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>

                  {/* Row 3: Jobs & Cost */}
                  <div className="border-ink-100/60 bg-card flex items-center justify-between rounded-2xl border p-4 shadow-sm transition-shadow hover:shadow-md max-md:p-3">
                    <div>
                      <div className="mb-1 flex items-center gap-2">
                        <Activity className="size-4 text-emerald-500" />
                        <span className="text-ink-400 text-[10px] font-bold tracking-wider uppercase">{t("admin.pages.users.stats.activeJobs")}</span>
                      </div>
                      <span className="text-ink-900 text-xl font-bold">{selectedUser.totalJobs}</span>
                    </div>
                    <div className="bg-ink-100 h-10 w-px"></div>
                    <div className="text-right">
                      <div className="mb-1 flex items-center justify-end gap-2">
                        <span className="text-ink-400 text-[10px] font-bold tracking-wider uppercase">{t("admin.pages.users.viewModal.planPrice")}</span>
                      </div>
                      <span className="text-ink-900 text-xl font-bold">{formatVnd(selectedUser.monthlyApiCost, i18n.language)}</span>
                    </div>
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="mt-2 flex items-center justify-center gap-3 max-md:grid max-md:grid-cols-2 max-md:gap-2.5">
                  <Button variant="outline" className="border-ink-200 bg-card text-ink-700 hover:bg-ink-50 hover:text-ink-900 h-11 flex-1 rounded-xl font-semibold shadow-sm" onClick={() => setIsViewModalOpen(false)}>
                    {t("admin.pages.users.viewModal.close")}
                  </Button>
                  <Button 
                    variant="outline" 
                    className="border-ink-200 bg-card text-ink-700 hover:bg-ink-50 hover:text-ink-900 h-11 flex-1 rounded-xl font-semibold shadow-sm"
                    onClick={() => {
                      setIsViewModalOpen(false);
                      if (selectedUser) handleEditUser(selectedUser);
                    }}
                  >
                    {t("admin.pages.users.viewModal.editUser")}
                  </Button>
                  {selectedUser.accountStatus.toLowerCase() !== "suspended" && (
                    <Button
                      variant="outline"
                      className="border-ink-200 bg-card h-11 flex-1 rounded-xl font-semibold text-rose-600 shadow-sm transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 max-md:col-span-2 dark:text-rose-400 dark:hover:border-rose-500/30 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                      onClick={() => {
                        setIsViewModalOpen(false);
                        handleSuspendUser(selectedUser);
                      }}
                    >
                      {t("admin.pages.users.viewModal.suspendUser")}
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <EditUserModal
        user={selectedUser}
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
      />
      <BanUserModal
        user={userToBan}
        isOpen={isBanModalOpen}
        onClose={() => setIsBanModalOpen(false)}
        onConfirm={(durationDays, reason) => userToBan && suspendMutation.mutate({ id: userToBan.id, durationDays, reason })}
        isLoading={suspendMutation.isPending}
      />
    </>
  );
}
