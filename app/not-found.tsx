import LostPage from "@/components/LostPage";

// Shown when someone visits a page that doesn't exist (e.g. zenontm.meme/whatever).
export const metadata = { title: "Lost · ZenonTM" };

export default function NotFound() {
  return <LostPage />;
}
