"use client";

import React, { useEffect, useState } from "react";
import { Activity, Calendar, Camera, Loader2, Mail, ShieldAlert, ShieldCheck, UserCircle2, Zap } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { sendResetPasswordLink, updateAdminUser } from "@/api/admin";
import { USER_DIALOG_FOOTER_ON_PHONE,USER_DIALOG_ON_PHONE } from "@/components/admin/users/admin-user-parts";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AdminUserDto, UpdateAdminUserRequest } from "@/types/admin";
import { cn } from "@/utils/cn";
import { formatVnd } from "@/utils/format-currency";
import { useMutation, useQueryClient } from "@tanstack/react-query";

interface EditUserModalProps {
  user: AdminUserDto | null;
  isOpen: boolean;
  onClose: () => void;
}

const ROLES = [
  { id: "Admin", label: "Admin" },
  { id: "Seller", label: "Seller" },
];

export const EditUserModal = ({ user, isOpen, onClose }: EditUserModalProps) => {
  const queryClient = useQueryClient();
  const { t, i18n } = useTranslation("common");

  const [formData, setFormData] = useState<UpdateAdminUserRequest>({
    fullName: "",
    email: "",
    birthday: null,
    avatarUrl: null,
    accountStatus: "active",
    roles: [],
  });

  const [isEditingAvatar, setIsEditingAvatar] = useState(false);

  useEffect(() => {
    if (user) {
      setFormData({
        fullName: user.fullName,
        email: user.email,
        birthday: user.birthday ? user.birthday.split("T")[0] : null,
        avatarUrl: user.avatarUrl,
        accountStatus: user.accountStatus.toLowerCase(),
        roles: user.roles.length > 0 ? [user.roles[0]] : [],
      });
      setIsEditingAvatar(false);
    }
  }, [user, isOpen]);

  const updateMutation = useMutation({
    mutationFn: (data: UpdateAdminUserRequest) => updateAdminUser(user!.id, data),
    onSuccess: () => {
      toast.success(t("admin.users.editModal.toastUpdated"));
      queryClient.invalidateQueries({ queryKey: ["adminUsers"] });
      onClose();
    },
    onError: (error: unknown) => {
      const err = error as { response?: { data?: { title?: string } } };
      toast.error(err?.response?.data?.title || t("admin.users.editModal.toastUpdateFailed"));
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: () => sendResetPasswordLink(user!.id),
    onSuccess: () => {
      toast.success(t("admin.users.editModal.toastResetSent"));
    },
    onError: () => {
      toast.error(t("admin.users.editModal.toastResetFailed"));
    },
  });

  if (!user) return null;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleRoleSelect = (roleId: string) => {
    setFormData((prev) => ({ ...prev, roles: [roleId] }));
  };

  const handleSave = () => {
    if (!formData.fullName || !formData.email) {
      toast.error(t("admin.users.editModal.toastFullNameEmailRequired"));
      return;
    }

    if (formData.birthday) {
      const selectedDate = new Date(formData.birthday);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (selectedDate >= today) {
        toast.error(t("admin.users.editModal.toastBirthdayPast"));
        return;
      }
    }

    const submitData = {
      ...formData,
      birthday: formData.birthday || null,
      accountStatus: formData.accountStatus.charAt(0).toUpperCase() + formData.accountStatus.slice(1)
    };

    updateMutation.mutate(submitData);
  };

  const activeRole = formData.roles[0] || "";
  const isSeller = activeRole.toLowerCase() === "seller";

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={cn("border-ink-200/50 bg-ink-50 max-h-[90vh] max-w-[480px] overflow-y-auto rounded-[24px] border p-0 shadow-2xl [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>button]:hidden", USER_DIALOG_ON_PHONE)}>
        <div className="relative p-8 pb-6 max-md:p-5 max-md:pb-0">
          
          {/* Header & Avatar: Matching View Detail exactly */}
          <div className="flex flex-col items-center text-center">
            <div className="group relative cursor-pointer">
              <div className="border-ink-100 bg-card flex size-24 items-center justify-center rounded-full border p-1.5 shadow-sm max-md:size-16">
                <Avatar className="h-full w-full">
                  <AvatarImage src={formData.avatarUrl || ""} alt={formData.fullName} className="rounded-full object-cover" />
                  <AvatarFallback className="bg-ink-900 text-card flex h-full w-full items-center justify-center rounded-full text-3xl font-bold">
                    {formData.fullName.substring(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
              </div>

              {/* Overlay Edit Button */}
              <div
                className="absolute inset-0 m-1.5 flex items-center justify-center rounded-full bg-black/50 opacity-0 backdrop-blur-[1px] transition-opacity group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                onClick={() => setIsEditingAvatar(!isEditingAvatar)}
              >
                <Camera className="size-6 text-white drop-shadow-md" />
              </div>
            </div>

            <DialogTitle className="text-ink-900 mt-5 text-2xl font-bold tracking-tight max-md:mt-3 max-md:text-xl">
              {t("admin.users.editModal.title")}
            </DialogTitle>
            <p className="text-ink-500 mt-1 text-sm font-medium">
              {t("admin.users.editModal.subtitle")}
            </p>
          </div>

          <div className="mt-8 flex flex-col gap-5 max-md:mt-5 max-md:gap-3">

            {/* Avatar URL Edit Field */}
            {isEditingAvatar && (
              <div className="animate-in fade-in slide-in-from-top-2 border-ink-100/60 bg-card rounded-2xl border p-4 shadow-sm">
                <div className="mb-2 flex items-center gap-2">
                  <Camera className="text-ink-400 size-4" />
                  <span className="text-ink-400 text-[10px] font-bold tracking-wider uppercase">{t("admin.users.editModal.avatarUrlLabel")}</span>
                </div>
                <Input
                  id="avatarUrl"
                  name="avatarUrl"
                  value={formData.avatarUrl || ""}
                  onChange={handleChange}
                  placeholder="https://example.com/avatar.jpg"
                  className="border-ink-200 focus-visible:ring-ink-400 h-9 text-sm"
                />
              </div>
            )}

            {/* General Info Block */}
            <div className="border-ink-100/60 bg-card space-y-4 rounded-2xl border p-4 shadow-sm transition-shadow hover:shadow-md">
              <div>
                <div className="mb-2 flex items-center gap-2">
                  <UserCircle2 className="text-ink-400 size-4" />
                  <Label htmlFor="fullName" className="text-ink-400 text-[10px] font-bold tracking-wider uppercase">{t("admin.users.editModal.fullNameLabel")}</Label>
                </div>
                <Input
                  id="fullName"
                  name="fullName"
                  value={formData.fullName}
                  onChange={handleChange}
                  className="border-ink-200 focus-visible:ring-ink-400 h-10 text-sm"
                />
              </div>

              <div>
                <div className="mb-2 flex items-center gap-2">
                  <Mail className="text-ink-400 size-4" />
                  <Label htmlFor="email" className="text-ink-400 text-[10px] font-bold tracking-wider uppercase">{t("admin.users.editModal.emailLabel")}</Label>
                </div>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  value={formData.email}
                  onChange={handleChange}
                  className="border-ink-200 focus-visible:ring-ink-400 h-10 text-sm"
                />
              </div>

              <div>
                <div className="mb-2 flex items-center gap-2">
                  <Calendar className="text-ink-400 size-4" />
                  <Label htmlFor="birthday" className="text-ink-400 text-[10px] font-bold tracking-wider uppercase">{t("admin.users.editModal.birthdayLabel")}</Label>
                </div>
                <Input
                  id="birthday"
                  name="birthday"
                  type="date"
                  max={new Date(Date.now() - 86400000).toISOString().split('T')[0]}
                  value={formData.birthday || ""}
                  onChange={handleChange}
                  className="border-ink-200 focus-visible:ring-ink-400 h-10 text-sm"
                />
              </div>

              <div>
                <div className="mb-2 flex items-center gap-2">
                  <Activity className="text-ink-400 size-4" />
                  <Label className="text-ink-400 text-[10px] font-bold tracking-wider uppercase">{t("admin.users.editModal.statusLabel")}</Label>
                </div>
                <Select
                  value={formData.accountStatus}
                  onValueChange={(val) => setFormData((prev) => ({ ...prev, accountStatus: val }))}
                >
                  <SelectTrigger className="border-ink-200 focus:ring-ink-400 h-10 w-full text-sm">
                    <SelectValue placeholder={t("admin.users.editModal.selectStatusPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active" className="text-sm font-semibold">{t("admin.users.statusActive")}</SelectItem>
                    <SelectItem value="pending_verification" className="text-sm font-semibold">{t("admin.users.statusPending")}</SelectItem>
                    <SelectItem value="suspended" className="text-sm font-semibold text-rose-600 dark:text-rose-400">{t("admin.users.statusSuspended")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Role Block */}
            <div className="border-ink-100/60 bg-card rounded-2xl border p-4 shadow-sm transition-shadow hover:shadow-md">
              <div className="mb-3 flex items-center gap-2">
                <ShieldAlert className="text-ink-400 size-4" />
                <Label className="text-ink-400 text-[10px] font-bold tracking-wider uppercase">{t("admin.users.roleLabel")}</Label>
              </div>
              <div className="flex gap-2">
                {ROLES.map((role) => {
                  const isSelected = activeRole.toLowerCase() === role.id.toLowerCase();
                  return (
                    <button
                      key={role.id}
                      type="button"
                      onClick={() => handleRoleSelect(role.id)}
                      className={cn(
                        "flex-1 rounded-lg border py-2 text-center text-sm font-semibold transition-all duration-200 ease-out",
                        isSelected
                          ? "border-ink-900 bg-ink-900 text-card shadow-sm"
                          : "border-ink-200 bg-card text-ink-600 hover:bg-ink-50"
                      )}
                    >
                      {role.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Seller Info Block */}
            {isSeller && (
              <div className="flex items-center justify-between rounded-2xl border border-indigo-100/60 bg-indigo-50/30 p-4 shadow-sm transition-shadow hover:shadow-md dark:border-indigo-500/30 dark:bg-indigo-500/10">
                <div>
                  <div className="mb-1 flex items-center gap-2">
                    <Zap className="size-4 text-indigo-500" />
                    <span className="text-[10px] font-bold tracking-wider text-indigo-400 uppercase">{t("admin.users.editModal.currentPlan")}</span>
                  </div>
                  <span className="mt-1 inline-block rounded-full bg-indigo-100 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-indigo-700 uppercase dark:bg-indigo-500/15 dark:text-indigo-300">{user.plan}</span>
                </div>
                <div className="h-10 w-px bg-indigo-100 dark:bg-indigo-500/15"></div>
                <div className="text-right">
                  <div className="mb-1 flex items-center justify-end gap-2">
                    <span className="text-[10px] font-bold tracking-wider text-indigo-400 uppercase">{t("admin.users.editModal.planPricePerMo")}</span>
                  </div>
                  <span className="text-lg font-bold text-indigo-900 dark:text-indigo-300">{formatVnd(user.monthlyApiCost, i18n.language)}</span>
                </div>
              </div>
            )}

            {/* Password Reset Block */}
            <div className="border-ink-100/60 bg-card rounded-2xl border p-4 shadow-sm transition-shadow hover:shadow-md">
              <div className="mb-3 flex items-center gap-2">
                <ShieldCheck className="text-ink-400 size-4" />
                <span className="text-ink-400 text-[10px] font-bold tracking-wider uppercase">{t("admin.users.editModal.passwordLabel")}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-400 font-mono text-lg leading-none">••••••••</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-ink-200 text-ink-600 hover:bg-ink-50 hover:text-ink-900 h-8 rounded-lg text-xs font-semibold shadow-sm"
                  onClick={() => resetPasswordMutation.mutate()}
                  disabled={resetPasswordMutation.isPending}
                >
                  {resetPasswordMutation.isPending ? (
                    <Loader2 className="text-ink-500 mr-2 size-3 animate-spin" />
                  ) : (
                    <Mail className="text-ink-500 mr-1.5 size-3" />
                  )}
                  {t("admin.users.editModal.resetPassword")}
                </Button>
              </div>
            </div>

          </div>

          {/* Footer Actions */}
          <div className={cn("mt-8 flex items-center justify-center gap-3", USER_DIALOG_FOOTER_ON_PHONE)}>
            <Button 
              type="button" 
              variant="outline" 
              onClick={onClose} 
              className="border-ink-200 bg-card text-ink-700 hover:bg-ink-50 hover:text-ink-900 h-11 flex-1 rounded-xl font-semibold shadow-sm"
            >
              {t("admin.users.cancel")}
            </Button>
            <Button 
              onClick={handleSave} 
              disabled={updateMutation.isPending}
              className="bg-ink-900 text-card hover:bg-ink-800 h-11 flex-1 rounded-xl font-semibold shadow-sm transition-all active:scale-[0.98]"
            >
              {updateMutation.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
              {t("admin.users.editModal.saveChanges")}
            </Button>
          </div>

        </div>
      </DialogContent>
    </Dialog>
  );
};
