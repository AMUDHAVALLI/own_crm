"use client";

import * as React from "react";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useTheme } from "@/app/providers";
import { useToast } from "@/components/ui/toast";
import { cn, toLocalDateString } from "@/lib/utils";
import {
  Shield,
  Download,
  Mail,
  Lock,
  Activity,
  Sun,
  Moon,
  UserPlus,
  Users,
} from "lucide-react";

interface TeamUser {
  id: string;
  name: string | null;
  email: string | null;
  role: string;
  createdAt?: string;
  _count?: { leads: number; calls: number; tasks: number };
}

export default function SettingsPage() {
  const { data: session } = useSession();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();

  const userRole = session?.user?.role || "USER";
  const isAdmin = userRole === "ADMIN";

  const [exportFormat, setExportFormat] = React.useState<"json" | "csv">("csv");
  const [exportingModel, setExportingModel] = React.useState<string | null>(null);

  // Change password modal
  const [pwModalOpen, setPwModalOpen] = React.useState(false);
  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [pwSaving, setPwSaving] = React.useState(false);

  // Admin team management
  const [teamUsers, setTeamUsers] = React.useState<TeamUser[]>([]);
  const [newUserModalOpen, setNewUserModalOpen] = React.useState(false);
  const [newUserName, setNewUserName] = React.useState("");
  const [newUserEmail, setNewUserEmail] = React.useState("");
  const [newUserPassword, setNewUserPassword] = React.useState("");
  const [newUserRole, setNewUserRole] = React.useState<"USER" | "ADMIN">("USER");
  const [creatingUser, setCreatingUser] = React.useState(false);

  const loadTeamUsers = React.useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await fetch("/api/users");
      if (res.ok) {
        const data = await res.json();
        setTeamUsers(data.users || []);
      }
    } catch {
      // ignore
    }
  }, [isAdmin]);

  React.useEffect(() => {
    void loadTeamUsers();
  }, [loadTeamUsers]);

  const handleExport = async (model: string) => {
    setExportingModel(model);
    try {
      const res = await fetch(`/api/export?format=${exportFormat}&model=${model}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast({
          type: "error",
          title: "Export failed",
          description: err.error || "Unable to export records.",
        });
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${model}_export_${toLocalDateString(new Date())}.${exportFormat}`;
      a.click();
      URL.revokeObjectURL(url);
      toast({
        type: "success",
        title: "Export ready",
        description: `Downloaded ${model} as ${exportFormat.toUpperCase()}.`,
      });
    } catch {
      toast({ type: "error", title: "Network error during export" });
    } finally {
      setExportingModel(null);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast({ type: "error", title: "New passwords do not match" });
      return;
    }
    setPwSaving(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (res.ok) {
        toast({ type: "success", title: "Password updated successfully" });
        setPwModalOpen(false);
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } else {
        toast({
          type: "error",
          title: "Failed to update password",
          description: data.error,
        });
      }
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setPwSaving(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingUser(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newUserName,
          email: newUserEmail,
          password: newUserPassword,
          role: newUserRole,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        toast({
          type: "success",
          title: "Team member created",
          description: `${data.email} can now sign in.`,
        });
        setNewUserModalOpen(false);
        setNewUserName("");
        setNewUserEmail("");
        setNewUserPassword("");
        setNewUserRole("USER");
        await loadTeamUsers();
      } else {
        toast({
          type: "error",
          title: "Failed to create user",
          description: data.error,
        });
      }
    } catch {
      toast({ type: "error", title: "Network error" });
    } finally {
      setCreatingUser(false);
    }
  };

  const handleRoleToggle = async (target: TeamUser) => {
    const nextRole = target.role === "ADMIN" ? "USER" : "ADMIN";
    try {
      const res = await fetch("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: target.id, role: nextRole }),
      });
      const data = await res.json();
      if (res.ok) {
        toast({ type: "success", title: `Updated role to ${nextRole}` });
        await loadTeamUsers();
      } else {
        toast({
          type: "error",
          title: "Cannot update role",
          description: data.error,
        });
      }
    } catch {
      toast({ type: "error", title: "Network error" });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Manage your account, appearance, data backups, and team access
        </p>
      </div>

      {/* Account & Appearance */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Account</CardTitle>
            <CardDescription>Your profile, role, and password</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-sm">
                <Shield className="h-4 w-4 text-primary" />
                <span className="font-medium">Role</span>
              </div>
              <Badge variant={isAdmin ? "sky" : "secondary"}>
                {userRole}
              </Badge>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-sm">
                <Mail className="h-4 w-4 text-brand-sky" />
                <span className="font-medium">Email</span>
              </div>
              <span className="text-sm text-muted-foreground">
                {session?.user?.email || "—"}
              </span>
            </div>

            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-2.5 text-sm">
                <Lock className="h-4 w-4 text-primary" />
                <span className="font-medium">Password</span>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPwModalOpen(true)}
              >
                Change Password
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Appearance</CardTitle>
            <CardDescription>
              Teal &amp; Sky-Blue theme mode preference
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={cn(
                  "flex items-center justify-center gap-2 rounded-xl border p-4 text-sm font-medium transition-all cursor-pointer",
                  theme === "light"
                    ? "border-brand-sky bg-accent text-accent-foreground ring-2 ring-brand-sky/30"
                    : "border-border bg-background/70 text-muted-foreground hover:text-foreground"
                )}
              >
                <Sun className="h-4 w-4" />
                Light Mode
              </button>
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={cn(
                  "flex items-center justify-center gap-2 rounded-xl border p-4 text-sm font-medium transition-all cursor-pointer",
                  theme === "dark"
                    ? "border-brand-sky bg-accent text-accent-foreground ring-2 ring-brand-sky/30"
                    : "border-border bg-background/70 text-muted-foreground hover:text-foreground"
                )}
              >
                <Moon className="h-4 w-4" />
                Dark Mode
              </button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Data Export */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Data Export &amp; Backup</CardTitle>
            <CardDescription>
              Download your CRM records cleanly in CSV or JSON format
            </CardDescription>
          </div>
          <div className="inline-flex rounded-lg border border-border bg-background p-1">
            {(["csv", "json"] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setExportFormat(fmt)}
                className={cn(
                  "rounded-md px-3 py-1 text-xs font-semibold uppercase transition-colors cursor-pointer",
                  exportFormat === fmt
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {fmt}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { id: "leads", label: "Leads" },
              { id: "calls", label: "Calls" },
              { id: "follow-ups", label: "Follow-ups" },
              { id: "tasks", label: "Tasks" },
              { id: "linkedin", label: "LinkedIn" },
            ].map((item) => (
              <Button
                key={item.id}
                variant="outline"
                onClick={() => handleExport(item.id)}
                disabled={exportingModel !== null}
                className="w-full"
              >
                <Download className="h-4 w-4 text-brand-sky" />
                {exportingModel === item.id ? "Exporting..." : item.label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Admin Team Management */}
      {isAdmin && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="h-4 w-4 text-primary" />
                Team Management
              </CardTitle>
              <CardDescription>
                Create CRM accounts and manage team roles
              </CardDescription>
            </div>
            <Button
              variant="gradient"
              size="sm"
              onClick={() => setNewUserModalOpen(true)}
            >
              <UserPlus className="h-4 w-4" />
              Add Team Member
            </Button>
          </CardHeader>
          <CardContent>
            <div className="space-y-2.5">
              {teamUsers.map((member) => (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/70 p-3.5"
                >
                  <div>
                    <p className="text-sm font-semibold">
                      {member.name || "Unnamed User"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {member.email}
                      {member._count
                        ? ` • ${member._count.leads} leads • ${member._count.calls} calls`
                        : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={member.role === "ADMIN" ? "sky" : "secondary"}
                    >
                      {member.role}
                    </Badge>
                    {member.id !== session?.user?.id && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleRoleToggle(member)}
                      >
                        Make {member.role === "ADMIN" ? "User" : "Admin"}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Security Notice */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Security &amp; Audit</CardTitle>
          <CardDescription>Authentication and activity tracking</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-xl border border-border bg-background/70 p-4">
            <div className="mb-1.5 flex items-center gap-2 text-sm font-semibold">
              <Activity className="h-4 w-4 text-primary" />
              <span>Activity Audit Logging</span>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              All lead interactions (calls, stage changes, follow-ups, tasks, and
              LinkedIn outreach) are timestamped and attributed to the authenticated
              user across protected API endpoints.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Change Password Modal */}
      <Modal
        open={pwModalOpen}
        onClose={() => setPwModalOpen(false)}
        title="Change Password"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleChangePassword} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Current Password
            </label>
            <Input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              New Password (min 6 characters)
            </label>
            <Input
              type="password"
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Confirm New Password
            </label>
            <Input
              type="password"
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPwModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="gradient" disabled={pwSaving}>
              {pwSaving ? "Updating..." : "Update Password"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create User Modal */}
      <Modal
        open={newUserModalOpen}
        onClose={() => setNewUserModalOpen(false)}
        title="Add Team Member"
        description="Create a new user account for your CRM team."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Full Name
            </label>
            <Input
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              placeholder="Alex Rivera"
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Email
            </label>
            <Input
              type="email"
              value={newUserEmail}
              onChange={(e) => setNewUserEmail(e.target.value)}
              placeholder="alex@company.com"
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Initial Password
            </label>
            <Input
              type="password"
              minLength={6}
              value={newUserPassword}
              onChange={(e) => setNewUserPassword(e.target.value)}
              placeholder="Min 6 characters"
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Role
            </label>
            <Select
              value={newUserRole}
              onChange={(e) =>
                setNewUserRole(e.target.value as "USER" | "ADMIN")
              }
            >
              <option value="USER">Standard User</option>
              <option value="ADMIN">Administrator</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setNewUserModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="gradient" disabled={creatingUser}>
              {creatingUser ? "Creating..." : "Create User"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
