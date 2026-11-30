"use client";

import { useState } from "react";
import type { CategoryWithSkills } from "@/lib/freelancers";

// Skill "chips" grouped by category, with a live "3 of 15 selected" counter.
// Used by the freelancer profile form and the "Post a project" form.
// Each ticked chip is sent with the form as name="skills".
export default function SkillPicker({
  categories,
  selectedIds = [],
  max,
  title,
  description,
}: {
  categories: CategoryWithSkills[];
  selectedIds?: number[];
  max: number;
  title: string;
  description: string;
}) {
  const [count, setCount] = useState(selectedIds.length);
  const selected = new Set(selectedIds);

  return (
    <section className="rounded-2xl border border-border p-6">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-semibold">{title}</h2>
        <span className={`text-sm ${count > max ? "text-red-600" : "text-muted"}`}>
          {count} of {max} selected
        </span>
      </div>
      <p className="mt-1 text-sm text-muted">{description}</p>
      <div
        className="mt-5 space-y-5"
        onChange={(e) => {
          // Update the counter whenever a chip is ticked or unticked.
          const box = e.target as HTMLInputElement;
          if (box.name === "skills") setCount((n) => n + (box.checked ? 1 : -1));
        }}
      >
        {categories.map((category) => (
          <fieldset key={category.id}>
            <legend className="text-sm font-medium">{category.name}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {category.skills.map((skill) => (
                <label
                  key={skill.id}
                  className="cursor-pointer rounded-full border border-border px-3 py-1.5 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:checked]:text-brand has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand/40"
                >
                  <input
                    type="checkbox"
                    name="skills"
                    value={skill.id}
                    defaultChecked={selected.has(skill.id)}
                    className="sr-only"
                  />
                  {skill.name}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
    </section>
  );
}
