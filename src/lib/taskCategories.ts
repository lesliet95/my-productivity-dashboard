export type TaskCategory = "Home" | "Finances" | "Music Lovers" | "Food" | "Self Care" | "Admin" | "Fun";

export const TASK_CATEGORIES: TaskCategory[] = ["Home", "Finances", "Music Lovers", "Food", "Self Care", "Admin", "Fun"];

export const CATEGORY_STYLES: Record<TaskCategory, { pill: string; border: string }> = {
  "Home":         { pill: "bg-blue-100 text-blue-700",     border: "border-l-blue-400" },
  "Finances":     { pill: "bg-green-100 text-green-700",   border: "border-l-green-400" },
  "Music Lovers": { pill: "bg-purple-100 text-purple-700", border: "border-l-purple-400" },
  "Food":         { pill: "bg-orange-100 text-orange-700", border: "border-l-orange-400" },
  "Self Care":    { pill: "bg-pink-100 text-pink-700",     border: "border-l-pink-400" },
  "Admin":        { pill: "bg-slate-100 text-slate-700",   border: "border-l-slate-400" },
  "Fun":          { pill: "bg-yellow-100 text-yellow-800", border: "border-l-yellow-400" },
};
