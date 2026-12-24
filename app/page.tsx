import Navbar from "@/components/Navbar";
import Clock from "@/components/Clock";
import Reveal from "@/components/Reveal";
import SpotifyCard from "@/components/SpotifyCard";
import TopCharts from "@/components/TopCharts";
import Telly from "@/components/Telly";
import MissingPoster from "@/components/MissingPoster";
import SocialBar from "@/components/SocialBar";
import HeroTitle from "@/components/HeroTitle";
import LiveStatus from "@/components/LiveStatus";
import Logo from "@/components/Logo";
import IntroSound from "@/components/IntroSound";
import Stickers from "@/components/Stickers";
import BigTitle from "@/components/BigTitle";
import Magnetic from "@/components/Magnetic";
import EasterEgg from "@/components/EasterEgg";
import Preloader from "@/components/Preloader";
import HeroDepth from "@/components/HeroDepth";
import ClickBurst from "@/components/ClickBurst";
import SmartCursor from "@/components/SmartCursor";
import HoverSounds from "@/components/HoverSounds";
import Tools from "@/components/Tools";
import KaraokeStrip from "@/components/KaraokeStrip";
import ListenStats from "@/components/ListenStats";
import SongOfDay from "@/components/SongOfDay";
import MoodColor from "@/components/MoodColor";
import Screensaver from "@/components/Screensaver";
import DrinkChase from "@/components/DrinkChase";
import Pint from "@/components/Pint";
import BreakGlass from "@/components/BreakGlass";
import BinButton from "@/components/BinButton";
import Icon from "@/components/Icons";
import { profile, socials as baseSocials, gallery, drink, dm } from "@/lib/site";
import { getInstagramFollowers, formatCount } from "@/lib/instagram";
import { getTopArtists, getTopTracks, spotifyConfigured, type SpotifyArtist, type SpotifyTrack } from "@/lib/spotify";
import AlbumWall, { type WallItem } from "@/components/AlbumWall";
import TastePoster, { topGenres } from "@/components/TastePoster";

// Rebuild this page in the background at most once an hour (keeps counts and the artist banner fresh).
export const revalidate = 3600;

// Every section sits on one of four grounds (see "GROUNDS" in globals.css). They're all mixed
// from the colour of the record that's playing:
//   on-field = that colour · on-night = its darkest shade · on-sun and on-blush = its neighbours on
//   the colour wheel, one each side (for red: peach and pink)
function Band({ id, on, children, className = "" }: { id: string; on: "field" | "night" | "sun" | "blush"; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} className={`band on-${on} ${className}`}>
      {children}
    </section>
  );
}

function SectionHead({ title, text }: { title: string; text?: string }) {
  return (
    <Reveal>
      <div className="section-head">
        <h2>{title}</h2>
        {text && <p>{text}</p>}
      </div>
    </Reveal>
  );
}

// Real top artists + tracks (last 6 months), fetched at most once an hour.
// Used for the scrolling banner, the taste poster and the album wall. Empty = those parts hide.
async function topMusic(): Promise<{ artists: SpotifyArtist[]; tracks: SpotifyTrack[] }> {
  if (!spotifyConfigured()) return { artists: [], tracks: [] };
  const [artists, tracks] = await Promise.all([
    getTopArtists("medium_term", 50).catch(() => [] as SpotifyArtist[]),
    getTopTracks("medium_term", 50).catch(() => [] as SpotifyTrack[]),
  ]);
  return { artists, tracks };
}

