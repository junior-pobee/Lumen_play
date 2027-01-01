import { Component, useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { createPortal } from "react-dom";
import CreatorPlatform from "./CreatorPlatform";
import ChatPlatform from "./ChatPlatform";
import SettingsPanel from "./SettingsPanel";
import InstallGuide from "./InstallGuide";
import CreatorNotificationCenter from "./CreatorNotificationCenter";
import NewsPanel from "./NewsPanel";
import RadioPanel from "./RadioPanel";
import OfflineNotice from "./OfflineNotice";
import LumenAlertModal from "./LumenAlertModal";
import { supabase } from "./supabaseClient";
import {
  ArrowDownToLine, ArrowLeft, ArrowRight, Bookmark, Camera, Check, Compass, Film, Flame,
  History, Home, Library, Menu, Play, Search, ShieldCheck, Sparkles, Users, MessageCircle,
  TrendingUp, Youtube, X, Globe, Instagram, Linkedin, UserPlus, UserCheck, UserRound, Settings, LockKeyhole, LogOut, Newspaper, Radio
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

type Section = "Home" | "Discover" | "Trending" | "News" | "Radio" | "Library" | "History" | "Updates" | "Creators" | "Chat";
type PublicProfile = { id: string; username: string; display_name: string; bio: string; avatar_path?: string | null; website?: string | null; social_links?: Record<string, string> | null; is_online?: boolean; is_profile_private?: boolean };

const API_KEY = import.meta.env.VITE_YOUTUBE_API_KEY || "";
const STORAGE_KEYS = {
  saved: "lumen-play-saved-v1",
  history: "lumen-play-history-v1",
  videos: "lumen-play-youtube-videos-v1",
  trending: "lumen-play-youtube-trending-v1",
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
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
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
  const [settingsError, setSettingsError] = useState("");
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [settingsBlockedUsers, setSettingsBlockedUsers] = useState<PublicProfile[]>([]);
  const [settingsBlockSearch, setSettingsBlockSearch] = useState("");
  const [settingsBlockResults, setSettingsBlockResults] = useState<PublicProfile[]>([]);
  const [settingsBlockLoading, setSettingsBlockLoading] = useState(false);
  const [settingsAccountEmail, setSettingsAccountEmail] = useState("");
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [updatesUnread, setUpdatesUnread] = useState(0);
  const [downloadCount, setDownloadCount] = useState(0);
  const [profilePopup, setProfilePopup] = useState<PublicProfile | null>(null);
  const [profilePopupImageOpen, setProfilePopupImageOpen] = useState(false);
  const [profilePopupLoading, setProfilePopupLoading] = useState(false);
  const [profilePopupFollowing, setProfilePopupFollowing] = useState(false);
  const [profilePopupFollowers, setProfilePopupFollowers] = useState(0);
  const [profilePopupFollowingCount, setProfilePopupFollowingCount] = useState(0);
  const [profilePopupFollowListType, setProfilePopupFollowListType] = useState<"followers" | "following" | null>(null);
  const [profilePopupFollowList, setProfilePopupFollowList] = useState<PublicProfile[]>([]);
  const [profilePopupFollowListLoading, setProfilePopupFollowListLoading] = useState(false);
  const [profilePopupBusy, setProfilePopupBusy] = useState(false);
  const [profilePopupIsOwn, setProfilePopupIsOwn] = useState(false);
  const [lumenAlert, setLumenAlert] = useState<{ title: string; message: string } | null>(null);
  const [chatTargetProfileId, setChatTargetProfileId] = useState<string | null>(null);
  const [chatTargetStatusReply, setChatTargetStatusReply] = useState<{ ownerId: string; ownerName: string; statusId: string; title: string; preview: string } | null>(null);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [appInstalled, setAppInstalled] = useState(() => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
  const [installBannerDismissed, setInstallBannerDismissed] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [installBannerMessage, setInstallBannerMessage] = useState("");
  const [officialAnnouncement, setOfficialAnnouncement] = useState<{ id: string; title: string; body: string; image_path: string | null; created_at: string } | null>(null);
  const [officialAnnouncementImageOpen, setOfficialAnnouncementImageOpen] = useState(false);

  const [presenceUserId, setPresenceUserId] = useState<string | null>(null);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);
  const [authResolved, setAuthResolved] = useState(false);
  const [welcomeMessage, setWelcomeMessage] = useState<string | null>(null);
  const [welcomeFading, setWelcomeFading] = useState(false);

  useEffect(() => {
    const displayMode = window.matchMedia("(display-mode: standalone)");
    const updateInstalledState = () => setAppInstalled(displayMode.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
    updateInstalledState();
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
    displayMode.addEventListener("change", updateInstalledState);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
      displayMode.removeEventListener("change", updateInstalledState);
    };
  }, []);

  async function handleInstallBannerClick() {
    if (appInstalled) return;
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (isIOS) {
      setInstallGuideOpen(true);
      return;
    }
    if (installPrompt && typeof installPrompt.prompt === "function") {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallPrompt(null);
      if (choice?.outcome === "accepted") setInstallBannerMessage("Installation started. Follow your browser prompt to finish adding Lumen Play.");
      else setInstallBannerMessage("You can try installing Lumen Play again from this banner.");
      return;
    }
    setInstallBannerMessage("Open your browser menu and choose Install app or Add to Home Screen. If the option is not available yet, try again after browsing this page.");
  }

  useEffect(() => {
    let active = true;
    let currentUserId: string | null = null;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      currentUserId = data.session?.user?.id || null;
      setPresenceUserId(currentUserId);
      setAuthResolved(true);
    }).catch(() => {
      if (active && navigator.onLine) {
        setPresenceUserId(null);
        setAuthResolved(true);
      }
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const nextUserId = session?.user?.id || null;
      if (event === "SIGNED_IN" && nextUserId) {
        currentUserId = nextUserId;
        setPresenceUserId(nextUserId);
        setAuthResolved(true);
      }
      if (event === "SIGNED_OUT") {
        currentUserId = null;
        setPresenceUserId(null);
        setAuthResolved(true);
      }
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!authResolved || startupVisible || section !== "Home" || selected) return;
    let active = true;
    let fadeTimer: number | undefined;
    let removeTimer: number | undefined;
    const showWelcome = async () => {
      let message = "Welcome to Lumen Play";
      if (presenceUserId) {
        const { data } = await supabase.from("profiles").select("username").eq("id", presenceUserId).maybeSingle();
        if (!active) return;
        if (data?.username) message = "Welcome back, @" + data.username;
      }
      if (!active) return;
      setWelcomeMessage(message);
      setWelcomeFading(false);
      fadeTimer = window.setTimeout(() => setWelcomeFading(true), 1500);
      removeTimer = window.setTimeout(() => setWelcomeMessage(null), 2050);
    };
    void showWelcome();
    return () => {
      active = false;
      window.clearTimeout(fadeTimer);
      window.clearTimeout(removeTimer);
    };
  }, [authResolved, presenceUserId, startupVisible, section, selected]);

  useEffect(() => {
    if (!presenceUserId) {
      setUpdatesUnread(0);
      return;
    }
    const storageKey = "lumen-play-updates-last-seen:" + presenceUserId;
    let active = true;
    const refreshUnread = async () => {
      if (section === "Updates") {
        setUpdatesUnread(0);
        return;
      }
      const { data: readState, error: readError } = await supabase
        .from("lumen_play_updates_reads")
        .select("last_seen_at")
        .eq("user_id", presenceUserId)
        .maybeSingle();
      if (!active || readError) return;
      let lastSeenAt = readState?.last_seen_at as string | undefined;
      if (!lastSeenAt) {
        lastSeenAt = localStorage.getItem(storageKey) || new Date().toISOString();
        const { error: saveError } = await supabase.from("lumen_play_updates_reads").upsert(
          { user_id: presenceUserId, last_seen_at: lastSeenAt, updated_at: new Date().toISOString() },
          { onConflict: "user_id" }
        );
        if (saveError || !active) return;
      }
      localStorage.setItem(storageKey, lastSeenAt);
      const { count, error } = await supabase.from("videos")
        .select("id", { count: "exact", head: true })
        .eq("status", "published")
        .eq("visibility", "public")
        .neq("user_id", presenceUserId)
        .gt("created_at", lastSeenAt)
        .or("expires_at.is.null,expires_at.gt." + new Date().toISOString());
      if (!active || error) return;
      setUpdatesUnread(count || 0);
    };
    void refreshUnread();
    const channel = supabase.channel("lumen-play-updates-unread:" + presenceUserId)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "videos" }, payload => {
        const row = payload.new as { id?: string; user_id?: string; status?: string; visibility?: string; expires_at?: string | null };
        if (!active || !row?.id || row.user_id === presenceUserId || row.status !== "published" || row.visibility !== "public") return;
        if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) return;
        void refreshUnread();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "lumen_play_updates_reads", filter: "user_id=eq." + presenceUserId }, () => {
        void refreshUnread();
      })
      .subscribe();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [presenceUserId, section]);

  useEffect(() => {
    if (!presenceUserId) {
      setOnlineUserIds([]);
      return;
    }
    const channel = supabase.channel("lumen-play-presence-v1");
    let allowOnlineStatus = true;
    const syncPresencePreference = async () => {
      const { data, error } = await supabase.from("lumen_play_settings").select("preferences").eq("user_id", presenceUserId).maybeSingle();
      allowOnlineStatus = error ? true : data?.preferences?.privacy?.onlineStatus !== false;
      if (allowOnlineStatus && document.visibilityState === "visible") void channel.track({ user_id: presenceUserId, active: true });
      else void channel.untrack();
    };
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
        if (status === "SUBSCRIBED") void syncPresencePreference();
        syncOnlineUsers();
      });
    const updateVisibility = () => {
      if (document.visibilityState === "visible") void syncPresencePreference();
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
    const obsoleteKeys = ["lumen-play-news-videos-v1"];
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);
      if (key && (key.startsWith("lumen-play-news-v1:") || key.startsWith("lumen-play-radio-stations-v1:"))) obsoleteKeys.push(key);
    }
    obsoleteKeys.forEach(key => localStorage.removeItem(key));
    localStorage.removeItem(STORAGE_KEYS.videos);
    localStorage.removeItem(STORAGE_KEYS.trending);
  }, []);

  useEffect(() => {
    let reconnectTimer: number | undefined;
    const handleOffline = () => {
      setIsOnline(false);
      setLoading(false);
      setError("");
    };
    const handleOnline = () => {
      setIsOnline(true);
      setError("");
      window.clearTimeout(reconnectTimer);
      reconnectTimer = window.setTimeout(() => {
        if (!navigator.onLine || !API_KEY) return;
        if (section === "Home" || section === "Trending") void loadTrending();
        if (section === "Discover" && query.trim()) void searchVideos(query);
      }, 1200);
    };
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.clearTimeout(reconnectTimer);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, [section, query]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history.slice(0, 60)));
  }, [history]);

  useEffect(() => {
    if (!presenceUserId) {
      setOfficialAnnouncement(null);
      return;
    }
    let active = true;
    const loadLatestAnnouncement = async () => {
      const { data: latest } = await supabase.from("official_announcements").select("id,title,body,image_path,created_at").order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (!active || !latest) return;
      const legacySeen = localStorage.getItem("lumen-play-announcement-seen:" + presenceUserId) === latest.id;
      const { data: receipt } = await supabase.from("official_announcement_reads").select("announcement_id").eq("user_id", presenceUserId).eq("announcement_id", latest.id).maybeSingle();
      if (legacySeen && !receipt) await supabase.from("official_announcement_reads").upsert({ user_id: presenceUserId, announcement_id: latest.id }, { onConflict: "user_id,announcement_id", ignoreDuplicates: true });
      if (active && !receipt && !legacySeen) setOfficialAnnouncement(latest);
    };
    void loadLatestAnnouncement();
    const channel = supabase.channel("lumen-official-announcements-global:" + presenceUserId)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "official_announcements" }, async payload => {
        const announcement = payload.new as { id: string; title: string; body: string; image_path?: string | null; created_at: string };
        if (!announcement?.id) return;
        const { data: receipt } = await supabase.from("official_announcement_reads").select("announcement_id").eq("user_id", presenceUserId).eq("announcement_id", announcement.id).maybeSingle();
        if (active && !receipt) setOfficialAnnouncement({ ...announcement, image_path: announcement.image_path || null });
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "official_announcements" }, payload => {
        const deletedId = String((payload.old as { id?: string })?.id || "");
        if (deletedId && active) {
          setOfficialAnnouncement(current => current?.id === deletedId ? null : current);
          setOfficialAnnouncementImageOpen(false);
        }
      })
      .subscribe();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [presenceUserId]);

  useEffect(() => {
    const storedTheme = localStorage.getItem("lumen-play-theme-v1");
    document.documentElement.dataset.theme = storedTheme === "dark" ? "dark" : "light";
    const startupTimer = window.setTimeout(() => setStartupVisible(false), 1500);
    return () => window.clearTimeout(startupTimer);
  }, []);

  useEffect(() => {
    let active = true;
    const applyTheme = (theme: string) => {
      if (theme !== "light" && theme !== "dark") return;
      document.documentElement.dataset.theme = theme;
      localStorage.setItem("lumen-play-theme-v1", theme);
    };
    const handlePreferencesUpdated = (event: Event) => {
      const theme = (event as CustomEvent<any>).detail?.appearance?.theme;
      if (theme === "light" || theme === "dark") applyTheme(theme);
    };
    const syncAccountTheme = async (userId: string) => {
      const { data, error } = await supabase.from("lumen_play_settings").select("preferences").eq("user_id", userId).maybeSingle();
      if (!active || error) return;
      const theme = data?.preferences?.appearance?.theme;
      if (theme === "light" || theme === "dark") applyTheme(theme);
    };
    window.addEventListener("lumen-play-preferences-updated", handlePreferencesUpdated);
    void supabase.auth.getUser().then(({ data }) => {
      if (active && data.user?.id) void syncAccountTheme(data.user.id);
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user?.id) void syncAccountTheme(session.user.id);
    });
    return () => {
      active = false;
      window.removeEventListener("lumen-play-preferences-updated", handlePreferencesUpdated);
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (API_KEY && navigator.onLine) void loadTrending();
  }, []);

  async function openProfilePopup(profileId: string) {
    setProfilePopup(null);
    setProfilePopupLoading(true);
    try {
      const { data, error } = await supabase.from("profiles").select("id,username,display_name,bio,avatar_path,website,social_links,is_online,is_profile_private").eq("id", profileId).maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("This profile is no longer available.");
      const { data: auth } = await supabase.auth.getUser();
      const currentUserId = auth.user?.id;
      if (data.is_profile_private && currentUserId !== profileId) {
        const { data: followed } = currentUserId
          ? await supabase.from("creator_follows").select("creator_id").eq("follower_id", currentUserId).eq("creator_id", profileId).maybeSingle()
          : { data: null };
        if (!followed) throw new Error("This creator has a private profile. Follow them to view their profile.");
      }
      setProfilePopup(data as PublicProfile);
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
      setLumenAlert({ title: "Profile unavailable", message: !navigator.onLine ? "You're currently offline. Connect to the internet to view this creator's profile." : error instanceof Error ? error.message : "This profile could not be opened." });
    } finally {
      setProfilePopupLoading(false);
    }
  }

  async function openProfilePopupFollowList(kind: "followers" | "following") {
    if (!profilePopup) return;
    setProfilePopupFollowListType(kind);
    setProfilePopupFollowList([]);
    setProfilePopupFollowListLoading(true);
    try {
      const { data: relations, error: relationError } = await supabase
        .from("creator_follows")
        .select("follower_id,creator_id,created_at")
        .eq(kind === "followers" ? "creator_id" : "follower_id", profilePopup.id)
        .order("created_at", { ascending: false });
      if (relationError) throw relationError;
      const profileIds = Array.from(new Set((relations || []).map(row => kind === "followers" ? row.follower_id : row.creator_id).filter(Boolean)));
      if (!profileIds.length) {
        setProfilePopupFollowList([]);
        return;
      }
      const { data: profiles, error: profileError } = await supabase
        .from("profiles")
        .select("id,username,display_name,bio,avatar_path,website,social_links,is_online,is_profile_private")
        .in("id", profileIds);
      if (profileError) throw profileError;
      const profileById = new Map((profiles || []).map(person => [person.id, person as PublicProfile]));
      setProfilePopupFollowList(profileIds.map(id => profileById.get(id)).filter((person): person is PublicProfile => !!person));
    } catch (error) {
      setProfilePopupFollowListType(null);
      setLumenAlert({ title: "List unavailable", message: error instanceof Error ? error.message : "This list could not be loaded." });
    } finally {
      setProfilePopupFollowListLoading(false);
    }
  }

  async function toggleProfilePopupFollow() {
    if (!profilePopup || profilePopupBusy) return;
    const { data: auth } = await supabase.auth.getUser();
    const currentUserId = auth.user?.id;
    if (!currentUserId) { setLumenAlert({ title: "Sign in required", message: "Sign in to follow creators." }); return; }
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
      setLumenAlert({ title: "Follow action unavailable", message: error instanceof Error ? error.message : "Your follow action could not be completed." });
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

  function youtubeConnectionMessage(error: unknown, fallback: string) {
    const message = error instanceof Error ? error.message : fallback;
    return !navigator.onLine || /failed to fetch|fetch failed|networkerror|network request failed|load failed/i.test(message)
      ? "Connect to the internet to load videos."
      : message;
  }

  async function requestYouTube(url: string) {
    let response: Response | undefined;
    let lastError: unknown;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      if (!navigator.onLine) throw new Error("Connect to the internet to load videos.");
      try {
        response = await fetch(url);
        break;
      } catch (error) {
        lastError = error;
        if (!navigator.onLine || attempt === 3) throw error;
        await new Promise(resolve => window.setTimeout(resolve, 1000 * (attempt + 1)));
      }
    }
    if (!response) throw lastError instanceof Error ? lastError : new Error("YouTube could not complete this request.");
    const data = await response.json();
    if (!response.ok || data.error) {
      throw new Error(data.error?.message || "YouTube could not complete this request.");
    }
    return data;
  }

  async function loadTrending() {
    if (!API_KEY || !navigator.onLine) return;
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
      setError(youtubeConnectionMessage(e, "Unable to load trending videos."));
    } finally {
      setLoading(false);
    }
  }

  async function searchVideos(term = query) {
    if (!navigator.onLine) {
      setError("Connect to the internet to load YouTube videos and Explore.");
      return;
    }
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
      setError(youtubeConnectionMessage(e, "Search could not be completed."));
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
    { label: "Updates", icon: Camera },
    { label: "Creators", icon: Users },
    { label: "Chat", icon: MessageCircle }
  ];

  async function selectSection(next: Section) {
    if (next === "Updates" && presenceUserId) {
      const lastSeenAt = new Date().toISOString();
      localStorage.setItem("lumen-play-updates-last-seen:" + presenceUserId, lastSeenAt);
      setUpdatesUnread(0);
      await supabase.from("lumen_play_updates_reads").upsert(
        { user_id: presenceUserId, last_seen_at: lastSeenAt, updated_at: lastSeenAt },
        { onConflict: "user_id" }
      );
    }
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

  async function loadBlockedUsers() {
    const { data: rows, error } = await supabase.from("lumen_play_blocked_users").select("blocked_user_id").order("created_at", { ascending: false });
    if (error) throw error;
    const ids = (rows || []).map(row => row.blocked_user_id);
    if (!ids.length) { setSettingsBlockedUsers([]); return; }
    const { data, error: profileError } = await supabase.from("profiles").select("id,username,display_name,bio,avatar_path").in("id", ids);
    if (profileError) throw profileError;
    const profiles = new Map((data || []).map(profile => [profile.id, profile as PublicProfile]));
    setSettingsBlockedUsers(ids.map(id => profiles.get(id)).filter((profile): profile is PublicProfile => !!profile));
  }

  async function openSettings() {
    setSettingsOpen(true);
  }

  async function searchSettingsBlockUsers(value: string) {
    setSettingsBlockSearch(value);
    const term = value.trim().replace(/^@/, "");
    if (term.length < 2) { setSettingsBlockResults([]); return; }
    setSettingsBlockLoading(true);
    const { data, error } = await supabase.from("profiles").select("id,username,display_name,bio,avatar_path").ilike("username", "%" + term + "%").neq("id", presenceUserId || "").limit(8);
    setSettingsBlockResults(error ? [] : (data || []) as PublicProfile[]);
    setSettingsBlockLoading(false);
  }

  async function blockSettingsUser(profile: PublicProfile) {
    if (!presenceUserId || settingsBusy) return;
    setSettingsBusy(true);
    const { error } = await supabase.from("lumen_play_blocked_users").insert({ blocker_id: presenceUserId, blocked_user_id: profile.id });
    if (error && error.code !== "23505") setSettingsError(error.message);
    else { await loadBlockedUsers(); setSettingsBlockResults([]); setSettingsBlockSearch(""); setSettingsError("Account blocked."); }
    setSettingsBusy(false);
  }

  async function unblockSettingsUser(profile: PublicProfile) {
    if (!presenceUserId || settingsBusy) return;
    setSettingsBusy(true);
    const { error } = await supabase.from("lumen_play_blocked_users").delete().eq("blocker_id", presenceUserId).eq("blocked_user_id", profile.id);
    if (error) setSettingsError(error.message);
    else { setSettingsBlockedUsers(current => current.filter(item => item.id !== profile.id)); setSettingsError("Account unblocked."); }
    setSettingsBusy(false);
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
        p_post_lifetime_hours: hours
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
      const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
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
      {welcomeMessage && <div className={"lp-welcome-overlay" + (welcomeFading ? " is-fading" : "")} role="status" aria-live="polite"><div className="lp-welcome-card"><span className="lp-welcome-mark"><img src="https://raw.githubusercontent.com/junior-pobee/Lumen_play/main/public/icons/grand-lumen-icon.svg" alt="" /></span><span className="lp-welcome-message">{welcomeMessage}</span><span className="lp-welcome-accent" /></div></div>}
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <div className="ambient ambient-three" />
      <aside className={"sidebar " + (mobileMenu ? "sidebar-open" : "")}>
        <button className="brand-lockup" onClick={() => selectSection("Home")}>
          <span className="brand-symbol"><img className="lumen-brand-logo" src="https://raw.githubusercontent.com/junior-pobee/Lumen_play/main/public/icons/grand-lumen-icon.svg" alt="Lumen Play" /></span>
          <span><strong><span style={{ color: "#3569b8" }}>LUMEN</span> <span className="brand-play">PLAY</span></strong><small>WATCH BEYOND</small></span>
        </button>
        <div className="nav-caption">YOUR SPACE</div>
        <nav className="side-nav">
          {navItems.map(item => {
            const Icon = item.icon;
            return <button key={item.label} className={"nav-item " + (section === item.label ? "active" : "") + (item.label === "Updates" && updatesUnread ? " updates-unread" : "")} onClick={() => selectSection(item.label)}>
              <span className="nav-icon-wrap" aria-hidden="true"><Icon className="nav-icon-base" size={19} strokeWidth={2.8} /><Icon className="nav-icon-edge" size={19} strokeWidth={2.8} />
                {item.label === "Library" && saved.length > 0 && <span className="nav-count-badge">{saved.length > 99 ? "99+" : saved.length}</span>}
                
                {item.label === "History" && history.length > 0 && <span className="nav-count-badge">{history.length > 99 ? "99+" : history.length}</span>}
                {item.label === "Chat" && unreadChatCount > 0 && <span className="nav-count-badge nav-unread-badge">{unreadChatCount > 99 ? "99+" : unreadChatCount}</span>}
                {item.label === "Updates" && updatesUnread > 0 && <span className="nav-count-badge nav-unread-badge">{updatesUnread > 99 ? "99+" : updatesUnread}</span>}
              </span><span>{item.label}</span>
            </button>;
          })}
          <div className="radial-menu-center" aria-hidden="true">
            <svg viewBox="160 145 200 190" xmlns="http://www.w3.org/2000/svg">
              <g fill="none" stroke="#a7a49d" strokeWidth="17" strokeLinecap="round" strokeLinejoin="round">
                <rect x="174" y="194" width="164" height="124" rx="25" />
                <path d="M205 194l18-31h66l18 31" />
                <circle cx="256" cy="256" r="39" />
                <path d="M350 220h8" />
              </g>
            </svg>
          </div>
        </nav>
        <div className="sidebar-footer">
          <div className="source-status"><span className={API_KEY ? "status-dot" : "status-dot status-wait"} />{API_KEY ? "VIDEO SOURCE CONNECTED" : "SOURCE SETUP REQUIRED"}</div>
          <div className="creator-mark"><span className="creator-avatar">LP</span><span><b>Lumen Play</b><small>Personal video space</small></span></div>
          <span className="build-label">LUMEN PLAY · 0.1.0</span>
        </div>
      </aside>

      <main className="main-area">
        <header className={"topbar " + (section === "Home" ? "topbar-home" : "topbar-section")}>
          <div className="topbar-left">
            <button className="icon-button mobile-menu-button" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Open navigation"><Menu size={19} /></button>
            <div className="breadcrumb">LUMEN <span>/</span> <b>{section.toUpperCase()}</b></div>
          </div>
          <div className="topbar-actions">
            <CreatorNotificationCenter onOpenCreators={() => selectSection("Creators")} />
            {section === "Home" && <button type="button" className="lumen-settings-trigger" onClick={openSettings} aria-label="Open settings" title="Settings"><Settings size={19} strokeWidth={2.2} /></button>}
            <div className="connection-state"><span className={API_KEY ? "status-dot" : "status-dot status-wait"} />{API_KEY ? "CONNECTED" : "PREVIEW MODE"}</div>
            {section === "Home" ? <button className="profile-button" aria-label="Profile settings"><span>LP</span></button> : <button type="button" className="lumen-settings-trigger" onClick={openSettings} aria-label="Open settings" title="Settings"><Settings size={19} strokeWidth={2.2} /></button>}
          </div>
        </header>

        {!appInstalled && !installBannerDismissed && <div className="lp-install-reminder" role="region" aria-label="Install Lumen Play">
          <div className="lp-install-reminder-copy"><span className="lp-install-reminder-icon"><ArrowDownToLine size={17} /></span><span><strong>Get the Lumen Play app</strong><small>Install for a faster, app-like experience.</small></span></div>
          <button type="button" className="lp-install-reminder-action" onClick={() => void handleInstallBannerClick()}>Install <ArrowRight size={15} /></button>
          <button type="button" className="lp-install-reminder-close" onClick={() => setInstallBannerDismissed(true)} aria-label="Dismiss installation reminder"><X size={17} /></button>
          {installBannerMessage && <p className="lp-install-reminder-message">{installBannerMessage}</p>}
        </div>}
        <div className={"content-wrap " + (section === "Home" && !selected ? "home-content-wrap" : "")}>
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
          ) : section === "Updates" || section === "Creators" ? (
            <CreatorPageBoundary key={section}>
              <CreatorPlatform key={section} initialMode={section === "Updates" ? "updates" : "feed"} onOpenProfile={profile => void openProfilePopup(profile.id)} onStatusReply={payload => { setChatTargetStatusReply(payload); setChatTargetProfileId(payload.ownerId); selectSection("Chat"); }} onlineUserIds={onlineUserIds} onDownloadsCountChange={setDownloadCount} installPrompt={installPrompt} appInstalled={appInstalled} onInstallPromptConsumed={() => setInstallPrompt(null)} />
            </CreatorPageBoundary>
          ) : section === "News" ? <NewsPanel onSwitchYouTube={() => selectSection("Home")} /> : section === "Radio" ? null : section === "Chat" ? null : section === "Home" ? (
            <>
              <section className="hero-block">
                <div className="eyebrow"><span className="eyebrow-mark" /> YOUR VIDEO UNIVERSE</div>
                <h1>Find your next{" "}<br /><span>great watch.</span></h1>
                <p>Discover ideas, stories and creators from across the video world.<span className="hero-description-continuation"> One calm place to search, explore and watch.</span></p>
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
              {isOnline && error && <div className="notice"><ShieldCheck size={16} /><span>{error}</span></div>}
              {trending.length ? <VideoGrid items={trending.slice(0, 6)} /> : !isOnline ? <OfflineNotice detail="Connect to the internet to load trending videos." /> : <VideoGrid items={trending.slice(0, 6)} />}
              <div className="home-media-tabs home-media-tabs-lower"><button type="button" className="home-news-tab" onClick={() => selectSection("News")} aria-label="Open Lumen News" title="Lumen News"><Newspaper size={15} strokeWidth={2.2} /><span>NEWS</span></button><button type="button" className="home-radio-tab" onClick={() => selectSection("Radio")} aria-label="Open Lumen Radio" title="Lumen Radio"><Radio size={15} strokeWidth={2.2} /><span>RADIO</span></button></div>
              <div className="feature-strip">
                <div className="feature-symbol"><Camera size={20} /></div>
                <div><b>A more focused way to watch.</b><p>Build your own library, revisit what matters and discover something new every day.</p></div>
                <button onClick={() => selectSection("Library")}>Open library <ArrowRight size={15} /></button>
              </div>
            </>
          ) : (
            <>
              <section className="page-heading">
                <div className="eyebrow"><span className="eyebrow-mark" /> LUMEN PLAY / {section.toUpperCase()}</div>
                <div className="page-heading-row"><div><h1>{section === "Discover" ? <>Discover{" "}<span>videos</span></> : section === "Trending" ? <>Trending{" "}<span>now</span></> : section === "Library" ? <>Your{" "}<span>Library</span></> : section === "History" ? <>Watch{" "}<span>history</span></> : "Offline downloads"}</h1><p>{section === "Discover" ? "Search the video world and follow your curiosity." : section === "Trending" ? "Popular videos available in your selected region." : section === "Library" ? "Your saved videos, ready whenever you are." : section === "History" ? "Pick up where you left off." : "Your permitted offline video collection."}</p></div>
                  {section === "Trending" && <button className="outline-action" onClick={loadTrending}><TrendingUp size={16} /> Refresh</button>}{section === "History" && <button className="text-action" onClick={() => { setHistory([]); setMessage(""); }}>Clear history</button>}
                </div>
                {section === "Discover" && <form className="search-panel" onSubmit={event => { event.preventDefault(); searchVideos(); }}><Search size={18} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search videos, channels or topics..." /><button type="submit">Search <ArrowRight size={15} /></button></form>}
                {section === "Discover" && <div className="category-row">{categories.map(category => <button className={activeCategory === category ? "selected" : ""} key={category} onClick={() => { setActiveCategory(category); if (category !== "All") { setQuery(category); searchVideos(category); } }}>{category}</button>)}</div>}
              </section>
              {isOnline && error && <div className="notice"><ShieldCheck size={16} /><span>{error}</span></div>}
              {!isOnline && (section === "Discover" || section === "Trending") && !visibleVideos.length ? <OfflineNotice detail="Connect to the internet to load videos in this section." /> : <VideoGrid items={visibleVideos} />}
            </>
          )}
          <div className={"radio-persistent-player " + (section === "Radio" ? "active" : "")} aria-hidden={section !== "Radio"}><RadioPanel active={section === "Radio"} onSwitchYouTube={() => selectSection("Home")} /></div>
          <ChatPlatform active={section === "Chat"} onOpenCreators={() => selectSection("Creators")} onUnreadCount={setUnreadChatCount} onNavigateChat={() => selectSection("Chat")} onOpenProfile={profile => void openProfilePopup(profile.id)} targetProfileId={chatTargetProfileId} targetStatusReply={chatTargetStatusReply} onTargetProfileOpened={() => { setChatTargetProfileId(null); setChatTargetStatusReply(null); }} onlineUserIds={onlineUserIds} />
          {section !== "Chat" && <footer className="app-footer"><span className="app-footer-copyright"><span className="app-footer-copyright-symbol">©</span> {new Date().getFullYear()} LUMEN PLAY</span><span className="app-footer-motto">DISCOVER · WATCH · REPEAT</span></footer>}
        </div>
      </main>
      {lumenAlert && <LumenAlertModal title={lumenAlert.title} message={lumenAlert.message} onClose={() => setLumenAlert(null)} />}
      {profilePopupLoading && <div className="lumen-profile-popup-overlay" role="status"><div className="lumen-profile-popup-card"><span className="loader-ring" /><p>Opening profile…</p></div></div>}
      {profilePopup && <div className="lumen-profile-popup-overlay" role="dialog" aria-modal="true" aria-label="Creator profile" onClick={() => setProfilePopup(null)} style={profilePopupImageOpen ? { display: "none" } : undefined}>
        <div className="lumen-profile-popup-card" onClick={event => event.stopPropagation()}>
          <button className="lumen-profile-popup-close" onClick={() => setProfilePopup(null)} aria-label="Close profile"><X size={19} /></button>
          <div className="lumen-profile-popup-avatar-wrap">{profilePopup.avatar_path ? <><button type="button" className="lumen-profile-popup-avatar" onClick={() => setProfilePopupImageOpen(true)} aria-label="Open full profile picture"><img src={supabase.storage.from("creator-avatars").getPublicUrl(profilePopup.avatar_path).data.publicUrl} alt="" /></button><button type="button" className="lumen-profile-popup-avatar-camera" onClick={() => setProfilePopupImageOpen(true)} aria-label="View profile picture"><Camera size={16} /></button></> : <div className="lumen-profile-popup-avatar">{(profilePopup.display_name || profilePopup.username).slice(0, 1).toUpperCase()}</div>}</div>
          <h2>{profilePopup.display_name || profilePopup.username}</h2>
          <span className="lumen-profile-popup-username">@{profilePopup.username}</span>
          <div className="lumen-profile-popup-stats">
            <button type="button" onClick={() => void openProfilePopupFollowList("following")}><b>{profilePopupFollowingCount}</b> Following</button>
            <button type="button" onClick={() => void openProfilePopupFollowList("followers")}><b>{profilePopupFollowers}</b> Followers</button>
            <span className={"lumen-profile-popup-status " + (profilePopup.is_online ? "online" : "")}><i />{profilePopup.is_online ? "Online" : "Offline"}</span>
          </div>
          <p className="lumen-profile-popup-bio">{profilePopup.bio || "Lumen Play creator"}</p>
          <div className="lumen-profile-popup-actions">
            <button onClick={messageFromProfilePopup} disabled={profilePopupIsOwn}><MessageCircle size={16} /> Message</button>
            <button onClick={() => void toggleProfilePopupFollow()} disabled={profilePopupBusy || profilePopupIsOwn}>{profilePopupFollowing ? <><UserCheck size={16} /> Following</> : <><UserPlus size={16} /> Follow</>}</button>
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
      {profilePopupFollowListType && <div className="lumen-profile-follow-overlay" role="dialog" aria-modal="true" aria-label={profilePopupFollowListType === "followers" ? "Followers" : "Following"} onClick={() => setProfilePopupFollowListType(null)}>
        <div className="lumen-profile-follow-card" onClick={event => event.stopPropagation()}>
          <header><b>{profilePopupFollowListType === "followers" ? "Followers" : "Following"}</b><button type="button" onClick={() => setProfilePopupFollowListType(null)} aria-label="Close list"><X size={18} /></button></header>
          <div className="lumen-profile-follow-list">
            {profilePopupFollowListLoading ? <p className="lumen-profile-follow-empty">Loading {profilePopupFollowListType}…</p> : profilePopupFollowList.length ? profilePopupFollowList.map(person => <button type="button" className="lumen-profile-follow-person" key={person.id} onClick={() => { setProfilePopupFollowListType(null); void openProfilePopup(person.id); }}>
              <span>{person.avatar_path ? <img src={supabase.storage.from("creator-avatars").getPublicUrl(person.avatar_path).data.publicUrl} alt="" /> : (person.display_name || person.username).slice(0, 1).toUpperCase()}</span>
              <span><b>{person.display_name || person.username}</b><small>@{person.username}</small></span>
              <UserRound size={16} />
            </button>) : <p className="lumen-profile-follow-empty">No {profilePopupFollowListType} yet.</p>}
          </div>
        </div>
      </div>}
      {profilePopupImageOpen && profilePopup?.avatar_path && createPortal(<div className="lumen-profile-image-viewer" role="dialog" aria-modal="true" aria-label="Full profile picture" onClick={() => setProfilePopupImageOpen(false)}><button type="button" className="lumen-profile-image-viewer-close" onClick={() => setProfilePopupImageOpen(false)} aria-label="Close full profile picture"><X size={22} /></button><img src={supabase.storage.from("creator-avatars").getPublicUrl(profilePopup.avatar_path).data.publicUrl} alt={profilePopup.display_name || profilePopup.username} onClick={event => event.stopPropagation()} /></div>, document.body)}
      {officialAnnouncement && createPortal(<div className="creator-announcement-overlay" role="dialog" aria-modal="true" aria-labelledby="creator-announcement-title"><div className="creator-announcement-card"><button type="button" className="creator-announcement-close" aria-label="Close announcement" onClick={async () => { if (presenceUserId && officialAnnouncement) await supabase.from("official_announcement_reads").upsert({ user_id: presenceUserId, announcement_id: officialAnnouncement.id }, { onConflict: "user_id,announcement_id", ignoreDuplicates: true }); setOfficialAnnouncement(null); }}>×</button><div className="lumen-announcement-brand"><span className="lumen-verified-mark">LP</span><span><b>LUMEN PLAY</b><small><span>✓</span> VERIFIED OFFICIAL ANNOUNCEMENT</small></span></div><h2 id="creator-announcement-title">{officialAnnouncement.title}</h2>{officialAnnouncement.body && <p>{officialAnnouncement.body}</p>}{officialAnnouncement.image_path && <button type="button" className="creator-announcement-image-button" onClick={() => setOfficialAnnouncementImageOpen(true)} aria-label="View announcement image full screen"><img className="creator-announcement-image" src={supabase.storage.from("official-announcements").getPublicUrl(officialAnnouncement.image_path).data.publicUrl} alt="Official announcement" /></button>}<small>{new Date(officialAnnouncement.created_at).toLocaleString()}</small><button onClick={async () => { if (presenceUserId && officialAnnouncement) await supabase.from("official_announcement_reads").upsert({ user_id: presenceUserId, announcement_id: officialAnnouncement.id }, { onConflict: "user_id,announcement_id", ignoreDuplicates: true }); setOfficialAnnouncement(null); }}>Got it</button></div></div>, document.body)}
      {officialAnnouncementImageOpen && officialAnnouncement?.image_path && createPortal(<div className="creator-announcement-image-viewer" role="dialog" aria-modal="true" aria-label="Full announcement image" onClick={() => setOfficialAnnouncementImageOpen(false)}><button type="button" onClick={() => setOfficialAnnouncementImageOpen(false)} aria-label="Close image">×</button><img src={supabase.storage.from("official-announcements").getPublicUrl(officialAnnouncement.image_path).data.publicUrl} alt="Official announcement" onClick={event => event.stopPropagation()} /></div>, document.body)}
      {settingsOpen && createPortal(<SettingsPanel onClose={() => setSettingsOpen(false)} installPrompt={installPrompt} appInstalled={appInstalled} onInstallPromptConsumed={() => setInstallPrompt(null)} />, document.body)}
      {installGuideOpen && <InstallGuide onClose={() => setInstallGuideOpen(false)} />}
      {mobileMenu && <button className="mobile-scrim" onClick={() => setMobileMenu(false)} aria-label="Close navigation" />}
      {startupVisible && <div className="lumen-startup-screen" role="status" aria-live="polite"><img src="https://raw.githubusercontent.com/junior-pobee/Lumen_play/main/lumen-play.jpg" alt="Lumen Play" /></div>}
    </div>
  );
}

export default App;
