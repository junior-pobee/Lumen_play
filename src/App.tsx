import { useEffect, useMemo, useState } from "react";
import CreatorPlatform from "./CreatorPlatform";
import ChatPlatform from "./ChatPlatform";
import CreatorNotificationCenter from "./CreatorNotificationCenter";
import { supabase } from "./supabaseClient";
import {
  ArrowDownToLine, ArrowLeft, ArrowRight, Bookmark, Check, Compass, Film, Flame,
  History, Home, Library, Menu, Play, Search, ShieldCheck, Sparkles, Users, MessageCircle,
  TrendingUp, Youtube, Globe, Instagram, Linkedin, UserPlus, X
} from "lucide-react";

type Video = {
  id: string;
  title: string;
  channel: string;
  thumbnail: string;
  views?: string;
  published?: string;
  duration?: string;
  description?: string;
  source?: string;
};

type Section = "Home" | "Discover" | "Trending" | "Library" | "History" | "Downloads" | "Creators" | "Chat";

const API_KEY = import.meta.env.VITE_YOUTUBE_API_KEY || "";
const STORAGE_KEYS = {
  saved: "lumen-play-saved-v1",
  history: "lumen-play-history-v1",
};

const categories = ["All", "Technology", "Education", "Music", "Gaming", "Science", "Travel", "Documentary"];

function readStored<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) as T : fallback;
  } catch {
    return fallback;
  }
}

