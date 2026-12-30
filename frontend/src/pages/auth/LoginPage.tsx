import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { ShieldCheck } from "lucide-react";
import { defaultRouteFor, useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, Input, Label } from "@/components/ui/form-controls";

const schema = z.object({
  username: z.string().trim().min(3, "Enter your email or roll number"),
  password: z.string().min(1, "Enter your password"),
});

type FormValues = z.infer<typeof schema>;

const DEMO_ACCOUNTS = [
  { label: "Student (Kirti)", email: "student01@hmv.test" },
  { label: "Warden (Kirti)", email: "warden.kirti@hmv.test" },
  { label: "Chief Warden", email: "chief@hmv.test" },
  { label: "Guard (Kirti)", email: "guard.kirti@hmv.test" },
  { label: "Gym Staff", email: "gym@hmv.test" },
  { label: "Cafe Staff", email: "cafe@hmv.test" },
  { label: "Library Staff", email: "library@hmv.test" },
  { label: "Mess Staff", email: "mess@hmv.test" },
  { label: "Maintenance", email: "maintenance@hmv.test" },
  { label: "Medical Staff", email: "medical@hmv.test" },
  { label: "Counsellor", email: "counsellor@hmv.test" },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    setSubmitting(true);
    try {
      const user = await login(values.username, values.password);
      navigate(defaultRouteFor(user), { replace: true });
    } catch {
      // Error toast shown by api client
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-warm-bg px-4 py-8">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-plum text-white shadow-sm">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-extrabold text-plum">HMV Hostel Hub</h1>
          <p className="mt-1 text-sm text-warm-muted">
            Hans Raj Mahila Maha Vidyalaya, Jalandhar
          </p>
          <p className="mt-1 text-xs font-medium text-teal-hover">
            Kirti · Pragati · Ojasvi Girls&apos; Hostels
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Sign in</CardTitle>
            <CardDescription>
              Use your college email or roll number and password.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div>
                <Label htmlFor="username">Email or Roll Number</Label>
                <Input
                  id="username"
                  autoComplete="username"
                  placeholder="student01@hmv.test"
                  {...register("username")}
                />
                <FieldError message={errors.username?.message} />
              </div>

              <div>
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  {...register("password")}
                />
                <FieldError message={errors.password?.message} />
              </div>

              <Button type="submit" className="w-full" size="lg" loading={submitting}>
                Sign in
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="mt-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Demo Accounts (password: Demo@1234)</CardTitle>
            <CardDescription className="text-xs">
              Tap any role to fill credentials (made-up student project data).
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-1.5">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setValue("username", acc.email, { shouldValidate: true });
                  setValue("password", "Demo@1234", { shouldValidate: true });
                }}
                className="min-h-[34px] rounded-full border border-plum-border bg-plum-soft px-3 text-xs font-semibold text-plum hover:bg-plum-border/50"
              >
                {acc.label}
              </button>
            ))}
          </CardContent>
        </Card>
      </div>

      <footer className="mt-8 text-center text-xs text-warm-muted">
        Student project · not an official HMV system
      </footer>
    </div>
  );
}
