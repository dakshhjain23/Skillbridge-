"use client";

import Link from "next/link";
import { startTransition, useActionState, type FormEvent } from "react";
import { saveFreelancerProfile, type ProfileFormState } from "./actions";
import type { CategoryWithSkills, FreelancerProfile } from "@/lib/freelancers";
import FormField from "@/components/FormField";
import FormMessage from "@/components/FormMessage";
import SkillPicker from "@/components/SkillPicker";

const MAX_SKILLS = 15;

export default function FreelancerProfileForm({
  userId,
  fullName,
  profile,
  categories,
}: {
  userId: string;
  fullName: string;
  profile: FreelancerProfile | null; // null = first time filling it in
  categories: CategoryWithSkills[];
}) {
  const [state, formAction, pending] = useActionState<ProfileFormState, FormData>(saveFreelancerProfile, {});

  // Send the form ourselves, so what you typed stays on screen if
  // something needs fixing (normally React clears the form).
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {/* --- About you --- */}
      <section className="space-y-5 rounded-2xl border border-border p-6">
        <h2 className="text-lg font-semibold">About you</h2>
        <FormField
          label="Full name"
          name="fullName"
          defaultValue={fullName}
          autoComplete="name"
          inputProps={{ maxLength: 80 }}
        />
        <FormField
          label="Headline"
          name="headline"
          defaultValue={profile?.headline}
          inputProps={{ maxLength: 120 }}
          hint='One line that sums up what you do, e.g. "React developer for fast, modern websites".'
        />
        <label className="block">
          <span className="text-sm font-medium">Bio</span>
          <textarea
            name="bio"
            rows={6}
            maxLength={2000}
            defaultValue={profile?.bio}
            placeholder="Tell clients about your experience, the kind of work you love, and past results."
            className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus:border-brand focus:ring-2 focus:ring-brand/30"
          />
          <span className="mt-1 block text-xs text-muted">Optional, up to 2,000 characters.</span>
        </label>
      </section>

      {/* --- Work details --- */}
      <section className="space-y-5 rounded-2xl border border-border p-6">
        <h2 className="text-lg font-semibold">Work details</h2>
        <label className="block">
          <span className="text-sm font-medium">Main category</span>
          <select
            name="categoryId"
            required
            defaultValue={profile?.category?.id ?? ""}
            className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus:border-brand focus:ring-2 focus:ring-brand/30"
          >
            <option value="" disabled>
              Choose a category…
            </option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            label="Hourly rate (USD)"
            name="hourlyRate"
            type="number"
            defaultValue={profile?.hourlyRate?.toString()}
            hint="Between $1 and $1,000."
            inputProps={{ min: 1, max: 1000, step: 1 }}
          />
          <FormField
            label="Years of experience"
            name="yearsExperience"
            type="number"
            defaultValue={profile?.yearsExperience?.toString()}
            hint="A whole number, 0 if you're just starting."
            inputProps={{ min: 0, max: 60, step: 1 }}
          />
        </div>
        <FormField
          label="Portfolio link"
          name="portfolioUrl"
          type="url"
          required={false}
          defaultValue={profile?.portfolioUrl ?? undefined}
          hint="Optional. Your website, Behance, GitHub, etc."
        />
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            name="isAvailable"
            defaultChecked={profile?.isAvailable ?? true}
            className="h-4 w-4 accent-[var(--brand)]"
          />
          <span className="text-sm">I&apos;m available for new projects</span>
        </label>
      </section>

      {/* --- Skills --- */}
      <SkillPicker
        categories={categories}
        selectedIds={profile?.skills.map((s) => s.id)}
        max={MAX_SKILLS}
        title="Skills"
        description="Pick the skills you're good at. These are what AI matching uses to find you the right projects."
      />

      <div className="space-y-4">
        <FormMessage error={state.error} message={state.message} />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="submit"
            disabled={pending}
            className="rounded-lg bg-brand px-6 py-2.5 font-semibold text-white hover:bg-brand-hover disabled:opacity-60 dark:text-background"
          >
            {pending ? "Saving…" : "Save profile"}
          </button>
          {(profile || state.message) && (
            <Link href={`/freelancers/${userId}`} className="text-sm font-medium text-brand hover:underline">
              View my public profile →
            </Link>
          )}
        </div>
      </div>
    </form>
  );
}
