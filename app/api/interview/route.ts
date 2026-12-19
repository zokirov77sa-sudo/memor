import { interview } from "@/lib/engine";
import { replayOn, replayInterview } from "@/lib/replay";

export const maxDuration = 60;

export async function POST(req: Request) {
  const { description } = (await req.json()) as { description?: string };
  if (!description || description.trim().length < 15)
    return Response.json({ error: "Biznesingiz haqida biroz batafsilroq gapirib bering." }, { status: 400 });
  try {
    return Response.json(replayOn() ? await replayInterview() : await interview(description.trim()));
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Dvigatel hozir javob bermadi. Qayta urinib ko'ring." }, { status: 502 });
  }
}
