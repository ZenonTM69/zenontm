import type { Metadata } from "next";
import Link from "next/link";
import { profile } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy and credits – ZenonTM",
  description: "What this site does with your data (very little), and where things on it come from.",
};

// Keep this page true: if you add analytics, a contact form, accounts or adverts, update it.
export default function Privacy() {
  return (
    <main className="plain on-sun">
      <div className="plain-in">
        <Link href="/" className="plain-back">Back to {profile.domain}</Link>
        <h1>Privacy and credits</h1>
        <p className="plain-lead">
          This is one person&apos;s hobby site. There are no accounts, no adverts and no visitor tracking, and nobody sells your data.
        </p>

        <h2>What gets used, and why</h2>
        <h3>Your IP address</h3>
        <p>
          Every website needs it to send you the page. This site doesn&apos;t save it. Vercel, the company that hosts this site, keeps
          its own short-term technical logs. The legal reason for this is legitimate interests: keeping the site running.
        </p>
        <h3>Things saved on your device</h3>
        <p>
          The site remembers whether you muted it, the colour you picked, which stickers you saw last and that you&apos;ve seen the
          loading screen. It stays in your browser, isn&apos;t used to track you, and goes away when you clear your browsing data.
        </p>
        <h3>Other companies</h3>
        <p>
          Album covers and song previews load straight from Spotify, Apple and stats.fm&apos;s servers, so those servers see your IP address,
          as with any picture on the web. Links to Instagram, Snapchat, X, TikTok, YouTube, Discord, Spotify and Revolut take you to
          those sites, which have their own privacy rules. Some of these companies are outside Europe.
        </p>

        <h2>Your rights</h2>
        <p>
          You can ask what the site holds about you, ask for it to be deleted, or object to it being used. Message me on any of{" "}
          <Link href="/#connect">my socials</Link>. If you&apos;re not happy with the answer, you can complain to your country&apos;s data protection regulator. In Gibraltar that&apos;s the{" "}
          <a href="https://www.gra.gi" target="_blank" rel="noopener noreferrer">Gibraltar Regulatory Authority</a>, and in the UK it&apos;s the{" "}
          <a href="https://ico.org.uk/make-a-complaint/" target="_blank" rel="noopener noreferrer">ICO</a>.
        </p>

        <h2>Credits</h2>
        <p>
          Song details, artists and album covers are supplied by <a href="https://open.spotify.com" target="_blank" rel="noopener noreferrer">Spotify</a>.
          Listening stats come from <a href="https://stats.fm/zenontm" target="_blank" rel="noopener noreferrer">stats.fm</a>. Song clips on the record player are
          provided courtesy of iTunes. Covers, music and
          logos belong to their owners. This site isn&apos;t made or endorsed by any of them.
        </p>
        <h2>Is something here yours?</h2>
        <p>
          Some stickers are memes that have been round the internet a few times. If one is yours, or you&apos;re in a photo or video
          and don&apos;t want to be, <Link href="/#connect">message me</Link> and I&apos;ll take it down.
        </p>
        <p className="plain-date">Last updated 24 December 2026</p>
      </div>
    </main>
  );
}
