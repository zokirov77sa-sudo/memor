import fixture from "@/fixtures/mebel.json";
import { BlueprintSchema, type Blueprint } from "./dna";
import type { Questions } from "./engine";

/**
 * Mashq rejimi (MEMOR_REPLAY=1): dvigatelga ulanmasdan oldindan saqlangan mebel sexi loyihasini
 * jonli oqim tezligida qayta ko'rsatadi. Faqat interfeysni sinash va internet bo'lmagan holat uchun zaxira.
 */
export const replayOn = () => process.env.MEMOR_REPLAY === "1";

export async function replayInterview(): Promise<Questions> {
  await new Promise((r) => setTimeout(r, 1400));
  return {
    understood: ["Mebel sexi, 12 ta usta", "Buyurtma Instagram va Telegramdan", "50% oldindan to'lov olinadi", "Asosiy og'riq — kechikishlar"],
    questions: [
      { q: "Buyurtma qaysi bosqichlardan o'tadi?", options: ["O'lchov, dizayn, kesish, yig'ish", "Faqat kesish va yig'ish", "Har safar har xil"] },
      { q: "Material omborini kim yuritadi?", options: ["Alohida omborchi", "Ustalarning o'zi", "Hech kim"] },
      { q: "Qoldiq to'lov qachon olinadi?", options: ["Yetkazib berishda", "Yig'ishdan keyin", "Bo'lib-bo'lib"] },
    ],
  };
}

export async function replayArchitect(onText: (c: string) => void): Promise<Blueprint> {
  const text = JSON.stringify(fixture);
  const size = 90;
  for (let i = 0; i < text.length; i += size) {
    onText(text.slice(i, i + size));
    await new Promise((r) => setTimeout(r, 230));
  }
  return BlueprintSchema.parse(fixture);
}
