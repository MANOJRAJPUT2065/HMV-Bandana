import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { AdminUser, Facility, Hostel, Id, ListResponse, Role } from "@/lib/types";
import { formatEnum } from "@/lib/utils";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-controls";

const ROLES: Role[] = ["STUDENT", "WARDEN", "GUARD", "STAFF", "CHIEF_WARDEN"];
const FACILITIES: Facility[] = [
  "GYM",
  "CAFE",
  "LIBRARY",
  "MESS",
  "MAINTENANCE",
  "MEDICAL",
  "COUNSELLING",
];
const needsHostel = (r: Role) => r === "STUDENT" || r === "WARDEN" || r === "GUARD";

export function ChiefUsersPage() {
  const qc = useQueryClient();
  const { user: me } = useAuth();
  const [hostelFilter, setHostelFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState<Role | "">("");
  const [search, setSearch] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("STUDENT");
  const [rollNo, setRollNo] = useState("");
  const [facility, setFacility] = useState<Facility>("GYM");
  const [hostelId, setHostelId] = useState("");
  const [tempPassword, setTempPassword] = useState<{ email: string; password: string } | null>(
    null,
  );

  const hostelsQuery = useQuery({
    queryKey: ["hostels"],
    queryFn: () => api.get<Hostel[]>("/hostels"),
  });

  const usersQuery = useQuery({
    queryKey: ["users", "chief", hostelFilter, roleFilter, search],
    queryFn: () =>
      api.get<ListResponse<AdminUser>>("/users", {
        role: roleFilter || undefined,
        hostel_id: hostelFilter || undefined,
        q: search.trim() || undefined,
        page: 1,
        page_size: 50,
      }),
  });

  const showTempPassword = (u: AdminUser) => {
    if (u.temporary_password) setTempPassword({ email: u.email, password: u.temporary_password });
  };

  const createUser = useMutation({
    mutationFn: () =>
      api.post<AdminUser>("/users", {
        full_name: fullName.trim(),
        email: email.trim(),
        role,
        hostel_id: needsHostel(role)
          ? Number(hostelId || hostelsQuery.data?.[0]?.id) || null
          : null,
        facility: role === "STAFF" ? facility : null,
        roll_no: role === "STUDENT" ? rollNo.trim() : null,
      }),
    onSuccess: (u) => {
      toast.success("Account created (password change required on first login).");
      showTempPassword(u);
      setFullName("");
      setEmail("");
      setRollNo("");
      void qc.invalidateQueries({ queryKey: ["users"] });
      void qc.invalidateQueries({ queryKey: ["students"] });
    },
  });

  const toggleActive = useMutation({
    mutationFn: (u: AdminUser) => api.patch<AdminUser>(`/users/${u.id}`, { is_active: !u.is_active }),
    onSuccess: (u) => {
      toast.success(u.is_active ? "Account re-activated." : "Account deactivated.");
      void qc.invalidateQueries({ queryKey: ["users"] });
    },
  });

  const resetPassword = useMutation({
    mutationFn: (id: Id) => api.post<AdminUser>(`/users/${id}/reset-password`),
    onSuccess: (u) => {
      toast.success("Password reset.");
      showTempPassword(u);
    },
  });

  const canCreate =
    fullName.trim().length > 0 &&
    email.trim().length > 0 &&
    (role !== "STUDENT" || rollNo.trim().length > 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users & Residents"
        subtitle="Manage students, wardens, guards and staff across Kirti, Pragati & Ojasvi hostels."
        action={
          <>
            <Input
              className="w-44"
              placeholder="Search name or email"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select
              className="w-36"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as Role | "")}
            >
              <option value="">All roles</option>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {formatEnum(r)}
                </option>
              ))}
            </Select>
            <Select
              className="w-44"
              value={hostelFilter}
              onChange={(e) => setHostelFilter(e.target.value)}
            >
              <option value="">All hostels</option>
              {(hostelsQuery.data || []).map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </Select>
          </>
        }
      />

      {tempPassword && (
        <Card className="border-teal-border bg-teal-soft p-4 text-sm">
          <p className="font-bold text-teal-hover">Temporary password for {tempPassword.email}</p>
          <p className="mt-1 font-mono text-base">{tempPassword.password}</p>
          <p className="mt-1 text-xs text-warm-muted">
            Shown only once. Share it securely — the user must change it on first login.
          </p>
          <Button size="sm" variant="outline" className="mt-2" onClick={() => setTempPassword(null)}>
            Done
          </Button>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Add Account</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <Label htmlFor="u-name">Full name</Label>
            <Input id="u-name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="u-email">Email</Label>
            <Input id="u-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="u-role">Role</Label>
            <Select id="u-role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {formatEnum(r)}
                </option>
              ))}
            </Select>
          </div>
          {role === "STUDENT" && (
            <div>
              <Label htmlFor="u-roll">Roll No</Label>
              <Input id="u-roll" value={rollNo} onChange={(e) => setRollNo(e.target.value)} />
            </div>
          )}
          {role === "STAFF" && (
            <div>
              <Label htmlFor="u-facility">Facility</Label>
              <Select
                id="u-facility"
                value={facility}
                onChange={(e) => setFacility(e.target.value as Facility)}
              >
                {FACILITIES.map((f) => (
                  <option key={f} value={f}>
                    {formatEnum(f)}
                  </option>
                ))}
              </Select>
            </div>
          )}
          {needsHostel(role) && (
            <div>
              <Label htmlFor="u-hostel">Hostel</Label>
              <Select id="u-hostel" value={hostelId} onChange={(e) => setHostelId(e.target.value)}>
                {(hostelsQuery.data || []).map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div className="sm:col-span-2 lg:col-span-3">
            <Button
              disabled={!canCreate}
              loading={createUser.isPending}
              onClick={() => createUser.mutate()}
            >
              Create Account
            </Button>
          </div>
        </CardContent>
      </Card>

      {usersQuery.isLoading && <LoadingState />}
      {usersQuery.isError && <ErrorState onRetry={() => usersQuery.refetch()} />}
      {usersQuery.data && usersQuery.data.items.length === 0 && (
        <EmptyState title="No users found" />
      )}
      {usersQuery.data && usersQuery.data.items.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {usersQuery.data.items.map((u) => (
            <Card key={u.id} className={`p-4 text-sm ${u.is_active ? "" : "opacity-60"}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold">{u.full_name}</p>
                  <p className="text-xs text-warm-muted">{u.email}</p>
                  <p className="mt-1 text-xs">
                    {formatEnum(u.role)}
                    {u.roll_no ? ` · ${u.roll_no}` : ""}
                    {u.facility ? ` · ${formatEnum(u.facility)}` : ""}
                    {!u.is_active ? " · Inactive" : ""}
                  </p>
                </div>
                {u.hostel_name && <Badge variant="plum">{u.hostel_name}</Badge>}
              </div>
              {u.id !== me?.id && (
                <div className="mt-3 flex gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={resetPassword.isPending}
                    onClick={() => {
                      if (window.confirm(`Reset password for ${u.email}?`)) resetPassword.mutate(u.id);
                    }}
                  >
                    Reset password
                  </Button>
                  <Button
                    size="sm"
                    variant={u.is_active ? "ghost" : "teal"}
                    disabled={toggleActive.isPending}
                    onClick={() => toggleActive.mutate(u)}
                  >
                    {u.is_active ? "Deactivate" : "Activate"}
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
