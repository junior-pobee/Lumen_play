import { Component, useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { createPortal } from "react-dom";
import CreatorPlatform from "./CreatorPlatform";
import ChatPlatform from "./ChatPlatform";
import CreatorNotificationCenter from "./CreatorNotificationCenter";
import { supabase } from "./supabaseClient";
import {
  ArrowDownToLine, ArrowLeft, ArrowRight, Bookmark, Check, Compass, Film, Flame,
  History, Home, Library, Menu, Play, Search, ShieldCheck, Sparkles, Users, MessageCircle,
  TrendingUp, Youtube, X, Globe, Instagram, Linkedin, UserPlus, UserCheck, Settings, LockKeyhole, LogOut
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
type PublicProfile = { id: string; username: string; display_name: string; bio: string; avatar_path?: string | null; website?: string | null; social_links?: Record<string, string> | null; is_online?: boolean };

const API_KEY = import.meta.env.VITE_YOUTUBE_API_KEY || "";
const STORAGE_KEYS = {
  saved: "lumen-play-saved-v1",
  history: "lumen-play-history-v1",
};

const categories = ["All", "Technology", "Education", "Music", "Gaming", "Science", "Travel", "Documentary"];

function getProfileSocialUrl(value: string, platform: "website" | "instagram" | "tiktok" | "youtube" | "linkedin") {
  const clean = value.trim().replace(/^@(?=https?:)/i, "");
  if (!clean) return "";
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
  const domain = platform + ".com/";
  const lastDomainIndex = clean.toLowerCase().lastIndexOf(domain);
  let candidate = lastDomainIndex >= 0 ? "https://www." + platform + ".com/" + clean.slice(lastDomainIndex + domain.length) : clean;
  candidate = candidate.replace(/^https?:\/(?!\/)/i, "https://");
  if (!/^https?:\/\//i.test(candidate)) candidate = bases[platform] + candidate.replace(/^@/, "").replace(/^\/+|\/+$/g, "");
  try {
    const url = new URL(candidate);
    const allowed = platform === "instagram" ? ["instagram.com", "www.instagram.com", "m.instagram.com"] : platform === "tiktok" ? ["tiktok.com", "www.tiktok.com", "m.tiktok.com"] : platform === "youtube" ? ["youtube.com", "www.youtube.com", "m.youtube.com"] : ["linkedin.com", "www.linkedin.com"];
    if (!allowed.includes(url.hostname.toLowerCase())) return "";
    const path = url.pathname.split("/").filter(Boolean);
    if (!path.length) return "";
    const handle = path.join("/");
    const host = platform === "instagram" ? "www.instagram.com" : platform === "tiktok" ? "www.tiktok.com" : platform === "youtube" ? "www.youtube.com" : "www.linkedin.com";
    return "https://" + host + "/" + handle + (platform === "tiktok" ? "" : "/");
  } catch {
    return "";
  }
}

function readStored<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) as T : fallback;
  } catch {
    return fallback;
  }
}

function formatViews(value?: string) {
  if (!value) return "YouTube";
  const count = Number(value);
  if (!Number.isFinite(count)) return value;
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(count) + " views";
}


class CreatorPageBoundary extends Component<{ children: ReactNode }, { error: string }> {
  state = { error: "" };

  static getDerivedStateFromError(error: Error) {
    return { error: error?.message || "The creator area encountered an unexpected error." };
  }

