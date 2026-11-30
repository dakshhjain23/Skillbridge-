// A coloured box for form errors (red) or success messages (green).
export default function FormMessage({ error, message }: { error?: string; message?: string }) {
  if (!error && !message) return null;
  return (
    <p
      role={error ? "alert" : "status"}
      className={`rounded-lg border px-4 py-3 text-sm ${
        error ? "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300" : "border-green-500/40 bg-green-500/10 text-green-800 dark:text-green-300"
      }`}
    >
      {error ?? message}
    </p>
  );
}
