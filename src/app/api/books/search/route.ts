import { NextResponse } from "next/server";

export interface BookSearchResult {
  key: string;
  title: string;
  author: string;
  year?: number;
  coverUrl?: string;
  excerpt: string;
}

interface OpenLibraryDoc {
  key?: string;
  title?: string;
  author_name?: string[];
  first_publish_year?: number;
  cover_i?: number;
  subject?: string[];
  first_sentence?: string[] | string;
}

async function fetchWorkDescription(workKey: string): Promise<string> {
  try {
    const res = await fetch(`https://openlibrary.org${workKey}.json`, {
      next: { revalidate: 3600 },
    });
    if (!res.ok) return "";
    const data = (await res.json()) as {
      description?: string | { value?: string };
    };
    if (typeof data.description === "string") return data.description.trim();
    if (typeof data.description?.value === "string") return data.description.value.trim();
    return "";
  } catch {
    return "";
  }
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const query = (searchParams.get("q") ?? "").trim();

  if (query.length < 2) {
    return NextResponse.json({ results: [] });
  }

  try {
    const url = new URL("https://openlibrary.org/search.json");
    url.searchParams.set("q", query);
    url.searchParams.set("limit", "6");
    url.searchParams.set(
      "fields",
      "key,title,author_name,first_publish_year,cover_i,subject,first_sentence"
    );

    const res = await fetch(url.toString(), {
      headers: { "User-Agent": "DebateTheAuthor/1.0 (hackathon app)" },
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: "Open Library search is temporarily unavailable." },
        { status: 502 }
      );
    }

    const data = (await res.json()) as { docs?: OpenLibraryDoc[] };
    const docs = (data.docs ?? []).slice(0, 6);

    const results: BookSearchResult[] = await Promise.all(
      docs.map(async (doc) => {
        const key = doc.key ?? "";
        const title = doc.title ?? "Untitled Book";
        const author = doc.author_name?.[0] ?? "Unknown Author";
        const year = doc.first_publish_year;
        const coverUrl = doc.cover_i
          ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
          : undefined;

        const workDesc = key ? await fetchWorkDescription(key) : "";
        const firstSentence = Array.isArray(doc.first_sentence)
          ? doc.first_sentence[0]
          : doc.first_sentence;
        const subjects = (doc.subject ?? []).slice(0, 6).join(", ");

        const parts = [
          `Book: ${title} by ${author}${year ? ` (${year})` : ""}.`,
          workDesc ? `Overview: ${workDesc.slice(0, 1200)}` : "",
          firstSentence ? `Opening line: "${firstSentence}"` : "",
          subjects ? `Key themes & topics: ${subjects}.` : "",
        ].filter(Boolean);

        return {
          key: key || `${title}-${author}`,
          title,
          author,
          year,
          coverUrl,
          excerpt: parts.join("\n\n"),
        };
      })
    );

    return NextResponse.json({ results });
  } catch (err) {
    console.error("[GET /api/books/search] error:", err);
    return NextResponse.json(
      { error: "Failed to search books right now." },
      { status: 500 }
    );
  }
}