function getProfileSocialUrl(value: string, platform: "website" | "instagram" | "tiktok" | "youtube" | "linkedin") {
  const clean = value.trim().replace(/^@(?=https?:)/i, "");
  if (!clean) return "";
  const hosts: Record<string, string> = {
    instagram: "www.instagram.com",
    tiktok: "www.tiktok.com",
    youtube: "www.youtube.com",
    linkedin: "www.linkedin.com"
  };
  const bases: Record<string, string> = {
    instagram: "https://www.instagram.com/",
    tiktok: "https://www.tiktok.com/@",
    youtube: "https://www.youtube.com/@",
    linkedin: "https://www.linkedin.com/in/"
  };
  if (platform === "website") {
    try {
      const url = new URL(/^https?:\/\//i.test(clean) ? clean : "https://" + clean);
      return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
    } catch { return ""; }
  }
  const escaped = platform === "youtube" ? "youtube\\.com" : platform === "instagram" ? "instagram\\.com" : platform === "tiktok" ? "tiktok\\.com" : "linkedin\\.com";
  const matches = [...clean.matchAll(new RegExp("https?:/{1,2}(?:www\\.|m\\.)?" + escaped + "/[^\\s]*", "ig"))];
  let candidate = matches.length ? matches[matches.length - 1][0] : clean;
  candidate = candidate.replace(/^@(?=https?:)/i, "").replace(/^https?:\/(?!\/)/i, match => match + "/");
  try {
    const url = new URL(/^https?:\/\//i.test(candidate) ? candidate : bases[platform] + candidate.replace(/^@/, "").replace(/^\/+|\/+$/g, ""));
    const allowed = platform === "instagram" ? ["instagram.com", "www.instagram.com"] : platform === "tiktok" ? ["tiktok.com", "www.tiktok.com", "m.tiktok.com"] : platform === "youtube" ? ["youtube.com", "www.youtube.com", "m.youtube.com"] : ["linkedin.com", "www.linkedin.com"];
    if (!allowed.includes(url.hostname.toLowerCase())) return bases[platform] + candidate.replace(/^@/, "");
    const path = url.pathname.split("/").filter(Boolean);
    if (!path.length) return bases[platform] + candidate.replace(/^@/, "");
    return "https://" + hosts[platform] + "/" + path.join("/") + (platform === "tiktok" ? "" : "/");
  } catch {
    return bases[platform] + candidate.replace(/^@/, "").replace(/^\/+|\/+$/g, "");
  }
}

function formatViews(value?: string) {
  if (!value) return "YouTube";
  const count = Number(value);
  if (!Number.isFinite(count)) return value;
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(count) + " views";
}

function App() {
  const [section, setSection] = useState<Section>(() => new URLSearchParams(window.location.search).has("post") || new URLSearchParams(window.location.search).has("creator") ? "Creators" : "Home");
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [videos, setVideos] = useState<Video[]>([]);
  const [trending, setTrending] = useState<Video[]>([]);
  const [saved, setSaved] = useState<Video[]>(() => readStored(STORAGE_KEYS.saved, []));
  const [history, setHistory] = useState<Video[]>(() => readStored(STORAGE_KEYS.history, []));
  const [selected, setSelected] = useState<Video | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [startupVisible, setStartupVisible] = useState(true);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [chatTarget, setChatTarget] = useState<{ id: string; username: string; display_name: string; avatar_path?: string | null } | null>(null);
  const [chatRequestId, setChatRequestId] = useState(0);
  const [profilePopup, setProfilePopup] = useState<any>(null);
  const [profileFollowing, setProfileFollowing] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.saved, JSON.stringify(saved));
  }, [saved]);

  useEffect(() => {
    if (!profilePopup?.id) {
      setProfileFollowing(false);
      return;
    }
    let cancelled = false;
    async function loadProfileFollowState() {
      setProfileFollowing(false);
      const [{ data: auth }, { data: fullProfile }] = await Promise.all([
        supabase.auth.getUser(),
        supabase.from("profiles").select("id,username,display_name,bio,avatar_path,website,social_links").eq("id", profilePopup.id).maybeSingle()
      ]);
      if (cancelled) return;
      if (fullProfile) setProfilePopup((current: any) => current?.id === profilePopup.id ? { ...current, ...fullProfile } : current);
      if (!auth.user || auth.user.id === profilePopup.id) return;
      const { data } = await supabase.from("creator_follows").select("follower_id").eq("follower_id", auth.user.id).eq("creator_id", profilePopup.id).maybeSingle();
      if (!cancelled) setProfileFollowing(!!data);
    }
    void loadProfileFollowState();
    return () => { cancelled = true; };
  }, [profilePopup?.id]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history.slice(0, 60)));
  }, [history]);

  useEffect(() => {
    let startY = 0;
    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 1) startY = event.touches[0].clientY;
    };
    const handleTouchMove = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      const currentY = event.touches[0].clientY;
      if (currentY <= startY || window.scrollY > 0) {
        startY = currentY;
        return;
      }
      let element = event.target instanceof Element ? event.target : null;
      while (element && element !== document.documentElement) {
        const style = window.getComputedStyle(element);
        const canScrollVertically = /(auto|scroll|overlay)/.test(style.overflowY) && element.scrollHeight > element.clientHeight;
        if (canScrollVertically && element.scrollTop > 0) return;
        element = element.parentElement;
      }
      event.preventDefault();
    };
    document.addEventListener("touchstart", handleTouchStart, { passive: true, capture: true });
    document.addEventListener("touchmove", handleTouchMove, { passive: false, capture: true });
    return () => {
      document.removeEventListener("touchstart", handleTouchStart, true);
      document.removeEventListener("touchmove", handleTouchMove, true);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = "light";
    const startupTimer = window.setTimeout(() => setStartupVisible(false), 1200);
    return () => window.clearTimeout(startupTimer);
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let registration: ServiceWorkerRegistration | null = null;
    let applyingUpdate = false;
    let intervalId = 0;
    const handleControllerChange = () => {
      if (applyingUpdate) window.location.reload();
    };
    const checkForUpdate = () => {
      if (document.visibilityState === "visible") void registration?.update().catch(() => {});
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") checkForUpdate();
    };
    navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange);
    navigator.serviceWorker.register(import.meta.env.BASE_URL + "sw.js", {
      scope: import.meta.env.BASE_URL,
      updateViaCache: "none"
    }).then(nextRegistration => {
      registration = nextRegistration;
      if (nextRegistration.waiting && navigator.serviceWorker.controller) setWaitingWorker(nextRegistration.waiting);
      nextRegistration.addEventListener("updatefound", () => {
        const installingWorker = nextRegistration.installing;
        if (!installingWorker) return;
        installingWorker.addEventListener("statechange", () => {
          if (installingWorker.state === "installed" && navigator.serviceWorker.controller) {
            setWaitingWorker(nextRegistration.waiting || installingWorker);
            setUpdateDismissed(false);
          }
        });
      });
      checkForUpdate();
      document.addEventListener("visibilitychange", handleVisibilityChange);
      intervalId = window.setInterval(checkForUpdate, 30 * 60 * 1000);
    }).catch(() => {});
    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (intervalId) window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    if (API_KEY) {
      loadTrending();
    }
  }, []);

  const isSaved = (video: Video) => saved.some(item => item.id === video.id);

  async function requestYouTube(url: string) {
    const response = await fetch(url);
    const data = await response.json();
    if (!response.ok || data.error) {
      throw new Error(data.error?.message || "YouTube could not complete this request.");
    }
    return data;
  }

  async function loadTrending() {
    if (!API_KEY) return;
    setLoading(true);
    setError("");
    try {
      const data = await requestYouTube("https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&chart=mostPopular&regionCode=GH&maxResults=18&key=" + encodeURIComponent(API_KEY));
      setTrending((data.items || []).map((item: any) => ({
        id: item.id,
        title: item.snippet.title,
        channel: item.snippet.channelTitle,
        thumbnail: item.snippet.thumbnails?.high?.url || item.snippet.thumbnails?.medium?.url || "",
        views: item.statistics?.viewCount,
        published: item.snippet.publishedAt,
        description: item.snippet.description,
        duration: item.contentDetails?.duration
      })));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load trending videos.");
    } finally {
      setLoading(false);
    }
  }

  async function searchVideos(term = query) {
    const clean = term.trim();
    if (!clean) return;
    setSection("Discover");
    setMobileMenu(false);
    setLoading(true);
    setError("");
    setSelected(null);
    if (!API_KEY) {
      setVideos([]);
      setError("YouTube search is ready to connect. Add a restricted YouTube Data API key as VITE_YOUTUBE_API_KEY in the deployment settings to load live results.");
      setLoading(false);
      return;
    }
    try {
      const data = await requestYouTube("https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=24&q=" + encodeURIComponent(clean) + "&key=" + encodeURIComponent(API_KEY));
      setVideos((data.items || []).map((item: any) => ({
        id: item.id.videoId,
        title: item.snippet.title,
        channel: item.snippet.channelTitle,
        thumbnail: item.snippet.thumbnails?.high?.url || item.snippet.thumbnails?.medium?.url || "",
        published: item.snippet.publishedAt,
        description: item.snippet.description
      })));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Search could not be completed.");
    } finally {
      setLoading(false);
    }
  }

  function playVideo(video: Video) {
    setSelected(video);
    setHistory(current => [video, ...current.filter(item => item.id !== video.id)].slice(0, 60));
  }

  function toggleSaved(video: Video) {
    setSaved(current => current.some(item => item.id === video.id)
      ? current.filter(item => item.id !== video.id)
      : [video, ...current]);
  }

  const visibleVideos = useMemo(() => {
    if (section === "Library") return saved;
    if (section === "History") return history;
    if (section === "Trending") return trending;
    if (section === "Discover") return videos;
    return trending;
  }, [section, saved, history, trending, videos]);

  const navItems: { label: Section; icon: typeof Home; note?: string }[] = [
    { label: "Home", icon: Home },
    { label: "Discover", icon: Compass },
    { label: "Trending", icon: Flame },
    { label: "Library", icon: Library },
    { label: "History", icon: History },
    { label: "Downloads", icon: ArrowDownToLine },
    { label: "Creators", icon: Users },
    { label: "Chat", icon: MessageCircle }
  ];

  function selectSection(next: Section) {
    setSection(next);
    setSelected(null);
    setMobileMenu(false);
    if (next === "Trending" && !trending.length) loadTrending();
  }

  function VideoCard({ video }: { video: Video }) {
    return (
      <article className="video-card">
        <button className="thumbnail-button" onClick={() => playVideo(video)} aria-label={"Play " + video.title}>
          <img src={video.thumbnail} alt="" loading="lazy" />
          <span className="play-overlay"><Play size={21} fill="currentColor" /></span>
          <span className="source-pill"><Youtube size={12} /> YouTube</span>
        </button>
        <div className="video-info">
          <div className="video-copy">
            <button className="video-title" onClick={() => playVideo(video)}>{video.title}</button>
            <span className="video-channel">{video.channel}</span>
            <span className="video-meta">{formatViews(video.views)}</span>
          </div>
          <button className={"save-button " + (isSaved(video) ? "saved" : "")} onClick={() => toggleSaved(video)} aria-label={isSaved(video) ? "Remove from library" : "Save to library"}>
            {isSaved(video) ? <Check size={17} /> : <Bookmark size={17} />}
          </button>
        </div>
      </article>
    );
  }

  function VideoGrid({ items }: { items: Video[] }) {
    if (loading && !items.length) {
      return <div className="empty-state"><span className="loader-ring" /><p>Finding videos for you...</p></div>;
    }
    if (!items.length) {
      return <div className="empty-state">
        <div className="empty-icon"><Film size={25} /></div>
        <h3>{section === "Library" ? "Your library starts here" : section === "History" ? "Nothing watched yet" : section === "Downloads" ? "Offline downloads" : "No videos to show yet"}</h3>
        <p>{section === "Downloads" ? "Videos can be downloaded here when their source explicitly permits offline copies. YouTube videos remain in the embedded player." : "Connect the YouTube Data API to bring live search results and trending videos into Lumen Play."}</p>
        {section !== "Downloads" && <button className="secondary-button" onClick={() => setSection("Discover")}><Search size={15} /> Explore videos</button>}
      </div>;
    }
    return <div className="video-grid">{items.map(video => <VideoCard key={video.id} video={video} />)}</div>;
  }

  return (
    <div className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <div className="ambient ambient-three" />
      <aside className={"sidebar " + (mobileMenu ? "sidebar-open" : "")}>
        <button className="brand-lockup" onClick={() => selectSection("Home")}>
          <span className="brand-symbol"><img className="lumen-brand-logo" src={import.meta.env.BASE_URL + "icons/grand-lumen-icon.svg"} alt="Lumen Play" /></span>
          <span><strong>LUMEN PLAY</strong><small>WATCH BEYOND</small></span>
        </button>
        <div className="nav-caption">YOUR SPACE</div>
        <nav className="side-nav">
          {navItems.map(item => {
            const Icon = item.icon;
            return <button key={item.label} className={"nav-item " + (section === item.label ? "active" : "")} onClick={() => selectSection(item.label)}>
              <span className="nav-icon-wrap" aria-hidden="true"><Icon className="nav-icon-base" size={19} strokeWidth={2.8} /><Icon className="nav-icon-edge" size={19} strokeWidth={2.8} /></span><span>{item.label}</span>
              {item.label === "Library" && saved.length > 0 && <small>{saved.length}</small>}
              {item.label === "Chat" && unreadChatCount > 0 && <small className="nav-unread-badge">{unreadChatCount > 99 ? "99+" : unreadChatCount}</small>}
            </button>;
          })}
        </nav>
        <div className="sidebar-footer">
          <div className="source-status"><span className={API_KEY ? "status-dot" : "status-dot status-wait"} />{API_KEY ? "VIDEO SOURCE CONNECTED" : "SOURCE SETUP REQUIRED"}</div>
          <div className="creator-mark"><span className="creator-avatar">LP</span><span><b>Lumen Play</b><small>Personal video space</small></span></div>
          <span className="build-label">LUMEN PLAY · 0.1.0</span>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-button mobile-menu-button" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Open navigation"><Menu size={19} /></button>
            <div className="breadcrumb">LUMEN <span>/</span> <b>{section.toUpperCase()}</b></div>
          </div>
          <div className="topbar-actions">
            <CreatorNotificationCenter onOpenCreators={() => selectSection("Creators")} />
            <div className="connection-state"><span className={API_KEY ? "status-dot" : "status-dot status-wait"} />{API_KEY ? "CONNECTED" : "PREVIEW MODE"}</div>
            <button className="profile-button" aria-label="Profile settings"><span>LP</span></button>
          </div>
        </header>

        <div className={"content-wrap " + (section === "Chat" ? "chat-content-wrap" : "")}>
          {selected ? (
            <section className="watch-view">
              <button className="back-link" onClick={() => setSelected(null)}><ArrowLeft size={16} /> Back to {section.toLowerCase()}</button>
              <div className="player-frame">
                <iframe
                  src={"https://www.youtube-nocookie.com/embed/" + encodeURIComponent(selected.id) + "?autoplay=1&rel=0"}
                  title={selected.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              </div>
              <div className="watch-details">
                <div><div className="eyebrow"><span className="eyebrow-mark" /> NOW PLAYING · YOUTUBE</div><h1>{selected.title}</h1><p>{selected.channel}</p></div>
                <button className={"outline-action " + (isSaved(selected) ? "saved" : "")} onClick={() => toggleSaved(selected)}>{isSaved(selected) ? <Check size={16} /> : <Bookmark size={16} />}{isSaved(selected) ? "Saved" : "Save to library"}</button>
              </div>
              <div className="watch-note"><ShieldCheck size={16} /><span>Video playback is provided by YouTube's official embedded player. Creator and platform controls remain available in the player.</span></div>
              {selected.description && <div className="description-panel"><h3>About this video</h3><p>{selected.description}</p></div>}
            </section>
          ) : section === "Downloads" ? (
            <CreatorPlatform initialMode="downloads" />
          ) : section === "Creators" ? (
            <CreatorPlatform onOpenChat={creator => { setChatTarget({ id: creator.id, username: creator.username, display_name: creator.display_name, avatar_path: creator.avatar_path }); setChatRequestId(current => current + 1); selectSection("Chat"); }} onOpenProfile={person => setProfilePopup(person)} />
          ) : section === "Chat" ? null : section === "Home" ? (
            <>
              <section className="hero-block">
                <div className="eyebrow"><span className="eyebrow-mark" /> YOUR VIDEO UNIVERSE</div>
                <h1>Find your next<br /><span>great watch.</span></h1>
                <p>Discover ideas, stories and creators from across the video world. One calm place to search, explore and watch.</p>
                <form className="hero-search" onSubmit={event => { event.preventDefault(); searchVideos(); }}>
                  <Search size={19} />
                  <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search videos, creators and topics..." />
                  <button type="submit">Search <ArrowRight size={15} /></button>
                </form>
                <div className="quick-tags">{["Technology", "Learning", "Science", "Documentaries"].map(tag => <button key={tag} onClick={() => { setQuery(tag); searchVideos(tag); }}>{tag}</button>)}</div>
              </section>
              <div className="section-heading">
                <div><div className="eyebrow"><Flame size={13} /> POPULAR RIGHT NOW</div><h2>Trending videos</h2></div>
                <button className="text-action" onClick={() => selectSection("Trending")}>Explore trending <ArrowRight size={15} /></button>
              </div>
              {error && <div className="notice"><ShieldCheck size={16} /><span>{error}</span></div>}
              <VideoGrid items={trending.slice(0, 6)} />
              <div className="feature-strip">
                <div className="feature-symbol"><Sparkles size={20} /></div>
                <div><b>A more focused way to watch.</b><p>Build your own library, revisit what matters and discover something new every day.</p></div>
                <button onClick={() => selectSection("Library")}>Open library <ArrowRight size={15} /></button>
              </div>
            </>
          ) : (
            <>
              <section className="page-heading">
                <div className="eyebrow"><span className="eyebrow-mark" /> LUMEN PLAY / {section.toUpperCase()}</div>
                <div className="page-heading-row"><div><h1>{section === "Discover" ? "Discover videos" : section === "Trending" ? "Trending now" : section === "Library" ? "Your library" : section === "History" ? "Watch history" : "Offline downloads"}</h1><p>{section === "Discover" ? "Search the video world and follow your curiosity." : section === "Trending" ? "Popular videos available in your selected region." : section === "Library" ? "Your saved videos, ready whenever you are." : section === "History" ? "Pick up where you left off." : "Your permitted offline video collection."}</p></div>
                  {section === "Trending" && <button className="outline-action" onClick={loadTrending}><TrendingUp size={16} /> Refresh</button>}
                </div>
                {section === "Discover" && <form className="search-panel" onSubmit={event => { event.preventDefault(); searchVideos(); }}><Search size={18} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search videos, channels or topics..." /><button type="submit">Search <ArrowRight size={15} /></button></form>}
                {section === "Discover" && <div className="category-row">{categories.map(category => <button className={activeCategory === category ? "selected" : ""} key={category} onClick={() => { setActiveCategory(category); if (category !== "All") { setQuery(category); searchVideos(category); } }}>{category}</button>)}</div>}
              </section>
              {error && <div className="notice"><ShieldCheck size={16} /><span>{error}</span></div>}
              <VideoGrid items={visibleVideos} />
            </>
          )}
          <ChatPlatform onOpenProfile={person => setProfilePopup(person)} active={section === "Chat"} initialRecipient={chatTarget} initialRecipientRequest={chatRequestId} onOpenCreators={() => selectSection("Creators")} onUnreadCount={setUnreadChatCount} onNavigateChat={() => selectSection("Chat")} />
          {section !== "Chat" && <footer className="app-footer"><span>© {new Date().getFullYear()} LUMEN PLAY</span><span>DISCOVER · WATCH · REPEAT</span></footer>}
        </div>
      </main>
      {profilePopup && (
        <div className="creator-profile-preview" role="dialog" aria-modal="true" aria-label="Creator profile" onClick={() => setProfilePopup(null)}>
          <section className="creator-profile-preview-card lumen-global-profile" onClick={event => event.stopPropagation()}>
            <button type="button" className="creator-profile-preview-close" onClick={() => setProfilePopup(null)} aria-label="Close profile"><X size={19} /></button>
            <div className="creator-profile-preview-avatar">
              {profilePopup.avatar_path ? <img src={supabase.storage.from("creator-avatars").getPublicUrl(profilePopup.avatar_path).data.publicUrl} alt={profilePopup.display_name || profilePopup.username || "Creator"} /> : (profilePopup.display_name || profilePopup.username || "L").slice(0, 1).toUpperCase()}
            </div>
            <h2>{profilePopup.display_name || profilePopup.username || "Lumen Play creator"}</h2>
            <p>@{profilePopup.username || "creator"}</p>
            <p>{profilePopup.bio || "Lumen Play creator"}</p>
            <div className="lumen-profile-socials">
              {profilePopup.website && <a href={getProfileSocialUrl(profilePopup.website, "website")} target="_blank" rel="noopener noreferrer"><Globe size={16} /> Website</a>}
              {profilePopup.social_links?.instagram && <a href={getProfileSocialUrl(profilePopup.social_links.instagram, "instagram")} target="_blank" rel="noopener noreferrer"><Instagram size={16} /> Instagram</a>}
              {profilePopup.social_links?.tiktok && <a href={getProfileSocialUrl(profilePopup.social_links.tiktok, "tiktok")} target="_blank" rel="noopener noreferrer">TikTok</a>}
              {profilePopup.social_links?.youtube && <a href={getProfileSocialUrl(profilePopup.social_links.youtube, "youtube")} target="_blank" rel="noopener noreferrer"><Youtube size={16} /> YouTube</a>}
              {profilePopup.social_links?.linkedin && <a href={getProfileSocialUrl(profilePopup.social_links.linkedin, "linkedin")} target="_blank" rel="noopener noreferrer"><Linkedin size={16} /> LinkedIn</a>}
            </div>
            <div className="lumen-profile-actions">
              <button type="button" className="lumen-follow-action" disabled={profileBusy} onClick={async () => {
                const { data: auth } = await supabase.auth.getUser();
                if (!auth.user) { setError("Sign in to follow creators."); return; }
                if (auth.user.id === profilePopup.id) return;
                setProfileBusy(true);
                try {
                  if (profileFollowing) {
                    const result = await supabase.from("creator_follows").delete().eq("follower_id", auth.user.id).eq("creator_id", profilePopup.id);
                    if (result.error) throw result.error;
                    setProfileFollowing(false);
                  } else {
                    const result = await supabase.from("creator_follows").upsert({ follower_id: auth.user.id, creator_id: profilePopup.id }, { onConflict: "follower_id,creator_id", ignoreDuplicates: true });
                    if (result.error) throw result.error;
                    setProfileFollowing(true);
                    await supabase.from("creator_notifications").insert({ recipient_id: profilePopup.id, actor_id: auth.user.id, notification_type: "follow" });
                  }
                } catch (followError) {
                  setError(followError instanceof Error ? followError.message : "Unable to update this follow.");
                } finally { setProfileBusy(false); }
              }}><UserPlus size={16} />{profileFollowing ? "Following" : "Follow"}</button>
              <button type="button" className="primary-action lumen-message-action" onClick={() => {
                setChatTarget({ id: profilePopup.id, username: profilePopup.username || "creator", display_name: profilePopup.display_name || profilePopup.username || "Creator", avatar_path: profilePopup.avatar_path });
                setChatRequestId(value => value + 1);
                setProfilePopup(null);
                selectSection("Chat");
              }}><MessageCircle size={16} /> Message</button>
            </div>
          </section>
        </div>
      )}
      {waitingWorker && !updateDismissed && (
        <div className="lumen-update-banner" role="status" aria-live="polite">
          <div className="lumen-update-copy">
            <span className="lumen-update-icon"><Sparkles size={17} /></span>
            <span><strong>Update available</strong><small>A newer version of Lumen Play is ready.</small></span>
          </div>
          <div className="lumen-update-actions">
            <button type="button" className="lumen-update-later" onClick={() => setUpdateDismissed(true)}>Later</button>
            <button type="button" className="lumen-update-now" onClick={() => {
              setUpdateDismissed(true);
              waitingWorker.postMessage({ type: "SKIP_WAITING" });
              window.setTimeout(() => window.location.reload(), 8000);
            }}>Update now</button>
          </div>
        </div>
      )}
      {mobileMenu && <button className="mobile-scrim" onClick={() => setMobileMenu(false)} aria-label="Close navigation" />}
      {startupVisible && <div className="lumen-startup-screen" role="status" aria-live="polite"><img src={import.meta.env.BASE_URL + "icons/grand-lumen-icon.svg"} alt="Lumen Play" /></div>}
    </div>
  );
}

export default App;
