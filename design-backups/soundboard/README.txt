MEME SOUNDBOARD (parked – not on the site yet)

To switch it back on:
1. Rename Soundboard.tsx.txt -> components/Soundboard.tsx
   and soundboard.ts.txt -> lib/soundboard.ts
2. Paste soundboard.css at the end of app/globals.css
3. In app/page.tsx: import Soundboard from "@/components/Soundboard";
   and add a section before the Gallery:
     <section id="sounds" className="section">
       <SectionHead title="Soundboard" text="Smash the keys. Hit REC, make a combo, send it to someone." />
       <Reveal><Soundboard /></Reveal>
     </section>
4. In lib/site.ts navLinks add  { href: "#sounds", label: "Sounds" },  before Gallery
5. (optional) components/SmartCursor.tsx: if (el.closest(".sb-key")) return "SMASH";

Real sounds: put mp3s in public/sounds and add  sound: "/sounds/x.mp3"  to a key in lib/soundboard.ts.
