"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";

const schema = z.object({ email: z.string().email("Enter a valid email"), password: z.string().min(1, "Enter your password") });

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [forgot, setForgot] = useState(false);
  const { register, handleSubmit, getValues, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });
  const suspended = params.get("error") === "suspended";

  async function onSubmit(v: z.infer<typeof schema>) {
    const sb = createClient();
    const { error } = await sb.auth.signInWithPassword(v);
    if (error) {
      toast.error(/banned/i.test(error.message) ? "This account has been suspended." : error.message === "Invalid login credentials" ? "Incorrect email or password." : error.message);
      return;
    }
    await sb.rpc("touch_last_login");
    const next = params.get("next");
    router.replace(next && next.startsWith("/admin") ? next : "/admin");
    router.refresh();
  }

  async function sendReset() {
    const email = getValues("email");
    if (!email) return toast.error("Enter your email first");
    const { error } = await createClient().auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth/callback?next=/account/password` });
    if (error) toast.error(error.message); else toast.success("If that account exists, a reset link has been sent.");
    setForgot(false);
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="w-full max-w-sm space-y-5">
      <div>
        <h1 className="font-serif text-3xl">Welcome back</h1>
        <p className="mt-1 text-sm text-muted">Sign in to manage your properties.</p>
      </div>
      {suspended && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">Your account is suspended. Contact the owner.</p>}
      <Field label="Email" error={errors.email?.message}><Input type="email" autoComplete="email" {...register("email")} /></Field>
      {!forgot && <Field label="Password" error={errors.password?.message}><Input type="password" autoComplete="current-password" {...register("password")} /></Field>}
      {forgot ? (
        <Button type="button" className="w-full" onClick={sendReset}>Send reset link</Button>
      ) : (
        <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>Sign in</Button>
      )}
      <button type="button" className="text-sm text-gold-dark hover:underline" onClick={() => setForgot(!forgot)}>
        {forgot ? "Back to sign in" : "Forgot password?"}
      </button>
    </form>
  );
}
