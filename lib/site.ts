// ============================================================
//  ✏️  EDIT THIS FILE to change the text on your website.
//  You never need to touch the other code files just to change words.
//  Text is kept deliberately short – the music and photos say the rest.
// ============================================================

export const profile = {
  name: "ZenonTM",
  handle: "@zenontm",
  domain: "zenontm.meme",
  // The photo that overlaps the big ZENONTM title on the homepage.
  // Put your photo in /public (e.g. /public/me.jpg) and change this to "/me.jpg".
  // A tall (portrait) photo works best.
  // A photo with its background removed (transparent) looks best.
  heroPhoto: "/hero-photo.webp",
  // The photo on the "Have you seen this man" poster (turned black and white by the site).
  posterPhoto: "/poster-photo.jpg",
  heroPhotoAlt: "Portrait photo", // a short description of the photo, for screen readers
  // Optional: a place name shown small in the hero. Leave "" to hide it.
  location: "",
  // Optional: a short line about what you are up to right now, shown under the big title
  // as "CURRENTLY: …". Example: "revising for exams". Leave "" to hide it.
  status: "looking for bill gates THE CUNT",
};

export type Social = {
  name: string;
  handle: string;
  url: string;
  icon: "instagram" | "tiktok" | "snapchat" | "youtube" | "discord" | "x";
  copy?: boolean; // true = clicking copies the handle instead of opening a link (handy for Discord)
  // Follower count shown on the card, typed exactly how you want it to look, e.g. "1,204" or "12.4k".
  // Leave it as "" to hide it. Update it by hand whenever you like.
  followers?: string;
  followersLabel?: string; // e.g. "followers" or "subscribers"
  live?: boolean; // set automatically when the number comes live from Instagram – don't set by hand
};

export const socials: Social[] = [
  {
    // Instagram updates automatically once set up (see README). This number is only
    // the backup shown if the automatic count isn't working.
    name: "Instagram", handle: "@zenontm", url: "https://www.instagram.com/zenontm/", icon: "instagram",
    followers: "", followersLabel: "followers",
  },
  {
    name: "Snapchat", handle: "ZenonTM", url: "https://www.snapchat.com/add/ZenonTM", icon: "snapchat",
    followers: "", followersLabel: "subscribers",
  },
  // Discord doesn't have follower counts, so there's no number here.
  { name: "Discord", handle: "zenontm", url: "https://discord.com/", icon: "discord", copy: true },
  {
    name: "X", handle: "@ZenonTM", url: "https://x.com/ZenonTM", icon: "x",
    followers: "", followersLabel: "followers",
  },
  {
    name: "TikTok", handle: "@zenontm", url: "https://www.tiktok.com/@zenontm", icon: "tiktok",
    followers: "", followersLabel: "followers",
  },
  {
    name: "YouTube", handle: "@zenontm2491", url: "https://www.youtube.com/@zenontm2491", icon: "youtube",
    followers: "", followersLabel: "subscribers",
  },
];

// Where "send me a song" goes: opens a chat with me on Instagram.
export const dm = "https://ig.me/m/zenontm";

// The record player plays a 30-second clip of the real song (from Apple Music).
// false = it goes back to the beat made for this site.
export const songOnDeck = true;

// "Buy me a drink" section. The link opens Revolut with £10 (amount=1000 pence) and a note filled in.
export const drink = {
  url: "https://revolut.me/zenontm?currency=GBP&amount=1000&note=Buy%20me%20a%20drink",
  amountLabel: "£10",
};

// Music: everything in the music section now comes LIVE from your Spotify
// (see lib/spotify.ts and the README). There is no fake music data any more.

// Gallery: YOUR photos and videos, shown in THIS order (put the newest at the top).
// Put files in /public/gallery and add one line each, e.g.
//   { src: "/gallery/beach.jpg", caption: "Beach, June", added: "2026-06-01" },
// Videos: { src: "/gallery/clip.mp4", poster: "/gallery/clip.jpg", video: true }
// caption = what's written on the tape. Keep it short; leave it out and it just says "Tape 5".
// added = the day it went on the site; it shows a "NEW" badge for 3 weeks.
// While this list is empty, the gallery shows a small "Nothing up yet" note.
export type Photo = { src: string; caption?: string; video?: boolean; poster?: string; added?: string };
const clip = (n: number, caption: string, added?: string): Photo => {
  const id = `v${String(n).padStart(2, "0")}`;
  return { src: `/gallery/${id}.mp4`, poster: `/gallery/${id}.jpg`, video: true, caption, added };
};
export const gallery: Photo[] = [
  // added 23 Dec 2026 (newest first)
  clip(19, "NIGHT WALK", "2026-12-23"),
  clip(18, "ONE CAN TOO MANY", "2026-12-23"),
  clip(17, "XMAS DINNER", "2026-12-23"),
  // added 3 Dec 2026
  clip(15, "HOW NOT TO CLIMB", "2026-12-03"),
  clip(14, "SHOES (GOOD ONES)", "2026-12-03"),
  clip(13, "MAN DOWN", "2026-12-03"),
  clip(12, "THE CALL", "2026-12-03"),
  // added 25 Nov 2026
  clip(11, "RUNNING LATE"),
  clip(1, "SMOKING KILLS"),
  clip(2, "TINFOIL + DOG"),
  clip(3, "HEAVY LIFTING"),
  clip(4, "THING ON MY HEAD"),
  clip(5, "I FELL"),
  clip(6, "NO CAMERAS!!"),
  clip(7, "KNOCK KNOCK"),
  clip(8, "OH NO HE'S COMING"),
  clip(9, "JUICE"),
  clip(10, "WHO TURNED IT OFF"),
];

// Short links: zenontm.meme/<name> goes straight there. Every social above works by its name
// (zenontm.meme/instagram), plus these. Add your own like:  shop: "https://…",
// Discord has no link to a person's profile, so that one goes to the poster with my username on it.
const social = Object.fromEntries(socials.map((s) => [s.icon as string, s.copy ? "/#connect" : s.url]));
export const shortLinks: Record<string, string> = {
  ...social,
  ig: social.instagram,
  insta: social.instagram,
  snap: social.snapchat,
  twitter: social.x,
  tt: social.tiktok,
  yt: social.youtube,
  dm,
  song: dm,
  drink: drink.url,
  pint: drink.url,
};

export const navLinks = [
  { href: "#home", label: "Home" },
  { href: "#music", label: "Music" },
  { href: "#recommend", label: "Send a song" },
  { href: "#top", label: "Top" },
  { href: "#gallery", label: "Gallery" },
  { href: "#connect", label: "Socials" },
];
