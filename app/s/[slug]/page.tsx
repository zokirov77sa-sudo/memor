import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import Runtime from "@/components/Runtime";
import { getSystem } from "@/lib/store";

export default function Page({ params, searchParams }: PageProps<"/s/[slug]">) {
  return (
    <Suspense fallback={<main className="rt-missing"><p>Tizim yuklanmoqda…</p></main>}>
      <SystemPage params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function SystemPage({ params, searchParams }: { params: PageProps<"/s/[slug]">["params"]; searchParams: PageProps<"/s/[slug]">["searchParams"] }) {
  await connection();
  const { slug } = await params;
  const sp = await searchParams;
  const doc = await getSystem(slug);
  // Muhandis yozgan o'ziga xos ilova bo'lsa, o'shani ochamiz (?classic — zaxira ko'rinish)
  if (doc?.app?.html && sp.classic === undefined) redirect(`/a/${slug}`);
  if (!doc) {
    return (
      <main className="rt-missing">
        <h1>Bu manzilda tizim yo&lsquo;q</h1>
        <p>Havolani tekshiring yoki <a href="/">Me&rsquo;mor</a> orqali yangi tizim quring.</p>
      </main>
    );
  }
  return (
    <>
      <title>{`${doc.dna.business.name} — boshqaruv tizimi`}</title>
      <Runtime initial={doc} />
    </>
  );
}
