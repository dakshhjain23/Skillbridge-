"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { createProject, type ProjectFormState } from "../actions";
import type { CategoryWithSkills } from "@/lib/freelancers";
import FormField from "@/components/FormField";
import FormMessage from "@/components/FormMessage";
import SkillPicker from "@/components/SkillPicker";

const inputClass =
  "mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus:border-brand focus:ring-2 focus:ring-brand/30";

// Big clickable cards used for "Fixed price / Hourly" and experience level.
function ChoiceCards({
  name,
  options,
  defaultValue,
}: {
  name: string;
  options: { value: string; title: string; text: string }[];
  defaultValue: string;
}) {
  return (
    <div className={`mt-2 grid gap-3 ${options.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
      {options.map((o) => (
        <label
          key={o.value}
          className="cursor-pointer rounded-xl border border-border p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand/40"
        >
          <input type="radio" name={name} value={o.value} defaultChecked={o.value === defaultValue} className="sr-only" />
          <span className="block text-sm font-semibold">{o.title}</span>
          <span className="mt-0.5 block text-xs text-muted">{o.text}</span>
        </label>
      ))}
    </div>
  );
}

export default function ProjectForm({ categories, today }: { categories: CategoryWithSkills[]; today: string }) {
  const [state, formAction, pending] = useActionState<ProjectFormState, FormData>(createProject, {});

  // Send the form ourselves so typed text stays if something needs fixing.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {/* --- The work --- */}
      <section className="space-y-5 rounded-2xl border border-border p-6">
        <h2 className="text-lg font-semibold">Describe the work</h2>
        <FormField
          label="Project title"
          name="title"
          hint='Short and specific, e.g. "Build a booking website for my yoga studio".'
          inputProps={{ minLength: 5, maxLength: 120 }}
        />
        <label className="block">
          <span className="text-sm font-medium">Description</span>
          <textarea
            name="description"
            rows={8}
            required
            minLength={30}
            maxLength={5000}
            placeholder="What needs to be done? What does a great result look like? Any examples, files or tools to know about?"
            className={inputClass}
          />
          <span className="mt-1 block text-xs text-muted">At least 30 characters. More detail = better matches.</span>
        </label>
        <label className="block">
          <span className="text-sm font-medium">Category</span>
          <select name="categoryId" required defaultValue="" className={inputClass}>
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
      </section>

      {/* --- Skills --- */}
      <SkillPicker
        categories={categories}
        max={10}
        title="Skills needed"
        description="Pick the skills a freelancer needs for this project. AI matching uses these to find the right people."
      />

      {/* --- Budget & timing --- */}
      <section className="space-y-6 rounded-2xl border border-border p-6">
        <h2 className="text-lg font-semibold">Budget and timing</h2>
        <fieldset>
          <legend className="text-sm font-medium">How do you want to pay?</legend>
          <ChoiceCards
            name="budgetType"
            defaultValue="fixed"
            options={[
              { value: "fixed", title: "Fixed price", text: "One price for the whole project" },
              { value: "hourly", title: "Hourly", text: "Pay for the hours worked" },
            ]}
          />
        </fieldset>
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            label="Budget from (USD)"
            name="budgetMin"
            type="number"
            hint="For hourly projects, this is per hour."
            inputProps={{ min: 1, max: 1000000, step: 1 }}
          />
          <FormField
            label="Budget up to (USD)"
            name="budgetMax"
            type="number"
            hint="Use the same number for one exact price."
            inputProps={{ min: 1, max: 1000000, step: 1 }}
          />
        </div>
        <fieldset>
          <legend className="text-sm font-medium">Experience level needed</legend>
          <ChoiceCards
            name="experienceLevel"
            defaultValue="intermediate"
            options={[
              { value: "entry", title: "Entry level", text: "Simple tasks, lower budget" },
              { value: "intermediate", title: "Intermediate", text: "Solid experience" },
              { value: "expert", title: "Expert", text: "Complex work, top skills" },
            ]}
          />
        </fieldset>
        <FormField
          label="Deadline"
          name="deadline"
          type="date"
          required={false}
          hint="Optional. When do you need it done?"
          inputProps={{ min: today }}
        />
      </section>

      <div className="space-y-4">
        <FormMessage error={state.error} />
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-lg bg-brand px-6 py-3 font-semibold text-white hover:bg-brand-hover disabled:opacity-60 sm:w-auto dark:text-background"
        >
          {pending ? "Posting…" : "Post project"}
        </button>
      </div>
    </form>
  );
}
