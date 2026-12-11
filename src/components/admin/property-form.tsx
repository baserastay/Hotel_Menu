"use client";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { propertySchema, type PropertyInput } from "@/lib/schemas";
import { createProperty, updateProperty } from "@/app/admin/_actions/properties";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { ImageUpload } from "@/components/ui/image-upload";
import { siteUrl, slugify } from "@/lib/utils";
import type { Property } from "@/lib/types";

const TZ = ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Asia/Kathmandu", "Europe/London", "America/New_York", "UTC"];

export function PropertyForm({ property }: { property?: Property }) {
  const router = useRouter();
  const { register, handleSubmit, control, setValue, watch, formState: { errors, isSubmitting, dirtyFields } } = useForm<PropertyInput>({
    resolver: zodResolver(propertySchema),
    defaultValues: property ?? { name: "", slug: "", city: "", timezone: "Asia/Kolkata", status: "active" },
  });
  const slug = watch("slug");

  async function onSubmit(v: PropertyInput) {
    const res = property ? await updateProperty(property.id, v) : await createProperty(v);
    if (!res.ok) return toast.error(res.error);
    toast.success(res.message);
    if (!property && res.data) router.push(`/admin/properties/${res.data.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-5 md:grid-cols-2">
      <Field label="Property name" error={errors.name?.message}>
        <Input {...register("name", { onChange: (e) => { if (!property && !dirtyFields.slug) setValue("slug", slugify(e.target.value)); } })} placeholder="Gurugram Hotel" />
      </Field>
      <Field label="Slug (URL)" error={errors.slug?.message} hint={`${siteUrl()}/menu/${slug || "your-slug"}`}>
        <Input {...register("slug")} placeholder="gurugram" />
      </Field>
      <Field label="City" error={errors.city?.message}><Input {...register("city")} /></Field>
      <Field label="State" error={errors.state?.message}><Input {...register("state")} /></Field>
      <Field label="Full address" className="md:col-span-2" error={errors.address?.message}><Input {...register("address")} /></Field>
      <Field label="Contact number" error={errors.contact_number?.message}><Input {...register("contact_number")} inputMode="tel" /></Field>
      <Field label="Email" error={errors.email?.message}><Input type="email" {...register("email")} /></Field>
      <Field label="Timezone" error={errors.timezone?.message}>
        <Select {...register("timezone")}>{TZ.map((t) => <option key={t}>{t}</option>)}</Select>
      </Field>
      <Field label="Status">
        <Select {...register("status")}><option value="active">Active</option><option value="inactive">Inactive</option><option value="archived">Archived</option></Select>
      </Field>
      <Field label="Description" className="md:col-span-2"><Textarea {...register("description")} rows={3} /></Field>
      {property && (
        <>
          <Field label="Logo">
            <Controller control={control} name="logo_url" render={({ field }) => (
              <ImageUpload propertyId={property.id} folder="branding" value={field.value ?? null} onChange={field.onChange} aspect="aspect-square max-w-40" />
            )} />
          </Field>
          <Field label="Cover image">
            <Controller control={control} name="cover_url" render={({ field }) => (
              <ImageUpload propertyId={property.id} folder="branding" value={field.value ?? null} onChange={field.onChange} aspect="aspect-[16/7]" />
            )} />
          </Field>
        </>
      )}
      {!property && <p className="text-xs text-muted md:col-span-2">You can upload the logo and cover image after the property is created. New properties start with default food categories and an empty menu. No data is copied from other properties.</p>}
      <div className="md:col-span-2"><Button type="submit" loading={isSubmitting}>{property ? "Save changes" : "Create property"}</Button></div>
    </form>
  );
}
