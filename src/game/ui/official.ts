/** Same window as join_football_game in SQL: opens 15 minutes before, closes 2 hours after kickoff. */
export function matchWindow(scheduledAt: string | null, now: number): "non_programme" | "bientot" | "ouvert" | "passe" {
  if (!scheduledAt) return "non_programme";
  const t = new Date(scheduledAt).getTime();
  if (now < t - 15 * 60000) return "bientot";
  if (now > t + 2 * 3600000) return "passe";
  return "ouvert";
}
