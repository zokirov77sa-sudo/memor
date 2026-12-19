import type { Blueprint } from "./dna";

/**
 * Har biznesga o'z qiyofasi. Mavzu biznes dunyosidan olinadi: mebel sexi — sanoat va ruletka,
 * to'yxona — anor va oltin, dorixona — toza firuza, do'kon — kobalt va narx yorlig'i,
 * o'quv markazi — sinf doskasi, logistika — asfalt va yo'l belgisi.
 */
export type ThemeId = "usta" | "tantana" | "shifo" | "savdo" | "bilim" | "yol" | "memor";

const FONTS: Record<ThemeId, string> = {
  usta: "family=Archivo:wdth,wght@62..125,400..900",
  tantana: "family=Cormorant+Garamond:wght@500;600;700&family=Manrope:wght@400..800",
  shifo: "family=Onest:wght@400..800",
  savdo: "family=Unbounded:wght@500..800&family=Golos+Text:wght@400..700",
  bilim: "family=Fraunces:opsz,wght@9..144,500..800&family=Golos+Text:wght@400..700",
  yol: "family=Barlow+Condensed:wght@600;700;800&family=Barlow:wght@400;500;600;700",
  memor: "family=Archivo:wdth,wght@62..125,400..900",
};

const RULES: [ThemeId, RegExp][] = [
  ["usta", /mebel|sex\b|sexi|ishlab chiqar|zavod|ustaxona|tikuv|metall|duradgor/i],
  ["tantana", /to['ʻ‘’`]?y|restoran|kafe|choyxona|mehmonxona|banket|tadbir|qandolat|pishiriq|fast.?food|oshxona\b/i],
  ["shifo", /dori|klinika|shifo|stomatolog|tibbiy|apteka|salon|go['ʻ‘’`]?zallik|fitnes|sport zal/i],
  ["bilim", /o['ʻ‘’`]?quv|maktab|kurs|ta['ʻ‘’`]?lim|akademiya|bog['ʻ‘’`]?cha|repetitor/i],
  ["yol", /logistika|yetkazib|taksi|avto|transport|kuryer|yuk tashish|moyka|servis/i],
  ["savdo", /do['ʻ‘’`]?kon|savdo|market|ulgurji|optom|magazin|butik|kiyim|qurilish mollari/i],
  ["usta", /qurilish|ta['ʻ‘’`]?mir|usta/i],
];

export function themeFor(dna: Pick<Blueprint, "business">): { id: ThemeId; fonts: string } {
  const text = `${dna.business.kind} ${dna.business.name}`;
  const id = RULES.find(([, re]) => re.test(text))?.[0] ?? "memor";
  return { id, fonts: `https://fonts.googleapis.com/css2?${FONTS[id]}&display=swap` };
}
