import { notFound, redirect } from "next/navigation";
import { shortLinks } from "@/lib/site";

// Short links: zenontm.meme/instagram goes straight to my Instagram, and so on.
// The list is `shortLinks` in lib/site.ts. Anything that isn't on it gets the lost page (404).
export const dynamic = "force-dynamic";

export default function ShortLink({ params }: { params: { link: string } }) {
  const name = params.link.toLowerCase();
  if (!Object.hasOwn(shortLinks, name)) notFound();
  redirect(shortLinks[name]);
}
