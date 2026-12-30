import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { defaultRouteFor, useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, Input, Label } from "@/components/ui/form-controls";

const schema = z
  .object({
    current_password: z.string().min(1, "Enter your current password"),
    // Mirrors the backend rule (422 WEAK_PASSWORD): ≥8 chars with a letter, a number and a symbol.
    new_password: z
      .string()
      .min(8, "Use at least 8 characters")
      .regex(/[A-Za-z]/, "Include at least one letter")
      .regex(/\d/, "Include at least one number")
      .regex(/[^A-Za-z0-9]/, "Include at least one symbol"),
    confirm_password: z.string().min(1, "Confirm your new password"),
  })
  .refine((d) => d.new_password === d.confirm_password, {
    path: ["confirm_password"],
    message: "Passwords do not match",
  })
  .refine((d) => d.new_password !== d.current_password, {
    path: ["new_password"],
    message: "New password must be different from the current one",
  });

type FormValues = z.infer<typeof schema>;

export function ChangePasswordPage() {
  const { user, changePassword, logout } = useAuth();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    setSubmitting(true);
    try {
      await changePassword(values.current_password, values.new_password);
      toast.success("Password updated.");
      if (user) {
        navigate(defaultRouteFor({ ...user, must_change_password: false }), {
          replace: true,
        });
      }
    } catch (err) {
      // Toast shown by api client; also pin server field errors (WRONG_PASSWORD, WEAK_PASSWORD…) to inputs.
      if (err instanceof ApiError) {
        for (const [field, message] of Object.entries(err.fields)) {
          if (field === "current_password" || field === "new_password") {
            setError(field, { message });
          }
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-warm-bg p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Change your password</CardTitle>
          <CardDescription>
            {user?.must_change_password
              ? "For your safety, please choose a new password before continuing."
              : "Choose a strong password you don't use elsewhere."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <Label htmlFor="current_password">Current password</Label>
              <Input
                id="current_password"
                type="password"
                {...register("current_password")}
              />
              <FieldError message={errors.current_password?.message} />
            </div>
            <div>
              <Label htmlFor="new_password">New password</Label>
              <Input id="new_password" type="password" {...register("new_password")} />
              <FieldError message={errors.new_password?.message} />
            </div>
            <div>
              <Label htmlFor="confirm_password">Confirm new password</Label>
              <Input
                id="confirm_password"
                type="password"
                {...register("confirm_password")}
              />
              <FieldError message={errors.confirm_password?.message} />
            </div>
            <div className="flex gap-2">
              <Button type="submit" className="flex-1" loading={submitting}>
                Update password
              </Button>
              <Button
                variant="outline"
                onClick={async () => {
                  await logout();
                  navigate("/login", { replace: true });
                }}
              >
                Logout
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
