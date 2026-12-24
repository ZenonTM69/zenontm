"use client";

// The way in for people who don't know the secret word. EasterEgg listens for it.
export default function BinButton() {
  return (
    <button className="bin-btn" onClick={() => window.dispatchEvent(new Event("zt-bin"))}>
      Bin this site
    </button>
  );
}
