// Small helper: who is visiting, and are they a client or a freelancer?

import type { SupabaseClient } from "@supabase/supabase-js";

export type Viewer = { id: string; role: "client" | "freelancer"; fullName: string } | null;

export async function getViewer(supabase: SupabaseClient): Promise<Viewer> {
  const { data: auth } = await supabase.auth.getClaims();
  const id = auth?.claims?.sub;
  if (!id) return null;

  const { data } = await supabase.from("profiles").select("role, full_name").eq("id", id).maybeSingle();
  return {
    id,
    role: data?.role === "freelancer" ? "freelancer" : "client",
    fullName: data?.full_name ?? "",
  };
}
