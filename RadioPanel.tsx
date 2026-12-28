import { useCallback, useEffect, useRef, useState } from "react";
import { Headphones, Search, Play, Pause, Radio, Globe2, Heart, RefreshCw, Volume2, Signal, AlertCircle, Youtube } from "lucide-react";
import "./RadioPanel.css";
import OfflineNotice from "./OfflineNotice";

type Station = { stationuuid: string; name: string; url: string; url_resolved?: string; homepage?: string; favicon?: string; country?: string; countrycode?: string; language?: string; tags?: string; codec?: string; bitrate?: number };
type RadioMode = "popular" | "ghana" | "world" | "favorites";
const FAVORITES_KEY = "lumen-play-radio-favorites-v1";

function readFavorites(): Station[] {
  try { const value = localStorage.getItem(FAVORITES_KEY); return value ? JSON.parse(value) as Station[] : []; } catch { return []; }
}

function readRadioCache<T>(key: string): T | null {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) as T : null;
  } catch {
    return null;
  }
}

function radioCacheKey(mode: RadioMode, term: string) {
  return "lumen-play-radio-stations-v1:" + mode + ":" + encodeURIComponent(term.trim().toLowerCase());
}

async function getServers(): Promise<string[]> {
  const response = await fetch("https://all.api.radio-browser.info/json/servers", { cache: "no-store" });
  if (!response.ok) throw new Error("Radio directory servers could not be reached.");
  const data = await response.json();
  const servers = (Array.isArray(data) ? data : []).map((item: unknown) => typeof item === "string" ? item : (item as { name?: string })?.name || "").filter(Boolean);
  if (!servers.length) throw new Error("No radio directory servers are available.");
  const start = Math.floor(Math.random() * servers.length);
  return [...servers.slice(start), ...servers.slice(0, start)].map((server: string) => server.startsWith("http") ? server : "https://" + server);
}

async function radioRequest<T>(path: string): Promise<T> {
  const servers = await getServers();
  let lastError: unknown;
  for (const server of servers) {
    try {
      const response = await fetch(server + path, { headers: { Accept: "application/json" }, cache: "no-store" });
      if (!response.ok) throw new Error("Radio directory returned an error.");
      return await response.json() as T;
    } catch (error) { lastError = error; }
  }
  throw lastError instanceof Error ? lastError : new Error("Radio directory is temporarily unavailable.");
}

