import type { InputHTMLAttributes } from "react";

// A labelled text box, reused by every form on the site.
// Extra input settings (min, max, maxLength, placeholder…) can be passed
// through `inputProps`.
export default function FormField({
  label,
  name,
  type = "text",
  defaultValue,
  autoComplete,
  hint,
  required = true,
  inputProps,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string;
  autoComplete?: string;
  hint?: string;
  required?: boolean;
  inputProps?: InputHTMLAttributes<HTMLInputElement>;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <input
        name={name}
        type={type}
        defaultValue={defaultValue}
        autoComplete={autoComplete}
        required={required}
        {...inputProps}
        className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus:border-brand focus:ring-2 focus:ring-brand/30"
      />
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}
