"use server";

// Saves the "Edit my profile" form for freelancers.

import { createClient } from "@/lib/supabase/server";

export type ProfileFormState = { error?: string; message?: string };

const MAX_SKILLS = 15;

export async function saveFreelancerProfile(
  _prev: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return { error: "Your login has expired. Please log in again." };

  // 1. Read and check the form.
  const fullName = String(formData.get("fullName") ?? "").trim();
  const headline = String(formData.get("headline") ?? "").trim();
  const bio = String(formData.get("bio") ?? "").trim();
  const categoryId = Number(formData.get("categoryId"));
  const hourlyRate = Number(formData.get("hourlyRate"));
  const yearsExperience = Number(formData.get("yearsExperience"));
  const portfolioUrl = String(formData.get("portfolioUrl") ?? "").trim();
  const isAvailable = formData.get("isAvailable") === "on";
  const skillIds = [...new Set(formData.getAll("skills").map(Number))].filter(Number.isInteger);

  if (!fullName || fullName.length > 80) return { error: "Please enter your name (up to 80 characters)." };
  if (!headline || headline.length > 120) return { error: "Please add a headline (up to 120 characters)." };
  if (bio.length > 2000) return { error: "Your bio is too long (2,000 characters max)." };
  if (!Number.isInteger(categoryId) || categoryId < 1) return { error: "Please choose your main category." };
  if (!(hourlyRate >= 1 && hourlyRate <= 1000)) return { error: "Hourly rate must be between $1 and $1,000." };
  if (!Number.isInteger(yearsExperience) || yearsExperience < 0 || yearsExperience > 60) {
    return { error: "Years of experience must be a whole number from 0 to 60." };
  }
  if (portfolioUrl && !/^https?:\/\//i.test(portfolioUrl)) {
    return { error: "Portfolio link must start with http:// or https://" };
  }
  if (skillIds.length === 0) return { error: "Please pick at least one skill." };
  if (skillIds.length > MAX_SKILLS) return { error: `Please pick at most ${MAX_SKILLS} skills.` };

  // 2. Save the name (stored in "profiles").
  const { error: nameError } = await supabase.from("profiles").update({ full_name: fullName }).eq("id", userId);
  if (nameError) return failed("profiles", nameError.message);

  // 3. Save the details (create the row the first time, update it after).
  const { error: detailsError } = await supabase.from("freelancer_details").upsert({
    id: userId,
    headline,
    bio,
    category_id: categoryId,
    hourly_rate: hourlyRate,
    years_experience: yearsExperience,
    portfolio_url: portfolioUrl || null,
    is_available: isAvailable,
  });
  if (detailsError) return failed("freelancer_details", detailsError.message);

  // 4. Replace the skills list: remove the old one, add the new one.
  const { error: deleteError } = await supabase.from("freelancer_skills").delete().eq("freelancer_id", userId);
  if (deleteError) return failed("freelancer_skills delete", deleteError.message);

  const { error: insertError } = await supabase
    .from("freelancer_skills")
    .insert(skillIds.map((skillId) => ({ freelancer_id: userId, skill_id: skillId })));
  if (insertError) return failed("freelancer_skills insert", insertError.message);

  return { message: "Profile saved!" };
}

function failed(step: string, message: string): ProfileFormState {
  // Full details go to the terminal running `npm run dev`.
  console.error(`[saveFreelancerProfile] ${step}:`, message);
  return { error: "Sorry, we couldn't save your profile. Please try again." };
}
