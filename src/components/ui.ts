// Kopīgie stili: pogas, ievades lauki, kartītes. Krāsas nāk no globals.css @theme.

const buttonBase =
  "inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-[background-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] disabled:pointer-events-none";

export const button = {
  primary: `${buttonBase} h-11 px-5 bg-ink text-white hover:bg-ink-2 disabled:bg-ink/15 disabled:text-ink-3`,
  secondary: `${buttonBase} h-11 px-5 bg-card text-ink shadow-card hover:bg-well disabled:text-ink-4`,
  ghost: `${buttonBase} h-9 px-3 text-ink-2 hover:bg-ink/5 hover:text-ink`,
  danger: `${buttonBase} h-10 px-4 bg-danger text-white hover:bg-danger/90 disabled:bg-danger/40`,
} as const;

export const field =
  "mt-1.5 block h-11 w-full rounded-lg border border-line-strong bg-well px-3 text-base text-ink transition-[border-color,box-shadow] duration-150 placeholder:text-ink-4 hover:border-ink/30 focus:border-sea focus:bg-card focus:shadow-[0_0_0_3px_rgb(29_90_133/0.15)] focus:outline-none aria-invalid:border-danger";

export const label = "text-sm font-medium text-ink-2";

export const card = "rounded-xl bg-card shadow-card";

export const link = "font-medium text-sea underline decoration-sea/30 underline-offset-2 hover:decoration-sea";