  render() {
    if (this.state.error) {
      return (
        <section className="creator-platform">
          <div className="empty-state">
            <div className="empty-icon"><ShieldCheck size={25} /></div>
            <h2>Creator area could not open</h2>
            <p>{this.state.error}</p>
            <button className="secondary-button" onClick={() => window.location.reload()}>Reload Lumen Play</button>
          </div>
        </section>
      );
    }
    return this.props.children;
  }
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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsStage, setSettingsStage] = useState<"loading" | "auth" | "error" | "setup" | "verify" | "panel">("loading");
  const [settingsLifetime, setSettingsLifetime] = useState("");
  const [settingsPassword, setSettingsPassword] = useState("");
  const [settingsConfirm, setSettingsConfirm] = useState("");
  const [settingsError, setSettingsError] = useState("");
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [settingsAccountEmail, setSettingsAccountEmail] = useState("");
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [profilePopup, setProfilePopup] = useState<PublicProfile | null>(null);
  const [profilePopupLoading, setProfilePopupLoading] = useState(false);
  const [profilePopupFollowing, setProfilePopupFollowing] = useState(false);
  const [profilePopupFollowers, setProfilePopupFollowers] = useState(0);
  const [profilePopupFollowingCount, setProfilePopupFollowingCount] = useState(0);
  const [profilePopupBusy, setProfilePopupBusy] = useState(false);
  const [profilePopupIsOwn, setProfilePopupIsOwn] = useState(false);
  const [chatTargetProfileId, setChatTargetProfileId] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [appInstalled, setAppInstalled] = useState(false);

  const [presenceUserId, setPresenceUserId] = useState<string | null>(null);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setAppInstalled(standalone);
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    const handleInstalled = () => {
      setInstallPrompt(null);
      setAppInstalled(true);
    };
    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  useEffect(() => {
    let active = true;
    let currentUserId: string | null = null;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      currentUserId = data.session?.user?.id || null;
      setPresenceUserId(currentUserId);
      if (currentUserId) void supabase.from("profiles").update({ is_signed_in: true }).eq("id", currentUserId);
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const nextUserId = session?.user?.id || null;
      if (event === "SIGNED_IN" && nextUserId) {
        currentUserId = nextUserId;
        setPresenceUserId(nextUserId);
        window.setTimeout(() => { void supabase.from("profiles").update({ is_signed_in: true }).eq("id", nextUserId); }, 0);
      }
      if (event === "SIGNED_OUT") {
        const previousUserId = currentUserId;
        currentUserId = null;
        setPresenceUserId(null);
        if (previousUserId) window.setTimeout(() => { void supabase.from("profiles").update({ is_signed_in: false }).eq("id", previousUserId); }, 0);
      }
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!presenceUserId) {
      setOnlineUserIds([]);
      return;
    }
    const channel = supabase.channel("lumen-play-presence-v1");
    const syncOnlineUsers = () => {
      const state = channel.presenceState() as Record<string, Array<{ user_id?: string }>>;
      const ids = new Set<string>();
      Object.values(state).forEach(entries => entries.forEach(entry => {
        if (entry.user_id) ids.add(entry.user_id);
      }));
      setOnlineUserIds(Array.from(ids));
    };
    channel
      .on("presence", { event: "sync" }, syncOnlineUsers)
      .on("presence", { event: "join" }, syncOnlineUsers)
      .on("presence", { event: "leave" }, syncOnlineUsers)
      .subscribe(status => {
        if (status === "SUBSCRIBED" && document.visibilityState === "visible") {
          void channel.track({ user_id: presenceUserId, active: true });
        }
        syncOnlineUsers();
      });
    const updateVisibility = () => {
      if (document.visibilityState === "visible") void channel.track({ user_id: presenceUserId, active: true });
      else void channel.untrack();
      syncOnlineUsers();
    };
    const leavePage = () => { void channel.untrack(); };
    document.addEventListener("visibilitychange", updateVisibility);
    window.addEventListener("pagehide", leavePage);
    return () => {
      document.removeEventListener("visibilitychange", updateVisibility);
      window.removeEventListener("pagehide", leavePage);
      void channel.untrack();
      void supabase.removeChannel(channel);
    };
  }, [presenceUserId]);

  useEffect(() => {
    setProfilePopup(current => current ? { ...current, is_online: onlineUserIds.includes(current.id) } : current);
  }, [onlineUserIds]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.saved, JSON.stringify(saved));
  }, [saved]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history.slice(0, 60)));
  }, [history]);

  useEffect(() => {
    document.documentElement.dataset.theme = "light";
    const startupTimer = window.setTimeout(() => setStartupVisible(false), 1200);
    return () => window.clearTimeout(startupTimer);
  }, []);

  useEffect(() => {
    if (API_KEY) {
      loadTrending();
    }
  }, []);

  async function openProfilePopup(profileId: string) {
    setProfilePopup(null);
    setProfilePopupLoading(true);
    try {
      const { data, error } = await supabase.from("profiles").select("id,username,display_name,bio,avatar_path,website,social_links,is_online").eq("id", profileId).maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("This profile is no longer available.");
      setProfilePopup(data as PublicProfile);
      const { data: auth } = await supabase.auth.getUser();
      const currentUserId = auth.user?.id;
      setProfilePopupIsOwn(currentUserId === profileId);
      const [followers, followingTotal, relation] = await Promise.all([
        supabase.from("creator_follows").select("follower_id", { count: "exact", head: true }).eq("creator_id", profileId),
        supabase.from("creator_follows").select("creator_id", { count: "exact", head: true }).eq("follower_id", profileId),
        currentUserId && currentUserId !== profileId ? supabase.from("creator_follows").select("follower_id").eq("follower_id", currentUserId).eq("creator_id", profileId).maybeSingle() : Promise.resolve({ data: null })
      ]);
      setProfilePopupFollowers(followers.count || 0);
      setProfilePopupFollowingCount(followingTotal.count || 0);
      setProfilePopupFollowing(!!relation.data);
    } catch (error) {
      setProfilePopup(null);
      window.alert(error instanceof Error ? error.message : "This profile could not be opened.");
    } finally {
      setProfilePopupLoading(false);
    }
  }

  async function toggleProfilePopupFollow() {
    if (!profilePopup || profilePopupBusy) return;
    const { data: auth } = await supabase.auth.getUser();
    const currentUserId = auth.user?.id;
    if (!currentUserId) { window.alert("Sign in to follow creators."); return; }
    if (currentUserId === profilePopup.id) return;
    setProfilePopupBusy(true);
    try {
      if (profilePopupFollowing) {
        const { error } = await supabase.from("creator_follows").delete().eq("follower_id", currentUserId).eq("creator_id", profilePopup.id);
        if (error) throw error;
        setProfilePopupFollowing(false);
        setProfilePopupFollowers(value => Math.max(0, value - 1));
      } else {
        const { data, error } = await supabase.from("creator_follows").upsert({ follower_id: currentUserId, creator_id: profilePopup.id }, { onConflict: "follower_id,creator_id", ignoreDuplicates: true }).select("follower_id");
        if (error) throw error;
        if (data?.length) {
          setProfilePopupFollowing(true);
          setProfilePopupFollowers(value => value + 1);
          await supabase.from("creator_notifications").insert({ recipient_id: profilePopup.id, actor_id: currentUserId, notification_type: "follow" });
        }
      }
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Your follow action could not be completed.");
    } finally {
      setProfilePopupBusy(false);
    }
  }

  function messageFromProfilePopup() {
    if (!profilePopup || profilePopupIsOwn) return;
    setChatTargetProfileId(profilePopup.id);
    setProfilePopup(null);
    setSection("Chat");
    setMobileMenu(false);
  }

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

  async function openSettings() {
    setSettingsOpen(true);
    setSettingsStage("loading");
    setSettingsBusy(true);
    setSettingsError("");
    setSettingsPassword("");
    setSettingsConfirm("");
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) {
        setSettingsStage("auth");
        setSettingsError("Sign in to your creator account to manage post duration and account settings.");
        return;
      }
      setSettingsAccountEmail(authData.user.email || "");
      const { data, error: settingsErrorResult } = await supabase.rpc("get_lumen_play_settings");
      if (settingsErrorResult) throw settingsErrorResult;
      const settings = Array.isArray(data) ? data[0] : data;
      setSettingsLifetime(settings?.post_lifetime_hours == null ? "" : String(settings.post_lifetime_hours));
      setSettingsStage(!settings?.initialized ? "setup" : settings?.has_password ? "verify" : "panel");
    } catch (error) {
      setSettingsStage("error");
      setSettingsError(error instanceof Error ? error.message : "Settings could not be loaded. Please try again.");
    } finally {
      setSettingsBusy(false);
    }
  }

  async function skipSettingsPassword() {
    setSettingsBusy(true);
    setSettingsError("");
    try {
      const { error: saveError } = await supabase.rpc("save_lumen_play_settings", {
        p_post_lifetime_hours: settingsLifetime.trim() ? Number(settingsLifetime) : null,
        p_password: null,
        p_clear_password: false
      });
      if (saveError) throw saveError;
      setSettingsStage("panel");
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : "Your settings could not be initialized.");
    } finally {
      setSettingsBusy(false);
    }
  }

  async function createSettingsPassword(event: FormEvent) {
    event.preventDefault();
    if (settingsPassword.length < 6) {
      setSettingsError("Use at least 6 characters for your settings password.");
      return;
    }
    if (settingsPassword !== settingsConfirm) {
      setSettingsError("The passwords do not match.");
      return;
    }
    setSettingsBusy(true);
    setSettingsError("");
    try {
      const { error: saveError } = await supabase.rpc("save_lumen_play_settings", {
        p_post_lifetime_hours: settingsLifetime.trim() ? Number(settingsLifetime) : null,
        p_password: settingsPassword,
        p_clear_password: false
      });
      if (saveError) throw saveError;
      setSettingsPassword("");
      setSettingsConfirm("");
      setSettingsStage("verify");
      setSettingsError("Password created. Verify it to open your settings.");
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : "Your settings password could not be created.");
    } finally {
      setSettingsBusy(false);
    }
  }

  async function verifySettingsPassword(event: FormEvent) {
    event.preventDefault();
    setSettingsBusy(true);
    setSettingsError("");
    try {
      const { data, error: verifyError } = await supabase.rpc("verify_lumen_play_settings_password", {
        p_password: settingsPassword
      });
      if (verifyError) throw verifyError;
      if (!data) throw new Error("That password is incorrect. Try again.");
      setSettingsPassword("");
      setSettingsStage("panel");
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : "Password verification failed.");
    } finally {
      setSettingsBusy(false);
    }
  }

  async function saveCreatorSettings(event: FormEvent) {
    event.preventDefault();
    const hours = settingsLifetime.trim() ? Number(settingsLifetime) : null;
    if (hours !== null && (!Number.isInteger(hours) || hours < 1)) {
      setSettingsError("Enter a whole number of hours greater than 0, or leave it empty for no expiry.");
      return;
    }
    setSettingsBusy(true);
    setSettingsError("");
    try {
      const { error: saveError } = await supabase.rpc("save_lumen_play_settings", {
        p_post_lifetime_hours: hours,
        p_password: null,
        p_clear_password: false
      });
      if (saveError) throw saveError;
      setSettingsError("Settings saved. Your previous and future posts now follow this expiry duration.");
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : "Your settings could not be saved.");
    } finally {
      setSettingsBusy(false);
    }
  }

  async function switchCreatorAccount() {
    setSettingsBusy(true);
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      setSettingsOpen(false);
      setSection("Creators");
      setError("Sign in with another account to switch creators.");
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : "Account switching could not be started.");
    } finally {
      setSettingsBusy(false);
    }
  }

  return (
    <div className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <div className="ambient ambient-three" />
      <aside className={"sidebar " + (mobileMenu ? "sidebar-open" : "")}>
        <button className="brand-lockup" onClick={() => selectSection("Home")}>
          <span className="brand-symbol"><img className="lumen-brand-logo" src={import.meta.env.BASE_URL + "icons/grand-lumen-icon.svg"} alt="Lumen Play" /></span>
          <span><strong><span style={{ color: "#3569b8" }}>LUMEN</span> <span className="brand-play">PLAY</span></strong><small>WATCH BEYOND</small></span>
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
            <button className="lumen-settings-trigger" onClick={() => void openSettings()} aria-label="Open settings" title="Settings" disabled={settingsBusy}><Settings size={17} strokeWidth={2.1} /></button>
            <div className="connection-state"><span className={API_KEY ? "status-dot" : "status-dot status-wait"} />{API_KEY ? "CONNECTED" : "PREVIEW MODE"}</div>
            <button className="profile-button" aria-label="Profile settings"><span>LP</span></button>
          </div>
        </header>

        <div className="content-wrap">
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
          ) : section === "Downloads" || section === "Creators" ? (
            <CreatorPageBoundary key={section}>
              <CreatorPlatform key={section} initialMode={section === "Downloads" ? "downloads" : "feed"} onOpenProfile={profile => void openProfilePopup(profile.id)} onlineUserIds={onlineUserIds} installPrompt={installPrompt} appInstalled={appInstalled} onInstallPromptConsumed={() => setInstallPrompt(null)} />
            </CreatorPageBoundary>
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
                  {section === "Trending" && <button className="outline-action" onClick={loadTrending}><TrendingUp size={16} /> Refresh</button>}{section === "History" && <button className="text-action" onClick={() => { setHistory([]); setMessage(""); }}>Clear history</button>}
                </div>
                {section === "Discover" && <form className="search-panel" onSubmit={event => { event.preventDefault(); searchVideos(); }}><Search size={18} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search videos, channels or topics..." /><button type="submit">Search <ArrowRight size={15} /></button></form>}
                {section === "Discover" && <div className="category-row">{categories.map(category => <button className={activeCategory === category ? "selected" : ""} key={category} onClick={() => { setActiveCategory(category); if (category !== "All") { setQuery(category); searchVideos(category); } }}>{category}</button>)}</div>}
              </section>
              {error && <div className="notice"><ShieldCheck size={16} /><span>{error}</span></div>}
              <VideoGrid items={visibleVideos} />
            </>
          )}
          <ChatPlatform active={section === "Chat"} onOpenCreators={() => selectSection("Creators")} onUnreadCount={setUnreadChatCount} onNavigateChat={() => selectSection("Chat")} onOpenProfile={profile => void openProfilePopup(profile.id)} targetProfileId={chatTargetProfileId} onTargetProfileOpened={() => setChatTargetProfileId(null)} onlineUserIds={onlineUserIds} />
          {section !== "Chat" && <footer className="app-footer"><span>© {new Date().getFullYear()} LUMEN PLAY</span><span>DISCOVER · WATCH · REPEAT</span></footer>}
        </div>
      </main>
      {profilePopupLoading && <div className="lumen-profile-popup-overlay" role="status"><div className="lumen-profile-popup-card"><span className="loader-ring" /><p>Opening profile…</p></div></div>}
      {profilePopup && <div className="lumen-profile-popup-overlay" role="dialog" aria-modal="true" aria-label="Creator profile" onClick={() => setProfilePopup(null)}>
        <div className="lumen-profile-popup-card" onClick={event => event.stopPropagation()}>
          <button className="lumen-profile-popup-close" onClick={() => setProfilePopup(null)} aria-label="Close profile"><X size={19} /></button>
          <div className="lumen-profile-popup-avatar">{profilePopup.avatar_path ? <img src={supabase.storage.from("creator-avatars").getPublicUrl(profilePopup.avatar_path).data.publicUrl} alt="" /> : (profilePopup.display_name || profilePopup.username).slice(0, 1).toUpperCase()}</div>
          <h2>{profilePopup.display_name || profilePopup.username}</h2>
          <span className="lumen-profile-popup-username">@{profilePopup.username}</span><span className={"lumen-profile-popup-status " + (profilePopup.is_online ? "online" : "")}><i />{profilePopup.is_online ? "Online" : "Offline"}</span>
          <p className="lumen-profile-popup-bio">{profilePopup.bio || "Lumen Play creator"}</p>
          <div className="lumen-profile-popup-stats"><span><b>{profilePopupFollowers}</b> Followers</span><span><b>{profilePopupFollowingCount}</b> Following</span></div>
          <div className="lumen-profile-popup-actions">
            <button onClick={() => void toggleProfilePopupFollow()} disabled={profilePopupBusy || profilePopupIsOwn}>{profilePopupFollowing ? <><UserCheck size={16} /> Following</> : <><UserPlus size={16} /> Follow</>}</button>
            <button onClick={messageFromProfilePopup} disabled={profilePopupIsOwn}><MessageCircle size={16} /> Message</button>
          </div>
          <div className="lumen-profile-popup-links">
            {profilePopup.website && <a href={getProfileSocialUrl(profilePopup.website, "website")} target="_blank" rel="noopener noreferrer"><Globe size={15} /> Website</a>}
            {profilePopup.social_links?.instagram && <a href={getProfileSocialUrl(profilePopup.social_links.instagram, "instagram")} target="_blank" rel="noopener noreferrer"><Instagram size={15} /> Instagram</a>}
            {profilePopup.social_links?.tiktok && <a href={getProfileSocialUrl(profilePopup.social_links.tiktok, "tiktok")} target="_blank" rel="noopener noreferrer">TikTok</a>}
            {profilePopup.social_links?.youtube && <a href={getProfileSocialUrl(profilePopup.social_links.youtube, "youtube")} target="_blank" rel="noopener noreferrer"><Youtube size={15} /> YouTube</a>}
            {profilePopup.social_links?.linkedin && <a href={getProfileSocialUrl(profilePopup.social_links.linkedin, "linkedin")} target="_blank" rel="noopener noreferrer"><Linkedin size={15} /> LinkedIn</a>}
          </div>
        </div>
      </div>}
      {settingsOpen && createPortal(<main className="lumen-settings-page" role="dialog" aria-modal="true" aria-label="Lumen Play settings">
        <div className="lumen-settings-page-top">
          <div className="lumen-settings-brand"><span><Settings size={19} /></span><div><b>LUMEN PLAY</b><small>PERSONAL CONTROL CENTRE</small></div></div>
          <button className="lumen-settings-close" onClick={() => setSettingsOpen(false)} aria-label="Close settings"><X size={19} /></button>
        </div>
        <div className="lumen-settings-page-content">
          <div className="lumen-settings-page-intro"><span className="lumen-settings-kicker">YOUR SPACE · YOUR RULES</span><h1>Settings</h1><p>Manage your creator experience, privacy and account preferences.</p></div>
          {settingsStage === "loading" && <section className="lumen-settings-page-card lumen-settings-state-card"><span className="lumen-settings-state-icon"><Settings size={22} /></span><h2>Loading your settings</h2><p>Securely checking your account and preferences…</p><span className="lumen-settings-loader" /></section>}
          {settingsStage === "auth" && <section className="lumen-settings-page-card lumen-settings-state-card"><span className="lumen-settings-state-icon"><LockKeyhole size={22} /></span><h2>Creator sign-in required</h2><p>{settingsError}</p><button className="lumen-settings-primary" onClick={() => { setSettingsOpen(false); setSection("Creators"); }}>Continue to creator sign-in <ArrowRight size={16} /></button></section>}
          {settingsStage === "error" && <section className="lumen-settings-page-card lumen-settings-state-card"><span className="lumen-settings-state-icon"><ShieldCheck size={22} /></span><h2>Settings could not load</h2><p>{settingsError}</p><button className="lumen-settings-primary" onClick={() => void openSettings()}>Try again</button></section>}
          {(settingsStage === "setup" || settingsStage === "verify") && <section className="lumen-settings-page-card">
            <div className="lumen-settings-heading"><span><Settings size={21} /></span><div><h2>Personal settings</h2><p>{settingsAccountEmail}</p></div></div>
            {settingsStage === "setup" && <form className="lumen-settings-form" onSubmit={createSettingsPassword}>
              <div className="lumen-settings-intro"><LockKeyhole size={20} /><div><b>Protect your settings</b><p>Create a separate password to protect access to this page. This is optional.</p></div></div>
              <label>New settings password<input type="password" autoComplete="new-password" value={settingsPassword} onChange={event => setSettingsPassword(event.target.value)} placeholder="At least 6 characters" /></label>
              <label>Confirm settings password<input type="password" autoComplete="new-password" value={settingsConfirm} onChange={event => setSettingsConfirm(event.target.value)} placeholder="Enter it again" /></label>
              {settingsError && <p className="lumen-settings-feedback">{settingsError}</p>}
              <div className="lumen-settings-actions"><button className="lumen-settings-primary" type="submit" disabled={settingsBusy}>{settingsBusy ? "Saving…" : "Create password"}</button><button className="lumen-settings-skip" type="button" onClick={() => void skipSettingsPassword()} disabled={settingsBusy}>Skip for now</button></div>
            </form>}
            {settingsStage === "verify" && <form className="lumen-settings-form" onSubmit={verifySettingsPassword}>
              <div className="lumen-settings-intro"><LockKeyhole size={20} /><div><b>Settings are protected</b><p>Enter your settings password to unlock your personal controls.</p></div></div>
              <label>Settings password<input type="password" autoComplete="current-password" value={settingsPassword} onChange={event => setSettingsPassword(event.target.value)} placeholder="Enter your password" /></label>
              {settingsError && <p className="lumen-settings-feedback">{settingsError}</p>}
              <button className="lumen-settings-primary" type="submit" disabled={settingsBusy}>{settingsBusy ? "Verifying…" : "Unlock settings"}</button>
            </form>}
          </section>}
          {settingsStage === "panel" && <>
            <section className="lumen-settings-page-card">
              <div className="lumen-settings-section-title"><span className="lumen-settings-card-icon"><Film size={19} /></span><div><b>Creator post duration</b><p>Control how long your pictures and videos remain visible on the Creators page.</p></div></div>
              <form className="lumen-settings-form" onSubmit={saveCreatorSettings}>
                <label>Post expiry duration <span className="lumen-settings-label-note">Enter a whole number of hours</span><input type="number" min="1" step="1" inputMode="numeric" value={settingsLifetime} onChange={event => setSettingsLifetime(event.target.value)} placeholder="No expiry" /></label>
                <div className="lumen-settings-presets">
                  <button type="button" onClick={() => setSettingsLifetime("1")}>1 hour</button>
                  <button type="button" onClick={() => setSettingsLifetime("24")}>24 hours</button>
                  <button type="button" onClick={() => setSettingsLifetime("168")}>7 days</button>
                  <button type="button" onClick={() => setSettingsLifetime("")}>No expiry</button>
                </div>
                <p className="lumen-settings-note">Your selection applies to existing posts and all new posts. Expired posts are hidden across devices, while your creator profile remains active.</p>
                {settingsError && <p className="lumen-settings-feedback">{settingsError}</p>}
                <button className="lumen-settings-primary" type="submit" disabled={settingsBusy}>{settingsBusy ? "Saving…" : "Save post settings"}</button>
              </form>
            </section>
            <section className="lumen-settings-page-card lumen-settings-account-card">
              <div className="lumen-settings-section-title"><span className="lumen-settings-card-icon"><Users size={19} /></span><div><b>Account</b><p>Currently signed in as {settingsAccountEmail || "your creator account"}.</p></div></div>
              <button className="lumen-settings-switch" onClick={() => void switchCreatorAccount()} disabled={settingsBusy}><LogOut size={16} /> Switch account <ArrowRight size={16} /></button>
            </section>
          </>}
        </div>
        <div className="lumen-settings-page-footer">LUMEN PLAY <span>·</span> WATCH BEYOND</div>
      </main>, document.body)}
      {mobileMenu && <button className="mobile-scrim" onClick={() => setMobileMenu(false)} aria-label="Close navigation" />}
      {startupVisible && <div className="lumen-startup-screen" role="status" aria-live="polite"><img src={import.meta.env.BASE_URL + "icons/grand-lumen-icon.svg"} alt="Lumen Play" /></div>}
    </div>
  );
}

export default App;
