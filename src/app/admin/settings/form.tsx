"use client";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { useAction } from "@/components/ui/use-action";
import { updateAppSettings } from "@/app/admin/_actions/users";

export function SettingsForm({ initial }: { initial: { app_name: string; default_timezone: string; support_email: string | null } | null }) {
  const { run, pending } = useAction();
  const { register, handleSubmit } = useForm({ defaultValues: initial ?? { app_name: "Hotel Menu Cloud", default_timezone: "Asia/Kolkata", support_email: "" } });
  return (
    <form className="space-y-4" onSubmit={handleSubmit((v) => run(() => updateAppSettings(v)))}>
      <Field label="Platform name"><Input {...register("app_name")} /></Field>
      <Field label="Default timezone for new properties"><Select {...register("default_timezone")}>{["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Europe/London", "UTC"].map((t) => <option key={t}>{t}</option>)}</Select></Field>
      <Field label="Support email"><Input type="email" {...register("support_email")} /></Field>
      <Button loading={pending}>Save settings</Button>
    </form>
  );
}
