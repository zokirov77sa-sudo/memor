/**
 * AI dvigateli sozlamasi. Me'mor modelga bog'lanib qolmagan: dvigatelni shu yerda
 * yoki muhit o'zgaruvchilari orqali almashtirish mumkin.
 */
export const MODEL = {
  main: process.env.MEMOR_MODEL || "claude-opus-5-5",
  cli: process.env.MEMOR_CLI_MODEL || "opus",
} as const;