export default async function Home() {
  const [igFollowers, top] = await Promise.all([getInstagramFollowers(), topMusic()]);
  const artists = top.artists.slice(0, 12).map((a) => a.name);
  // Taste poster: most common genres, or top artist names if Spotify gives no genres
  const genres = topGenres(top.artists);
  const posterMode = genres.length >= 3 ? "genres" : "artists";
  const posterRows = posterMode === "genres" ? genres : top.artists.slice(0, 8).map((a) => a.name);
  // Album wall: one tile per album (no repeats), up to 20
  const seen = new Set<string>();
  const wall: WallItem[] = [];
  for (const t of top.tracks) {
    const img = t.thumb ?? t.image;
    if (!img || seen.has(t.album + img)) continue;
    seen.add(t.album + img);
    wall.push({ key: t.id, image: img, album: t.album, artists: t.artists, url: t.url });
    if (wall.length === 20) break;
  }
  // Instagram's number is only ever shown when it really came from Instagram (marked "live").
  const socials = baseSocials.map((s) =>
    s.icon === "instagram" && igFollowers !== null ? { ...s, followers: formatCount(igFollowers), live: true } : s
  );

  return (
    <>
      <Preloader />
      {/* Without JavaScript: no loading screen, and nothing waits for it */}
      <noscript>
        <style>{".preloader{display:none!important}*{animation-play-state:running!important}"}</style>
      </noscript>
      <Navbar />
      <IntroSound />
      <Magnetic />
      <EasterEgg />
      <HeroDepth />
      <ClickBurst />
      <HoverSounds />
      <Tools />
      <MoodColor />
      <Screensaver />
      <DrinkChase />
      <SmartCursor />

      <main>
        {/* ================= HOME ================= */}
        <section id="home" className="hero on-field">
          <div className="stage">
            <div className="rays" aria-hidden="true" />
            <HeroTitle photo={profile.heroPhoto} photoAlt={profile.heroPhotoAlt} />
            {profile.status && (
              <p className="bubble">
                <span>Currently</span> {profile.status}
              </p>
            )}
            <Stickers />
          </div>
          {/* The dark podium the portrait stands behind: what's playing + every social */}
          <div className="podium">
            <div className="podium-in">
              <div className="podium-top">
                <LiveStatus />
                <Clock />
              </div>
              <SocialBar socials={socials} />
            </div>
          </div>
        </section>

        {/* ================= MUSIC ================= */}
        <Band id="music" on="night">
          <KaraokeStrip />
          <div className="wrap">
            <SectionHead title="On the record player" text="Drop the needle. Scratch it. Break nothing." />
            <SpotifyCard />
          </div>
        </Band>

        {/* Scrolling banner of my real top artists (only shown when Spotify is connected) */}
        {artists.length > 0 && (
          <div className="marquee" aria-hidden="true">
            <div className="marquee-track">
              {[...artists, ...artists].map((name, i) => (
                <span key={i}>{name}</span>
              ))}
            </div>
          </div>
        )}

        {/* ================= HOW MUCH I LISTEN ================= */}
        <Band id="stats" on="field">
          <div className="wrap">
            <ListenStats />
          </div>
        </Band>

        {/* ================= SONG OF THE DAY ================= */}
        <Band id="song-of-the-day" on="sun">
          <div className="wrap">
            <SectionHead title="Song of the day" text="Whatever I've played the most today." />
            <SongOfDay />
          </div>
        </Band>

        {/* ================= SEND ME A SONG ================= */}
        <Band id="recommend" on="night">
          <div className="wrap">
            <Reveal>
              <div className="rec on-sun">
                <span className="rec-stamp" aria-hidden="true"><Logo size={52} /></span>
                <h2>Send me a song</h2>
                <p>Just DM me the song you want me to listen to. Doesn&apos;t matter if I&apos;ve already heard it, send it anyway.</p>
                <a className="btn" href={dm} target="_blank" rel="noopener noreferrer">
                  <Icon name="instagram" size={20} /> DM me on Instagram
                </a>
              </div>
            </Reveal>
          </div>
        </Band>

        {/* ================= TOP ================= */}
        <Band id="top" on="blush">
          <div className="wrap">
            <div className="head-row">
              <SectionHead title="My top music" />
              <BreakGlass drinkUrl={drink.url} />
            </div>
            <TopCharts />
          </div>
        </Band>

        {/* ================= TASTE (poster + album wall) ================= */}
        {(posterRows.length > 0 || wall.length > 0) && (
          <Band id="taste" on="field">
            <div className="wrap">
              <SectionHead title="What it all sounds like" text="The last six months." />
              <div className="taste-grid">
                <TastePoster rows={posterRows} mode={posterMode} />
                <AlbumWall items={wall} />
              </div>
            </div>
          </Band>
        )}

        {/* ================= GALLERY (photos + videos) ================= */}
        <Band id="gallery" on="night">
          <div className="wrap">
            <SectionHead title="Gallery" text="Grab a tape and stick it in." />
            <Telly photos={gallery} />
          </div>
        </Band>

        {/* ================= BUY ME A DRINK ================= */}
        <section id="drink" className="band on-sun drink">
          <div className="wrap drink-in">
            <Pint />
            <div className="drink-text">
              <h2>Buy me a drink</h2>
              <p>If you&apos;ve enjoyed anything here, you can buy me a drink. Completely optional, and thank you.</p>
              <a className="revolut-btn" href={drink.url} target="_blank" rel="noopener noreferrer" aria-label={`Buy me a drink: send ${drink.amountLabel} on Revolut (opens in a new tab)`}>
                <span className="rv-badge">
                  <Icon name="revolut" size={22} />
                </span>
                <span className="rv-text">
                  <strong>Send {drink.amountLabel}</strong>
                  <small>Opens Revolut</small>
                </span>
              </a>
            </div>
          </div>
        </section>

        {/* ================= SOCIALS ================= */}
        <Band id="connect" on="night">
          <MissingPoster socials={socials} photo={profile.posterPhoto} status={profile.status} />
        </Band>
      </main>

      <footer className="footer on-field">
        <BigTitle />
        <div className="footer-inner">
          <a href="#home" className="footer-logo" aria-label="Back to the top">
            <Logo size={40} />
            <span>{profile.name}</span>
          </a>
          <p>
            Music info from <a href="https://open.spotify.com" target="_blank" rel="noopener noreferrer">Spotify</a> and{" "}
            <a href="https://stats.fm/zenontm" target="_blank" rel="noopener noreferrer">stats.fm</a>. <a href="/privacy">Privacy and credits</a>
          </p>
          <BinButton />
          <a href="#home" className="to-top" aria-label="Back to top">
            <Icon name="up" size={18} />
          </a>
        </div>
      </footer>
    </>
  );
}