export default function RadioPanel({ active, onSwitchYouTube }: { active: boolean; onSwitchYouTube: () => void }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [stations, setStations] = useState<Station[]>([]);
  const [mode, setMode] = useState<RadioMode>("popular");
  const [search, setSearch] = useState("");
  const [favorites, setFavorites] = useState<Station[]>(readFavorites);
  const [current, setCurrent] = useState<Station | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [playError, setPlayError] = useState("");
  const [volume, setVolume] = useState(0.85);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);

  const loadStations = useCallback(async (nextMode: RadioMode, term = "") => {
    if (!navigator.onLine) { setStations([]); setLoading(false); setError("Connect to the internet to load radio stations."); return; }
    if (nextMode === "favorites") { setMode("favorites"); return; }
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ hidebroken: "true", order: nextMode === "world" ? "random" : "clickcount", reverse: "true", limit: "60" });
      if (nextMode === "ghana") params.set("countrycode", "GH");
      if (term.trim()) params.set("name", term.trim());
      const endpoint = nextMode === "popular" && !term.trim() ? "/json/stations/topclick/60?hidebroken=true" : "/json/stations/search?" + params.toString();
      const result = await radioRequest<Station[]>(endpoint);
      const unique = new Map<string, Station>();
      result.forEach(station => { if (station.stationuuid && (station.url_resolved || station.url)) unique.set(station.stationuuid, station); });
      const nextStations = Array.from(unique.values());
      setStations(nextStations);
      if (!unique.size) setError("No stations matched that search. Try another station name.");
    } catch {
      setStations([]);
      setError("Connect to the internet to load radio stations.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    const offline = () => { setIsOnline(false); setStations([]); setLoading(false); setPlaying(false); setPlayError("Connect to the internet to play live radio."); audioRef.current?.pause(); };
    const online = () => { setIsOnline(true); setError(""); if (active && mode !== "favorites") void loadStations(mode, search); };
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    if (active && navigator.onLine && mode !== "favorites" && !stations.length && !loading) void loadStations(mode, search);
    return () => { window.removeEventListener("offline", offline); window.removeEventListener("online", online); };
  }, [active, stations.length, loading, mode, search, loadStations]);
  useEffect(() => { localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites)); }, [favorites]);
  useEffect(() => { if (audioRef.current) audioRef.current.volume = volume; }, [volume]);

  useEffect(() => {
    if (!("mediaSession" in navigator) || !current) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: current.name, artist: current.country || "Live radio", album: "Lumen Play Radio", artwork: current.favicon ? [{ src: current.favicon, sizes: "512x512", type: "image/png" }] : [] });
    navigator.mediaSession.setActionHandler("play", () => { void audioRef.current?.play(); });
    navigator.mediaSession.setActionHandler("pause", () => audioRef.current?.pause());
    return () => { navigator.mediaSession.setActionHandler("play", null); navigator.mediaSession.setActionHandler("pause", null); };
  }, [current]);

  async function playStation(station: Station) {
    const audio = audioRef.current;
    if (!audio) return;
    setPlayError("");
    if (!navigator.onLine) { setPlayError("Connect to the internet to play live radio."); return; }
    if (current?.stationuuid === station.stationuuid && playing) { audio.pause(); return; }
    setCurrent(station);
    audio.src = station.url_resolved || station.url;
    audio.load();
    try {
      await audio.play();
      void radioRequest<unknown>("/json/url/" + encodeURIComponent(station.stationuuid)).catch(() => undefined);
    } catch { setPlaying(false); setPlayError("This station could not start. Try another stream."); }
  }

  function toggleFavorite(station: Station) {
    setFavorites(value => value.some(item => item.stationuuid === station.stationuuid) ? value.filter(item => item.stationuuid !== station.stationuuid) : [...value, station]);
  }

  const visibleStations = mode === "favorites" ? favorites : stations;

  return (
    <section className="radio-page">
      <audio ref={audioRef} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onError={() => { if (current) setPlayError("The station stream is unavailable right now. Try another station."); setPlaying(false); }} />
      <div className="radio-hero">
        <div className="radio-hero-copy"><div className="radio-eyebrow"><span /> LIVE AUDIO · WORLDWIDE</div><h1>Radio, <span>without borders.</span></h1><p>Explore stations from Ghana and around the world, all in one listening space.</p></div><button type="button" className="radio-back-youtube" onClick={onSwitchYouTube}><Youtube size={16} /> Back to YouTube</button>
        <div className="radio-hero-mark"><Radio size={43} strokeWidth={1.35} /><span>LIVE</span></div>
      </div>
      {!isOnline ? <OfflineNotice detail="Radio stations and live audio are not loaded or stored while offline." /> : <>
      <div className="radio-toolbar">
        <form className="radio-search" onSubmit={event => { event.preventDefault(); void loadStations(mode, search); }}><Search size={18} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search radio stations..." /><button type="submit" aria-label="Search stations"><Search size={17} /></button></form>
        <button className="radio-refresh" onClick={() => void loadStations(mode, search)} disabled={loading} aria-label="Refresh stations"><RefreshCw size={17} /></button>
      </div>
      <div className="radio-mode-tabs">
        <button className={mode === "popular" ? "active" : ""} onClick={() => { setMode("popular"); void loadStations("popular", search); }}><Signal size={15} /> Popular</button>
        <button className={mode === "ghana" ? "active" : ""} onClick={() => { setMode("ghana"); void loadStations("ghana", search); }}>🇬🇭 Ghana</button>
        <button className={mode === "world" ? "active" : ""} onClick={() => { setMode("world"); void loadStations("world", search); }}><Globe2 size={15} /> Worldwide</button>
        <button className={mode === "favorites" ? "active" : ""} onClick={() => setMode("favorites")}><Heart size={15} /> Favorites</button>
      </div>
      {current && <div className="radio-now-playing"><div className="radio-now-art">{current.favicon ? <img src={current.favicon} alt="" onError={event => { event.currentTarget.style.display = "none"; }} /> : <Radio size={25} />}</div><div className="radio-now-copy"><span>NOW {playing ? "PLAYING" : "SELECTED"}</span><strong>{current.name}</strong><small>{current.country || "Internet radio"}{current.codec ? " · " + current.codec : ""}{current.bitrate ? " · " + current.bitrate + " kbps" : ""}</small></div><button className="radio-main-play" onClick={() => void playStation(current)} aria-label={playing ? "Pause radio" : "Play radio"}>{playing ? <Pause size={21} fill="currentColor" /> : <Play size={21} fill="currentColor" />}</button><label className="radio-volume"><Volume2 size={16} /><input type="range" min="0" max="1" step="0.01" value={volume} onChange={event => setVolume(Number(event.target.value))} aria-label="Volume" /></label></div>}
      {playError && <div className="radio-error"><AlertCircle size={16} />{playError}</div>}
      <div className="radio-list-heading"><div><span>THE DIRECTORY</span><h2>{mode === "ghana" ? "Stations from Ghana" : mode === "favorites" ? "Your favorites" : mode === "world" ? "Worldwide stations" : "Popular stations"}</h2></div><small>{visibleStations.length} stations loaded</small></div>
      {loading ? <div className="radio-empty"><span className="radio-loader" /><p>Finding stations...</p></div> : error && mode !== "favorites" ? <div className="radio-empty radio-empty-error"><AlertCircle size={22} /><p>{error}</p><button onClick={() => void loadStations(mode, search)}>Try again</button></div> : visibleStations.length ? <div className="radio-station-grid">{visibleStations.map(station => <article className={"radio-station-card " + (current?.stationuuid === station.stationuuid ? "is-current" : "")} key={station.stationuuid}><div className="radio-station-art">{station.favicon ? <img src={station.favicon} alt="" loading="lazy" onError={event => { event.currentTarget.style.display = "none"; }} /> : <Radio size={25} />}</div><div className="radio-station-info"><strong title={station.name}>{station.name}</strong><span>{station.country || "Worldwide"}{station.language ? " · " + station.language.split(",")[0] : ""}</span><small>{station.tags?.split(",").slice(0, 2).join(" · ") || station.codec || "Live station"}</small></div><button className="radio-favorite" onClick={() => toggleFavorite(station)} aria-label={favorites.some(item => item.stationuuid === station.stationuuid) ? "Remove favorite" : "Add favorite"}><Heart size={17} fill={favorites.includes(station.stationuuid) ? "currentColor" : "none"} /></button><button className="radio-station-play" onClick={() => void playStation(station)} aria-label={(current?.stationuuid === station.stationuuid && playing ? "Pause " : "Play ") + station.name}>{current?.stationuuid === station.stationuuid && playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}</button></article>)}</div> : <div className="radio-empty"><Headphones size={25} /><p>{mode === "favorites" ? "Your favorite stations will appear here." : "No stations to display."}</p></div>}
      <div className="radio-footnote">Station listings are provided by the Radio Browser community directory.</div>
      </>}
    </section>
  );
}
