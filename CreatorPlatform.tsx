import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import InstallGuide from "./InstallGuide";
import OfflineNotice from "./OfflineNotice";
import type { FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabaseClient";
import { removeCurrentDevicePushSubscription } from "./ChatPushSetup";
import LumenPlayGroups from "./src/LumenPlayGroups";
import { Heart, MessageCircle, Search, UploadCloud, Download, Plus, LogOut, UserRound, Users, Play, X, ArrowLeft, LoaderCircle, Share2, UserPlus, UserCheck, Camera, Globe, Copy, Instagram, Linkedin, Youtube, Eye, EyeOff, Trash2, ShieldCheck, BadgeCheck, Pencil, Image as ImageIcon, FileText, Paperclip, MoreVertical, Send } from "lucide-react";

const bucket = "creator-videos";
const avatarBucket = "creator-avatars";

function getCreatorVideoFilter(filter?: string) {
  if (filter === "warm") return "sepia(.28) saturate(1.25)";
  if (filter === "mono") return "grayscale(1)";
  if (filter === "cool") return "saturate(.85) hue-rotate(12deg)";
  if (filter === "vivid") return "saturate(1.55) contrast(1.08)";
  return "none";
}

function getAvatarUrl(path?: string | null) {
  return path ? supabase.storage.from(avatarBucket).getPublicUrl(path).data.publicUrl : "";
}

function getSocialUrl(value: string, platform: "website" | "instagram" | "tiktok" | "youtube" | "linkedin") {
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

function isAndroidDevice() {
  return typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
}

function getSocialHref(value: string, platform: "instagram" | "tiktok" | "youtube" | "linkedin") {
  return getSocialUrl(value, platform);
}

type CreatorVideo = {
  id: string;
  user_id: string;
  title: string;
  description: string;
  storage_path: string;
  thumbnail_path?: string | null;
  thumbnailUrl?: string;
  mime_type: string;
  edit_settings?: { caption?: string; text?: string; sticker?: string; filter?: string; post_type?: "text" | "image" | "file"; file_name?: string } | null;
  file_size: number;
  download_allowed: boolean;
  created_at: string;
  expires_at?: string | null;
  profiles?: Creator | null;
  playbackUrl?: string;
  likes?: number;
  liked?: boolean;
};

type Creator = {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_path?: string | null;
  website?: string | null;
  social_links?: Record<string, string> | null;
  is_online?: boolean;
  is_deactivated?: boolean;
  is_explore_visible?: boolean;
};

type OfflineVideo = {
  id: string;
  title: string;
  creator: string;
  mime_type: string;
  downloaded_at: string;
  blob: Blob;
};

function openOfflineDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    try {
      if (typeof indexedDB === "undefined") {
        reject(new Error("Offline storage is unavailable in this browser."));
        return;
      }
      const request = indexedDB.open("lumen-play-offline-v1", 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("videos")) request.result.createObjectStore("videos", { keyPath: "id" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Offline storage is unavailable."));
      request.onblocked = () => reject(new Error("Offline storage is busy. Close other Lumen Play tabs and try again."));
    } catch (error) {
      reject(error instanceof Error ? error : new Error("Offline storage could not be opened."));
    }
  });
}

async function readOfflineVideos(): Promise<OfflineVideo[]> {
  const db = await openOfflineDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction("videos", "readonly").objectStore("videos").getAll();
    request.onsuccess = () => {
      const records = (request.result || []) as OfflineVideo[];
      resolve(records.filter(video => video && video.blob instanceof Blob));
      db.close();
    };
    request.onerror = () => {
      db.close();
      reject(request.error || new Error("Could not read offline videos."));
    };
  });
}

async function writeOfflineVideo(video: OfflineVideo): Promise<void> {
  const db = await openOfflineDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction("videos", "readwrite").objectStore("videos").put(video);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error || new Error("Could not save this video offline."));
  });
}

async function removeOfflineVideo(id: string): Promise<void> {
  const db = await openOfflineDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction("videos", "readwrite").objectStore("videos").delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error || new Error("Could not remove this offline video."));
  });
}

function downloadBlobWithProgress(url: string, onProgress: (value: number) => void): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("GET", url);
    xhr.responseType = "blob";
    xhr.onprogress = event => {
      if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100));
    };
    xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve(xhr.response) : reject(new Error("Video download failed."));
    xhr.onerror = () => reject(new Error("Network error while saving this video."));
    xhr.send();
  });
}

function renderPostText(value: string) {
  const parts = value.split(/((?:https?:\/\/|www\.)[^\s<]+)/gi);
  return parts.map((part, index) => {
    if (/^(?:https?:\/\/|www\.)/i.test(part)) {
      const href = /^https?:\/\//i.test(part) ? part : "https://" + part;
      return <a key={index} href={href} target="_blank" rel="noopener noreferrer">{part}</a>;
    }
    return part;
  });
}

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function uploadWithProgress(file: File, path: string, token: string, onProgress: (value: number) => void, storageBucket = bucket) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", SUPABASE_URL + "/storage/v1/object/" + storageBucket + "/" + path.split("/").map(encodeURIComponent).join("/"));
    xhr.setRequestHeader("Authorization", "Bearer " + token);
    xhr.setRequestHeader("apikey", SUPABASE_PUBLISHABLE_KEY);
    xhr.setRequestHeader("Content-Type", (file.type || "application/octet-stream").split(";")[0].trim().toLowerCase());
    xhr.upload.onprogress = event => {
      if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(JSON.parse(xhr.responseText || "{}").message || "Upload failed. Please try again."));
    };
    xhr.onerror = () => reject(new Error("Network error while uploading the video."));
    xhr.send(file);
  });
}

export default function CreatorPlatform({ initialMode = "feed", onOpenProfile, onStatusReply, onlineUserIds = [], onDownloadsCountChange, installPrompt, appInstalled = false, onInstallPromptConsumed }: { initialMode?: "feed" | "downloads" | "updates"; onOpenProfile?: (creator: Creator) => void; onStatusReply?: (payload: { ownerId: string; ownerName: string; statusId: string; title: string; preview: string }) => void; onlineUserIds?: string[]; onDownloadsCountChange?: (count: number) => void; installPrompt?: any; appInstalled?: boolean; onInstallPromptConsumed?: () => void }) {
  const [user, setUser] = useState<User | null>(null);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<Creator | null>(null);
  const [editUsername, setEditUsername] = useState("");
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editWebsite, setEditWebsite] = useState("");
  const [editInstagram, setEditInstagram] = useState("");
  const [editTikTok, setEditTikTok] = useState("");
  const [editYouTube, setEditYouTube] = useState("");
  const [editLinkedIn, setEditLinkedIn] = useState("");
  const [following, setFollowing] = useState(false);
  const [followsYou, setFollowsYou] = useState(false);
  const [followerCount, setFollowerCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [followListType, setFollowListType] = useState<"followers" | "following" | null>(null);
  const [followList, setFollowList] = useState<Creator[]>([]);
  const [videos, setVideos] = useState<CreatorVideo[]>([]);
  const [creators, setCreators] = useState<Creator[]>([]);
  const [exploreLoading, setExploreLoading] = useState(false);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [mode, setMode] = useState<"feed" | "creators" | "upload" | "profile" | "downloads" | "admin">(initialMode === "updates" ? "feed" : initialMode);
  const [studioViewActive, setStudioViewActive] = useState(false);
  const [showGroupsMenu, setShowGroupsMenu] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [usernameStatus, setUsernameStatus] = useState<"idle" | "checking" | "available" | "taken" | "invalid">("idle");
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [downloadAllowed, setDownloadAllowed] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [postComposerMode, setPostComposerMode] = useState<"video" | "image" | "file" | "text">("video");
  const [postAssetFile, setPostAssetFile] = useState<File | null>(null);
  const [postAssetPreviewUrl, setPostAssetPreviewUrl] = useState("");
  const [postText, setPostText] = useState("");
  const [postCaption, setPostCaption] = useState("");
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [studioCaption, setStudioCaption] = useState("");
  const [studioText, setStudioText] = useState("");
  const [studioSticker, setStudioSticker] = useState("");
  const [studioFilter, setStudioFilter] = useState("none");
  const [musicFile, setMusicFile] = useState<File | null>(null);
  const [studioRendering, setStudioRendering] = useState(false);
  const [studioError, setStudioError] = useState("");
  const [studioPreviewUrl, setStudioPreviewUrl] = useState("");
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const editorVideoRef = useRef<HTMLVideoElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recorderChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);


  const editorUrlRef = useRef("");
  const postAssetsBucket = "creator-post-assets";
  const [uploadProgress, setUploadProgress] = useState(0);
  const [publishStage, setPublishStage] = useState("");
  const [busy, setBusy] = useState(false);
  const [postDeleteTarget, setPostDeleteTarget] = useState<CreatorVideo | null>(null);
  const [message, setMessage] = useState("");
  const [messageFading, setMessageFading] = useState(false);
  const messageDismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messageFadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoDismissMessageRef = useRef("");
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [comments, setComments] = useState<Record<string, any[]>>({});
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [activeCreator, setActiveCreator] = useState<Creator | null>(null);
  const [offlineVideos, setOfflineVideos] = useState<OfflineVideo[]>([]);
  const [offlineUrl, setOfflineUrl] = useState("");
  const [offlineTitle, setOfflineTitle] = useState("");
  const [expandedVideo, setExpandedVideo] = useState<CreatorVideo | null>(null);
  const [showAllVideos, setShowAllVideos] = useState(initialMode === "updates");
  const [statusViewerOpen, setStatusViewerOpen] = useState(false);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [statusReplyDraft, setStatusReplyDraft] = useState("");
  const [statusReplySending, setStatusReplySending] = useState(false);
  const [statusIndex, setStatusIndex] = useState(0);
  const [statusPlaylist, setStatusPlaylist] = useState<CreatorVideo[]>([]);
  const [statusActivityVideo, setStatusActivityVideo] = useState<CreatorVideo | null>(null);
  const [statusActivity, setStatusActivity] = useState<{ viewers: any[]; likers: any[] }>({ viewers: [], likers: [] });
  const [statusActivityLoading, setStatusActivityLoading] = useState(false);
  const [statusViewCounts, setStatusViewCounts] = useState<Record<string, number>>({});
  const [statusViewedIds, setStatusViewedIds] = useState<string[]>([]);
  const [activePlaybackId, setActivePlaybackId] = useState<string | null>(null);
  const [loadingPlaybackId, setLoadingPlaybackId] = useState<string | null>(null);
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementBody, setAnnouncementBody] = useState("");
  const [announcementImage, setAnnouncementImage] = useState<File | null>(null);
  const [announcementBusy, setAnnouncementBusy] = useState(false);
  const [announcementNotice, setAnnouncementNotice] = useState("");
  const [adminAnnouncements, setAdminAnnouncements] = useState<Array<{ id: string; title: string; body: string; image_path: string | null; created_at: string; created_by: string; publisher?: { username: string; display_name: string } }>>([]);
  const [adminAnnouncementsLoading, setAdminAnnouncementsLoading] = useState(false);
  const [adminAnnouncementDeleteTarget, setAdminAnnouncementDeleteTarget] = useState<{ id: string; title: string; image_path: string | null } | null>(null);
  const [adminAnnouncementDeletePassword, setAdminAnnouncementDeletePassword] = useState("");
  const [adminAnnouncementDeleteError, setAdminAnnouncementDeleteError] = useState("");
  const [adminAnnouncementDeleteBusy, setAdminAnnouncementDeleteBusy] = useState(false);
  const [adminAnnouncementRepublishTarget, setAdminAnnouncementRepublishTarget] = useState<{ id: string; title: string; body: string; image_path: string | null } | null>(null);
  const [adminAnnouncementRepublishPassword, setAdminAnnouncementRepublishPassword] = useState("");
  const [adminAnnouncementRepublishError, setAdminAnnouncementRepublishError] = useState("");
  const [adminAnnouncementRepublishBusy, setAdminAnnouncementRepublishBusy] = useState(false);
  const [groupAdminDirectoryOpen, setGroupAdminDirectoryOpen] = useState(false);
  const [groupAdminSearch, setGroupAdminSearch] = useState("");
  const [groupAdminCreators, setGroupAdminCreators] = useState<Creator[]>([]);
  const [selectedGroupCreatorIds, setSelectedGroupCreatorIds] = useState<string[]>([]);
  const [newGroupName, setNewGroupName] = useState("");
  const [groupAdminBusy, setGroupAdminBusy] = useState(false);
  const [adminGroups, setAdminGroups] = useState<Array<{ id: string; name: string; created_at: string; memberCount: number }>>([]);
  const [adminReports, setAdminReports] = useState<any[]>([]);
  const [adminReportsLoading, setAdminReportsLoading] = useState(false);
  const [adminReportsError, setAdminReportsError] = useState("");
  const [adminDeleteTarget, setAdminDeleteTarget] = useState<Creator | null>(null);
  const [adminDeletePassword, setAdminDeletePassword] = useState("");
  const [adminDeleteError, setAdminDeleteError] = useState("");
  const [adminDeleteBusy, setAdminDeleteBusy] = useState(false);

  const [phoneLockOpen, setPhoneLockOpen] = useState(false);
  const [phoneLock, setPhoneLock] = useState("");
  const [phoneLockError, setPhoneLockError] = useState("");
  const [phoneLockBusy, setPhoneLockBusy] = useState(false);
  
  async function sendStatusReply(event: FormEvent, status: CreatorVideo) {
    event.preventDefault();
    const body = statusReplyDraft.trim();
    if (!body || !user?.id || statusReplySending || !navigator.onLine) {
      if (!navigator.onLine) showAutoDismissMessage("Connect to the internet to send your reply.");
      return;
    }
    setStatusReplySending(true);
    try {
      const { data: privacyProfile, error: privacyError } = await supabase.from("profiles").select("is_profile_private").eq("id", status.user_id).maybeSingle();
      if (privacyError) throw privacyError;
      if (privacyProfile?.is_profile_private) {
        const { data: followed, error: followError } = await supabase.from("creator_follows").select("creator_id").eq("follower_id", user.id).eq("creator_id", status.user_id).maybeSingle();
        if (followError) throw followError;
        if (!followed) throw new Error("You must follow this creator before sending a private message.");
      }
      const [first, second] = [user.id, status.user_id].sort();
      let { data: conversation, error: conversationError } = await supabase.from("direct_conversations").select("id,user_one,user_two,created_at").eq("user_one", first).eq("user_two", second).maybeSingle();
      if (conversationError) throw conversationError;
      if (!conversation) {
        const created = await supabase.from("direct_conversations").insert({ user_one: first, user_two: second }).select("id,user_one,user_two,created_at").single();
        if (created.error && created.error.code !== "23505") throw created.error;
        conversation = created.data;
        if (!conversation) {
          const retry = await supabase.from("direct_conversations").select("id,user_one,user_two,created_at").eq("user_one", first).eq("user_two", second).single();
          if (retry.error) throw retry.error;
          conversation = retry.data;
        }
      }
      if (!conversation) throw new Error("Could not open the private conversation. Please try again.");
      const replyContext = {
        message_id: "",
        sender_id: status.user_id,
        sender_name: status.profiles?.display_name || status.profiles?.username || "Creator",
        body: status.description || status.title || "Status update",
        status_id: status.id,
        status_title: status.title || "Status",
        status_preview: status.description || status.title || "Status update"
      };
      const { error: messageError } = await supabase.from("direct_messages").insert({
        conversation_id: conversation.id,
        sender_id: user.id,
        body,
        reply_to: replyContext
      });
      if (messageError) throw messageError;
      setStatusReplyDraft("");
      showAutoDismissMessage("Reply sent privately.");
    } catch (error) {
      showAutoDismissMessage(error instanceof Error ? error.message : "Could not send your status reply.");
    } finally {
      setStatusReplySending(false);
    }
  }

  function showAutoDismissMessage(value: string) {
    if (messageDismissTimerRef.current) clearTimeout(messageDismissTimerRef.current);
    if (messageFadeTimerRef.current) clearTimeout(messageFadeTimerRef.current);
    autoDismissMessageRef.current = value;
    setMessageFading(false);
    setMessage(value);
    messageDismissTimerRef.current = setTimeout(() => {
      setMessageFading(true);
      messageFadeTimerRef.current = setTimeout(() => {
        setMessage(current => current === value ? "" : current);
        setMessageFading(false);
        autoDismissMessageRef.current = "";
      }, 400);
    }, 1200);
  }

  useEffect(() => {
    if (message && autoDismissMessageRef.current && message !== autoDismissMessageRef.current) {
      if (messageDismissTimerRef.current) clearTimeout(messageDismissTimerRef.current);
      if (messageFadeTimerRef.current) clearTimeout(messageFadeTimerRef.current);
      autoDismissMessageRef.current = "";
    }
  }, [message]);

  useEffect(() => () => {
    if (messageDismissTimerRef.current) clearTimeout(messageDismissTimerRef.current);
    if (messageFadeTimerRef.current) clearTimeout(messageFadeTimerRef.current);
  }, []);
  const [deactivationOpen, setDeactivationOpen] = useState(false);
  const [deactivationPassword, setDeactivationPassword] = useState("");
  const [deactivationError, setDeactivationError] = useState("");
  const [deactivationBusy, setDeactivationBusy] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [deleteAccountPassword, setDeleteAccountPassword] = useState("");
  const [deleteAccountError, setDeleteAccountError] = useState("");
  const [deleteAccountBusy, setDeleteAccountBusy] = useState(false);
  const [exploreVisibilityOpen, setExploreVisibilityOpen] = useState(false);
  const [exploreVisibilityPassword, setExploreVisibilityPassword] = useState("");
  const [exploreVisibilityError, setExploreVisibilityError] = useState("");
  const [exploreVisibilityBusy, setExploreVisibilityBusy] = useState(false);
  const [profileActionCreator, setProfileActionCreator] = useState<Creator | null>(null);
  const [profilePreview, setProfilePreview] = useState<Creator | null>(null);
  const [profileImageFullView, setProfileImageFullView] = useState<string | null>(null);
  const profilePreviewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingProfileCreator = useRef<Creator | null>(null);
  const profileLongPressTriggered = useRef(false);
  const suppressProfileClick = useRef(false);
  const likeRequests = useRef(new Set<string>());

  useEffect(() => () => {
    if (profilePreviewTimer.current) clearTimeout(profilePreviewTimer.current);
  }, []);

  useEffect(() => {
    let alive = true;
    const restoreSession = async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        if (!alive) return;
        if (sessionData.session?.user) {
          setUser(sessionData.session.user);
          setAuthReady(true);
        } else if (navigator.onLine) {
          setUser(null);
          setAuthReady(true);
        }
      } catch {
        if (alive && navigator.onLine) setAuthReady(true);
      }
    };
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!alive) return;
      if (session?.user) {
        setUser(session.user);
        setAuthReady(true);
      } else if (event === "SIGNED_OUT" || (event === "INITIAL_SESSION" && navigator.onLine)) {
        setUser(null);
        setAuthReady(true);
      }
    });
    const handleOnline = () => { void restoreSession(); };
    window.addEventListener("online", handleOnline);
    void restoreSession();
    return () => {
      alive = false;
      window.removeEventListener("online", handleOnline);
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (mode === "admin" && user?.email?.toLowerCase() === "emmanuelpobee112@gmail.com") {
      void loadAdminGroups();
      void loadAdminReports();
      void loadAdminAnnouncements();
    }
  }, [mode, user?.id]);

  async function loadAdminAnnouncements() {
    if (user?.email?.toLowerCase() !== "emmanuelpobee112@gmail.com") return;
    setAdminAnnouncementsLoading(true);
    const { data, error } = await supabase.from("official_announcements").select("id,title,body,image_path,created_at,created_by").order("created_at", { ascending: false }).limit(100);
    if (error) {
      setAnnouncementNotice(error.message);
      setAdminAnnouncementsLoading(false);
      return;
    }
    const rows = data || [];
    const publisherIds = Array.from(new Set(rows.map(item => item.created_by).filter(Boolean)));
    const { data: publishers } = publisherIds.length ? await supabase.from("profiles").select("id,username,display_name").in("id", publisherIds) : { data: [] };
    const publisherMap = new Map((publishers || []).map(person => [person.id, person]));
    setAdminAnnouncements(rows.map(item => ({ ...item, publisher: publisherMap.get(item.created_by) || undefined })));
    setAdminAnnouncementsLoading(false);
  }

  function requestAdminAnnouncementDeletion(item: { id: string; title: string; image_path: string | null }) {
    setAdminAnnouncementDeleteTarget(item);
    setAdminAnnouncementDeletePassword("");
    setAdminAnnouncementDeleteError("");
  }

  function requestAdminAnnouncementRepublish(item: { id: string; title: string; body: string; image_path: string | null }) {
    setAdminAnnouncementRepublishTarget(item);
    setAdminAnnouncementRepublishPassword("");
    setAdminAnnouncementRepublishError("");
  }

  async function confirmAdminAnnouncementRepublish(event: FormEvent) {
    event.preventDefault();
    if (!adminAnnouncementRepublishTarget || !user?.email || user.email.toLowerCase() !== "emmanuelpobee112@gmail.com" || !adminAnnouncementRepublishPassword || adminAnnouncementRepublishBusy) return;
    setAdminAnnouncementRepublishBusy(true);
    setAdminAnnouncementRepublishError("");
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({ email: user.email, password: adminAnnouncementRepublishPassword });
      if (authError || data.user?.id !== user.id) throw new Error("Password verification failed. Check your administrator password and try again.");
      const target = adminAnnouncementRepublishTarget;
      const { error } = await supabase.from("official_announcements").insert({
        title: target.title,
        body: target.body,
        image_path: target.image_path,
        created_by: user.id
      });
      if (error) throw error;
      await loadAdminAnnouncements();
      setAnnouncementNotice("Announcement republished successfully. Users will receive it again with today's date.");
      setAdminAnnouncementRepublishTarget(null);
      setAdminAnnouncementRepublishPassword("");
    } catch (error) {
      setAdminAnnouncementRepublishError(error instanceof Error ? error.message : "The announcement could not be republished.");
    } finally {
      setAdminAnnouncementRepublishBusy(false);
    }
  }

  async function confirmAdminAnnouncementDeletion(event: FormEvent) {
    event.preventDefault();
    if (!adminAnnouncementDeleteTarget || !user?.email || user.email.toLowerCase() !== "emmanuelpobee112@gmail.com" || !adminAnnouncementDeletePassword || adminAnnouncementDeleteBusy) return;
    setAdminAnnouncementDeleteBusy(true);
    setAdminAnnouncementDeleteError("");
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({ email: user.email, password: adminAnnouncementDeletePassword });
      if (authError || data.user?.id !== user.id) throw new Error("Password verification failed. Check your administrator password and try again.");
      const target = adminAnnouncementDeleteTarget;
      const { error } = await supabase.from("official_announcements").delete().eq("id", target.id).select("id").single();
      if (error) throw error;
      setAdminAnnouncements(current => current.filter(item => item.id !== target.id));
      if (target.image_path) {
        const { error: imageError } = await supabase.storage.from("official-announcements").remove([target.image_path]);
        if (imageError) setAnnouncementNotice("Announcement deleted for everyone. Its stored image could not be cleaned up automatically.");
        else setAnnouncementNotice("Announcement permanently deleted for all users.");
      } else {
        setAnnouncementNotice("Announcement permanently deleted for all users.");
      }
      setAdminAnnouncementDeleteTarget(null);
      setAdminAnnouncementDeletePassword("");
    } catch (error) {
      setAdminAnnouncementDeleteError(error instanceof Error ? error.message : "The announcement could not be deleted.");
    } finally {
      setAdminAnnouncementDeleteBusy(false);
    }
  }

  function requestAnnouncementVerification(event: FormEvent) {
    event.preventDefault();
    if (user?.email?.toLowerCase() !== "emmanuelpobee112@gmail.com" || !announcementTitle.trim() || (!announcementBody.trim() && !announcementImage) || announcementBusy) return;
    setPhoneLock("");
    setPhoneLockError("");
    setPhoneLockOpen(true);
  }

  async function confirmAnnouncementPublish(event: FormEvent) {
    event.preventDefault();
    if (!user?.email || user.email.toLowerCase() !== "emmanuelpobee112@gmail.com" || !phoneLock || phoneLockBusy) return;
    setPhoneLockBusy(true);
    setPhoneLockError("");
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({ email: user.email, password: phoneLock });
      if (authError || data.user?.id !== user.id) throw new Error("Phone Lock verification failed. Check the value and try again.");
      const cleanTitle = announcementTitle.trim();
      const cleanBody = announcementBody.trim();
      if (!cleanTitle || (!cleanBody && !announcementImage)) throw new Error("Add an announcement title and either a message or an image.");
      setAnnouncementBusy(true);
      let imagePath: string | null = null;
      if (announcementImage) {
        const extension = announcementImage.type === "image/png" ? "png" : announcementImage.type === "image/webp" ? "webp" : announcementImage.type === "image/gif" ? "gif" : "jpg";
        imagePath = user.id + "/" + Date.now() + "." + extension;
        const { error: uploadError } = await supabase.storage.from("official-announcements").upload(imagePath, announcementImage, { contentType: announcementImage.type, upsert: false });
        if (uploadError) throw uploadError;
      }
      const { error } = await supabase.from("official_announcements").insert({ title: cleanTitle, body: cleanBody, image_path: imagePath, created_by: user.id });
      if (error) {
        if (imagePath) await supabase.storage.from("official-announcements").remove([imagePath]);
        throw error;
      }
      setAnnouncementTitle("");
      setAnnouncementBody("");
      setAnnouncementImage(null);
      setAnnouncementNotice("Official announcement published.");
      setPhoneLockOpen(false);
      setPhoneLock("");
    } catch (error) {
      setPhoneLockError(error instanceof Error ? error.message : "Phone Lock verification failed.");
    } finally {
      setAnnouncementBusy(false);
      setPhoneLockBusy(false);
    }
  }

  useEffect(() => {
    const applyList = (current: Creator[]) => {
      let changed = false;
      const next = current.map(person => {
        const is_online = onlineUserIds.includes(person.id);
        if (person.is_online !== is_online) changed = true;
        return person.is_online === is_online ? person : { ...person, is_online };
      });
      return changed ? next : current;
    };
    setCreators(applyList);
    setFollowList(applyList);
    setActiveCreator(current => current ? { ...current, is_online: onlineUserIds.includes(current.id) } : current);
    setProfile(current => current ? { ...current, is_online: onlineUserIds.includes(current.id) } : current);
  }, [onlineUserIds, creators.map(person => person.id).join("|"), followList.map(person => person.id).join("|"), activeCreator?.id, profile?.id]);

  useEffect(() => {
    const channel = supabase.channel("creator-video-deletions")
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "videos" }, payload => {
        const deletedId = String((payload.old as { id?: string })?.id || "");
        if (!deletedId) return;
        setVideos(current => current.filter(video => video.id !== deletedId));
        setExpandedVideo(current => current?.id === deletedId ? null : current);
        setComments(current => { const next = { ...current }; delete next[deletedId]; return next; });
        setCommentCounts(current => { const next = { ...current }; delete next[deletedId]; return next; });
        setOpenComments(current => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith(deletedId + ":"))));
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, []);

  useEffect(() => {
    if (mode !== "feed" && mode !== "profile") return;
    const refreshFeed = () => {
      if (document.visibilityState !== "visible") return;
      if (mode === "profile" || !activeCreator?.id) {
        void loadFeed();
        return;
      }
      void supabase.from("videos")
        .select("id,user_id,title,description,storage_path,thumbnail_path,mime_type,file_size,download_allowed,created_at,expires_at,profiles(id,username,display_name,bio,avatar_path,website,social_links)")
        .eq("user_id", activeCreator.id)
        .eq("status", "published")
        .eq("visibility", "public").or("expires_at.is.null,expires_at.gt." + new Date().toISOString())
        .order("created_at", { ascending: false })
        .then(({ data, error }) => {
          if (error) {
            setMessage(error.message);
            return;
          }
          setVideos((data || []).map((video: any) => ({ ...video, playbackUrl: "" })));
        });
    };
    const timer = window.setInterval(refreshFeed, 60000);
    document.addEventListener("visibilitychange", refreshFeed);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshFeed);
    };
  }, [mode, user?.id, activeCreator?.id]);

  useEffect(() => {
    const removeExpiredPosts = () => {
      const now = Date.now();
      setVideos(current => current.filter(video => !video.expires_at || new Date(video.expires_at).getTime() > now));
      setExpandedVideo(current => current && current.expires_at && new Date(current.expires_at).getTime() <= now ? null : current);
    };
    const timer = window.setInterval(removeExpiredPosts, 15000);
    document.addEventListener("visibilitychange", removeExpiredPosts);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", removeExpiredPosts);
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      return;
    }
    loadProfile();
  }, [user]);

  useEffect(() => {
    const channel = supabase
      .channel("creator-profile-updates")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles" }, payload => {
        const updated = payload.new as Creator;
        if (!updated?.id) return;
        if (updated.id === user?.id) {
          setProfile(updated);
          setEditDisplayName(updated.display_name || "");
          setEditBio(updated.bio || "");
          setEditWebsite(updated.website || "");
          setEditInstagram(updated.social_links?.instagram || "");
          setEditTikTok(updated.social_links?.tiktok || "");
          setEditYouTube(updated.social_links?.youtube || "");
          setEditLinkedIn(updated.social_links?.linkedin || "");
        }
        setActiveCreator(current => current?.id === updated.id ? { ...current, ...updated } : current);
        setCreators(current => current.map(creator => creator.id === updated.id ? { ...creator, ...updated } : creator));
        setVideos(current => current.map(video => video.user_id === updated.id
          ? { ...video, profiles: { ...(video.profiles || {}), ...updated } }
          : video));
        setComments(current => Object.fromEntries(Object.entries(current).map(([videoId, rows]) => [
          videoId,
          rows.map(comment => comment.user_id === updated.id
            ? { ...comment, profiles: { ...comment.profiles, username: updated.username, display_name: updated.display_name } }
            : comment)
        ])));
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user?.id]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const postId = params.get("post");
    const creatorName = params.get("creator");
    if (postId) {
      void loadSharedVideo(postId).catch(error => setMessage(error instanceof Error ? error.message : "This shared post could not be opened."));
    } else if (creatorName) {
      void loadSharedCreator(creatorName).catch(error => setMessage(error instanceof Error ? error.message : "This creator profile could not be opened."));
    } else {
      void loadFeed().catch(error => setMessage(error instanceof Error ? error.message : "Creator videos could not be loaded."));
    }
  }, [user]);

  useEffect(() => {
    onDownloadsCountChange?.(offlineVideos.length);
  }, [offlineVideos.length, onDownloadsCountChange]);

  useEffect(() => {
    if (mode !== "downloads") return;
    let active = true;
    readOfflineVideos()
      .then(records => { if (active) setOfflineVideos(records); })
      .catch(error => { if (active) setMessage(error instanceof Error ? error.message : "Offline library could not be opened."); });
    return () => { active = false; };
  }, [mode]);

  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase.channel("profile-username-sync-" + user.id)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles", filter: "id=eq." + user.id }, payload => {
        const updated = payload.new as Creator;
        setProfile(current => current ? { ...current, ...updated } : current);
        setEditUsername(updated.username || "");
        setActiveCreator(current => current?.id === user.id ? { ...current, ...updated } : current);
        setCreators(current => current.map(person => person.id === user.id ? { ...person, ...updated } : person));
        setFollowList(current => current.map(person => person.id === user.id ? { ...person, ...updated } : person));
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [user?.id]);

  useEffect(() => {
    const clean = username.trim().toLowerCase();
    if (authMode !== "signup" || clean.length < 3 || !/^[a-z0-9_]{3,24}$/.test(clean)) {
      setUsernameStatus(clean.length ? "invalid" : "idle");
      return;
    }
    setUsernameStatus("checking");
    const timer = window.setTimeout(async () => {
      const { data, error } = await supabase.from("profiles").select("id").eq("username", clean).maybeSingle();
      if (error) {
        setUsernameStatus("idle");
        return;
      }
      setUsernameStatus(data ? "taken" : "available");
    }, 450);
    return () => window.clearTimeout(timer);
  }, [username, authMode]);

  async function loadCreatorStats(creatorId: string) {
    const [{ count: followers }, { count: followingTotal }] = await Promise.all([
      supabase.from("creator_follows").select("follower_id", { count: "exact", head: true }).eq("creator_id", creatorId),
      supabase.from("creator_follows").select("creator_id", { count: "exact", head: true }).eq("follower_id", creatorId)
    ]);
    setFollowerCount(followers || 0);
    setFollowingCount(followingTotal || 0);
  }

  async function openFollowList(kind: "followers" | "following", creatorId: string) {
    setFollowListType(kind);
    setFollowList([]);
    const { data: relations, error: relationError } = await supabase
      .from("creator_follows")
      .select("follower_id,creator_id,created_at")
      .eq(kind === "followers" ? "creator_id" : "follower_id", creatorId)
      .order("created_at", { ascending: false });
    if (relationError) {
      setFollowListType(null);
      setMessage(relationError.message);
      return;
    }
    const profileIds = Array.from(new Set((relations || []).map((row: any) =>
      kind === "followers" ? row.follower_id : row.creator_id
    ).filter(Boolean)));
    if (!profileIds.length) {
      setFollowList([]);
      return;
    }
    const { data: profiles, error: profileError } = await supabase
      .from("profiles")
      .select("id,username,display_name,bio,avatar_path,website,social_links,is_online")
      .in("id", profileIds);
    if (profileError) {
      setFollowListType(null);
      setMessage(profileError.message);
      return;
    }
    const profileById = new Map((profiles || []).map((person: any) => [person.id, person]));
    setFollowList(profileIds.map(id => profileById.get(id)).filter(Boolean) as Creator[]);
  }

  async function loadProfile() {
    if (!user) return;
    const { data, error } = await supabase.from("profiles").select("id,username,display_name,bio,avatar_path,website,social_links,is_online,is_deactivated,is_explore_visible").eq("id", user.id).maybeSingle();
    if (error) setMessage(error.message);
    setProfile(data);
    setEditUsername(data?.username || "");
    setEditDisplayName(data?.display_name || "");
    setEditBio(data?.bio || "");
    setEditWebsite(data?.website || "");
    setEditInstagram(data?.social_links?.instagram || "");
    setEditTikTok(data?.social_links?.tiktok || "");
    setEditYouTube(data?.social_links?.youtube || "");
    setEditLinkedIn(data?.social_links?.linkedin || "");
    if (data?.id) await loadCreatorStats(data.id);
  }

  async function loadSharedVideo(videoId: string) {
    const { data, error } = await supabase.from("videos").select("id,user_id,title,description,storage_path,thumbnail_path,mime_type,edit_settings,file_size,download_allowed,created_at,expires_at,profiles(id,username,display_name,bio,avatar_path,website,social_links)").eq("id", videoId).eq("status", "published").eq("visibility", "public").or("expires_at.is.null,expires_at.gt." + new Date().toISOString()).maybeSingle();
    if (error || !data) {
      setMessage(error?.message || "This shared post is unavailable or is no longer public.");
      return;
    }
    setActiveCreator(data.profiles as Creator);
    setVideos([{ ...data, playbackUrl: "", likes: 0, liked: false } as CreatorVideo]);
    setShowAllVideos(false);
    setActivePlaybackId(null);
    setMode("feed");
      if (initialMode === "updates") setShowAllVideos(true);
    setMessage("Shared Lumen Play post");
  }

  async function loadSharedCreator(creatorName: string) {
    const { data, error } = await supabase.from("profiles").select("id,username,display_name,bio,avatar_path,website,social_links,is_online,is_deactivated,is_explore_visible").eq("username", creatorName.toLowerCase()).eq("is_deactivated", false).maybeSingle();
    if (error || !data) {
      setMessage(error?.message || "This creator profile could not be found.");
      return;
    }
    await openCreator(data as Creator);
  }

  async function loadFeed() {
    const { data, error } = await supabase.from("videos").select("id,user_id,title,description,storage_path,thumbnail_path,mime_type,edit_settings,file_size,download_allowed,created_at,expires_at,profiles(id,username,display_name,bio,avatar_path,website,social_links)").eq("status", "published").eq("visibility", "public").or("expires_at.is.null,expires_at.gt." + new Date().toISOString()).order("created_at", { ascending: false }).limit(30);
    if (error) {
      setMessage(error.message);
      return;
    }
    const videoRows = data || [];
    const statsResult = videoRows.length
      ? await supabase.rpc("get_video_feed_stats", { p_video_ids: videoRows.map((video: any) => video.id) })
      : { data: [], error: null };
    if (statsResult.error) setMessage("Offline mode: showing saved creator posts. Live post statistics need an internet connection.");
    const stats = new Map((statsResult.data || []).map((item: any) => [item.video_id, item]));
    const rows = videoRows.map((video: any) => {
      const item = stats.get(video.id) as { like_count?: number; liked_by_user?: boolean; comment_count?: number } | undefined;
      return { ...video, playbackUrl: "", likes: Number(item?.like_count || 0), liked: !!item?.liked_by_user };
    });
    setVideos(rows);
    if (user && videoRows.length) {
      const { data: viewedRows, error: viewedError } = await supabase.from("video_views").select("video_id").eq("viewer_id", user.id).in("video_id", videoRows.map((video: any) => video.id));
      if (viewedError) setMessage(viewedError.message);
      else setStatusViewedIds((viewedRows || []).map((row: any) => row.video_id));
    } else {
      setStatusViewedIds([]);
    }
    if (initialMode !== "updates") setShowAllVideos(false);
    setActivePlaybackId(null);
    setComments({});
    setCommentCounts(Object.fromEntries(videoRows.map((video: any) => {
      const item = stats.get(video.id) as { comment_count?: number } | undefined;
      return [video.id, Number(item?.comment_count || 0)];
    })));
    setOpenComments({});
  }

  async function loadComments(videoId: string) {
    const { data, count } = await supabase.from("video_comments").select("id,body,created_at,user_id,profiles(username,display_name)", { count: "exact" }).eq("video_id", videoId).order("created_at", { ascending: false }).limit(8);
    setComments(current => ({ ...current, [videoId]: data || [] }));
    setCommentCounts(current => ({ ...current, [videoId]: count || 0 }));
  }

  function toggleComments(videoId: string) {
    const opening = !openComments[videoId];
    setOpenComments(current => ({ ...current, [videoId]: opening }));
    if (opening) loadComments(videoId);
  }

  async function submitAuth(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    if (authMode === "signup") {
      const cleanUsername = username.trim().toLowerCase();
      if (!/^[a-z0-9_]{3,24}$/.test(cleanUsername)) {
        setMessage("Username must be 3–24 characters and use only letters, numbers or underscores.");
        setUsernameStatus("invalid");
        return;
      }
      if (usernameStatus === "checking" || usernameStatus === "idle") {
        setMessage("Please wait while we check your username availability.");
        return;
      }
      if (usernameStatus === "taken") {
        setMessage("That username is already taken. Choose another one.");
        return;
      }
      if (displayName.trim().length < 2) {
        setMessage("Display name must contain at least 2 characters.");
        return;
      }
      if (password.length < 8) {
        setMessage("Your password must contain at least 8 characters.");
        return;
      }
    }
    setBusy(true);
    try {
      const result = authMode === "signup"
        ? await supabase.auth.signUp({ email: email.trim(), password, options: { data: { username: username.trim().toLowerCase(), display_name: displayName.trim() } } })
        : await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (result.error) {
        const detail = result.error.message.toLowerCase();
        if (detail.includes("already registered") || detail.includes("already been registered") || detail.includes("email_exists") || detail.includes("user already exists")) {
          setMessage("This email address is already registered. Sign in with that account or use a different email.");
        } else if (detail.includes("duplicate") || detail.includes("unique") || detail.includes("username")) {
          setUsernameStatus("taken");
          setMessage("That username is already taken. Choose another one.");
        } else if (detail.includes("password")) {
          setMessage("The password was rejected. Use at least 8 characters and try again.");
        } else {
          setMessage(result.error.message);
        }
        return;
      }
      if (authMode === "signup" && !result.data.session) {
        showAutoDismissMessage("Your account request was accepted. Follow the email instructions if confirmation is required.");
      } else {
        const { data: accountState, error: accountStateError } = await supabase.from("profiles").select("is_deactivated").eq("id", result.data.user.id).maybeSingle();
        if (accountStateError) throw accountStateError;
        showAutoDismissMessage(accountState?.is_deactivated ? "You're signed in. Your creator account is deactivated and hidden until you reactivate it from My profile." : "You're signed in.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We could not complete this request. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await removeCurrentDevicePushSubscription();
    await supabase.auth.signOut({ scope: "local" });
    showAutoDismissMessage("You have signed out.");
  }

  async function loadCreators(term = "") {
    if (!navigator.onLine) { setExploreLoading(false); return; }
    setExploreLoading(true);
    setMessage("");
    try {
      const columns = "id,username,display_name,bio,avatar_path,website,social_links,is_online,is_deactivated,is_explore_visible";
      let people: Creator[] = [];
      if (term.trim()) {
        const cleanTerm = term.trim().replace(/^@/, "");
        const pattern = "%" + cleanTerm + "%";
        const [usernameResult, nameResult] = await Promise.all([
          supabase.from("profiles").select(columns).eq("is_deactivated", false).ilike("username", pattern).limit(100),
          supabase.from("profiles").select(columns).eq("is_deactivated", false).ilike("display_name", pattern).limit(100)
        ]);
        if (usernameResult.error) throw usernameResult.error;
        if (nameResult.error) throw nameResult.error;
        const unique = new Map<string, Creator>();
        for (const person of [...(usernameResult.data || []), ...(nameResult.data || [])]) unique.set(person.id, person as Creator);
        people = Array.from(unique.values());
      } else {
        const { data, error } = await supabase.from("profiles").select(columns).eq("is_deactivated", false).eq("is_explore_visible", true).limit(100);
        if (error) throw error;
        people = (data || []) as Creator[];
      }
      setCreators(people.filter(person => person.id !== user?.id));
    } catch (error) {
      if (navigator.onLine) setMessage(error instanceof Error ? error.message : "Creators could not be loaded. Check your connection and try again.");
    } finally {
      setExploreLoading(false);
    }
  }

  useEffect(() => {
    const offline = () => { setIsOnline(false); setExploreLoading(false); };
    const online = () => { setIsOnline(true); if (mode === "creators") void loadCreators(search); };
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    return () => { window.removeEventListener("offline", offline); window.removeEventListener("online", online); };
  }, [mode, search]);

  async function loadAdminGroupCreators(term = "") {
    if (user?.email?.toLowerCase() !== "emmanuelpobee112@gmail.com") return;
    setExploreLoading(true);
    try {
      const columns = "id,username,display_name,bio,avatar_path,website,social_links,is_online,is_deactivated,is_explore_visible";
      const people: Creator[] = [];
      const clean = term.trim().replace(/^@/, "");
      if (clean) {
        const pattern = "%" + clean + "%";
        const [names, handles] = await Promise.all([
          supabase.from("profiles").select(columns).eq("is_deactivated", false).ilike("display_name", pattern).limit(500),
          supabase.from("profiles").select(columns).eq("is_deactivated", false).ilike("username", pattern).limit(500)
        ]);
        if (names.error) throw names.error;
        if (handles.error) throw handles.error;
        const unique = new Map<string, Creator>();
        [...(names.data || []), ...(handles.data || [])].forEach(person => unique.set(person.id, person as Creator));
        people.push(...unique.values());
      } else {
        let start = 0;
        let keepLoading = true;
        while (keepLoading) {
          const { data, error } = await supabase.from("profiles").select(columns).eq("is_deactivated", false).order("display_name").range(start, start + 999);
          if (error) throw error;
          const batch = (data || []) as Creator[];
          people.push(...batch);
          keepLoading = batch.length === 1000;
          start += 1000;
        }
      }
      setGroupAdminCreators(people.filter(person => person.id !== user?.id));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The creator directory could not be loaded.");
    } finally {
      setExploreLoading(false);
    }
  }

  async function loadAdminGroups() {
    if (user?.email?.toLowerCase() !== "emmanuelpobee112@gmail.com" || !user.id) return;
    const { data, error } = await supabase.from("creator_groups").select("id,name,created_at").eq("admin_id", user.id).order("created_at", { ascending: false });
    if (error) {
      setMessage(error.message);
      return;
    }
    const groups = await Promise.all((data || []).map(async group => {
      const count = await supabase.from("creator_group_members").select("id", { count: "exact", head: true }).eq("group_id", group.id).eq("is_active", true);
      return { ...group, memberCount: count.count || 0 };
    }));
    setAdminGroups(groups);
  }

  async function loadAdminReports() {
    if (user?.email?.toLowerCase() !== "emmanuelpobee112@gmail.com") return;
    setAdminReportsLoading(true);
    setAdminReportsError("");
    try {
      const { data, error } = await supabase.from("lumen_group_reports").select("id,group_id,reporter_id,message_id,reason,status,created_at,group:lumen_groups(name),reported_message:lumen_group_messages(body,attachment_name,sender_id,created_at)").order("created_at", { ascending: false });
      if (error) throw error;
      const userIds = Array.from(new Set((data || []).flatMap((report: any) => [report.reporter_id, report.reported_message?.sender_id]).filter(Boolean)));
      const profilesResult = userIds.length ? await supabase.from("profiles").select("id,username,display_name,avatar_path").in("id", userIds) : { data: [], error: null };
      if (profilesResult.error) throw profilesResult.error;
      const profileMap = new Map((profilesResult.data || []).map((person: any) => [person.id, person]));
      setAdminReports((data || []).map((report: any) => ({ ...report, reporter: profileMap.get(report.reporter_id) || null, messageAuthor: profileMap.get(report.reported_message?.sender_id) || null })));
    } catch (error) {
      setAdminReportsError(error instanceof Error ? error.message : "Community group reports could not be loaded.");
    } finally {
      setAdminReportsLoading(false);
    }
  }

  function requestAdminAccountDeletion(person: Creator) {
    setAdminDeleteTarget(person);
    setAdminDeletePassword("");
    setAdminDeleteError("");
  }

  async function confirmAdminAccountDeletion(event: FormEvent) {
    event.preventDefault();
    if (!adminDeleteTarget || !user?.id || user.email?.toLowerCase() !== "emmanuelpobee112@gmail.com" || !adminDeletePassword || adminDeleteBusy) return;
    setAdminDeleteBusy(true);
    setAdminDeleteError("");
    try {
      const { data: verified, error: verifyError } = await supabase.auth.signInWithPassword({ email: user.email, password: adminDeletePassword });
      if (verifyError || verified.user?.id !== user.id) throw new Error("Administrator password verification failed.");
      const { error } = await supabase.functions.invoke("admin-delete-account", { body: { target_user_id: adminDeleteTarget.id, admin_password: adminDeletePassword, confirmation: "DELETE" } });
      if (error) throw error;
      setGroupAdminCreators(current => current.filter(person => person.id !== adminDeleteTarget.id));
      setSelectedGroupCreatorIds(current => current.filter(id => id !== adminDeleteTarget.id));
      setMessage("The account @" + adminDeleteTarget.username + " and its associated Lumen Play cloud data have been permanently deleted.");
      setAdminDeleteTarget(null);
      setAdminDeletePassword("");
    } catch (error) {
      setAdminDeleteError(error instanceof Error ? error.message : "The account could not be deleted.");
    } finally {
      setAdminDeleteBusy(false);
    }
  }

  async function createCreatorGroup(event: FormEvent) {
    event.preventDefault();
    if (user?.email?.toLowerCase() !== "emmanuelpobee112@gmail.com" || !user.id || !newGroupName.trim() || !selectedGroupCreatorIds.length || groupAdminBusy) return;
    setGroupAdminBusy(true);
    setMessage("");
    try {
      const { data: group, error: groupError } = await supabase.from("creator_groups").insert({ name: newGroupName.trim(), admin_id: user.id }).select("id,name,created_at").single();
      if (groupError || !group) throw groupError || new Error("The group could not be created.");
      const memberRows = [user.id, ...selectedGroupCreatorIds].map(userId => ({ group_id: group.id, user_id: userId, added_by: user.id }));
      const { error: membersError } = await supabase.from("creator_group_members").insert(memberRows);
      if (membersError) throw membersError;
      const notifications = selectedGroupCreatorIds.map(recipientId => ({ group_id: group.id, recipient_id: recipientId, actor_id: user.id, notification_type: "added_to_group" }));
      const { error: notificationError } = await supabase.from("creator_group_notifications").insert(notifications);
      setNewGroupName("");
      setSelectedGroupCreatorIds([]);
      setMessage(notificationError ? "Group created and members added. Some notifications could not be sent." : "Group created. Selected creators have been added and notified.");
      await loadAdminGroups();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The creator group could not be created.");
    } finally {
      setGroupAdminBusy(false);
    }
  }

  async function searchAdminGroupCreators(event: FormEvent) {
    event.preventDefault();
    await loadAdminGroupCreators(groupAdminSearch);
  }

  async function searchCreators(event: FormEvent) {
    event.preventDefault();
    await loadCreators(search.trim());
  }

  async function openCreator(creator: Creator) {
    setActiveCreator(creator);
    setFollowing(false);
    setFollowsYou(false);
    await loadCreatorStats(creator.id);
    if (user && creator.id !== user.id) {
      const [{ data: follow }, { data: followsCurrentUser }] = await Promise.all([
        supabase.from("creator_follows").select("follower_id").eq("follower_id", user.id).eq("creator_id", creator.id).maybeSingle(),
        supabase.from("creator_follows").select("follower_id").eq("follower_id", creator.id).eq("creator_id", user.id).maybeSingle()
      ]);
      setFollowing(!!follow);
      setFollowsYou(!!followsCurrentUser);
    }
    const { data, error } = await supabase.from("videos").select("id,user_id,title,description,storage_path,thumbnail_path,mime_type,file_size,download_allowed,created_at,expires_at,profiles(id,username,display_name,bio,avatar_path,website,social_links)").eq("user_id", creator.id).eq("status", "published").eq("visibility", "public").or("expires_at.is.null,expires_at.gt." + new Date().toISOString()).order("created_at", { ascending: false });
    if (error) setMessage(error.message);
    const rows = (data || []).map((video: any) => ({ ...video, playbackUrl: "" }));
    setVideos(rows);
    setShowAllVideos(false);
    setActivePlaybackId(null);
    setMode("feed");
      if (initialMode === "updates") setShowAllVideos(true);
  }

  async function toggleFollow() {
    if (!user || !activeCreator) return setMessage("Sign in to follow creators.");
    if (user.id === activeCreator.id) {
      setFollowing(false);
      setFollowsYou(false);
      return setMessage("You cannot follow your own account.");
    }
    if (following) {
      const { data, error } = await supabase
        .from("creator_follows")
        .delete()
        .eq("follower_id", user.id)
        .eq("creator_id", activeCreator.id)
        .select("follower_id");
      if (error) return setMessage(error.message);
      if ((data || []).length) setFollowerCount(current => Math.max(0, current - 1));
      setFollowing(false);
    } else {
      const { data, error } = await supabase
        .from("creator_follows")
        .upsert(
          { follower_id: user.id, creator_id: activeCreator.id },
          { onConflict: "follower_id,creator_id", ignoreDuplicates: true }
        )
        .select("follower_id");
      if (error) return setMessage(error.message);
      const created = (data || []).length > 0;
      setFollowing(true);
      if (created) {
        setFollowerCount(current => current + 1);
        const notification = await supabase.from("creator_notifications").insert({ recipient_id: activeCreator.id, actor_id: user.id, notification_type: "follow" });
        if (notification.error) setMessage("You followed this creator, but the follow notification could not be sent.");
      }
    }
  }

  function openDeactivationDialog() {
    setDeactivationPassword("");
    setDeactivationError("");
    setDeactivationOpen(true);
  }

  async function confirmAccountDeactivation(event: FormEvent) {
    event.preventDefault();
    if (!user?.email || !deactivationPassword || deactivationBusy) return;
    setDeactivationBusy(true);
    setDeactivationError("");
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({ email: user.email, password: deactivationPassword });
      if (authError || data.user?.id !== user.id) throw new Error("Password verification failed. Check your password and try again.");
      const { data: updated, error } = await supabase.from("profiles").update({ is_deactivated: true, is_online: false }).eq("id", user.id).select("id,username,display_name,bio,avatar_path,website,social_links,is_online,is_deactivated,is_explore_visible").single();
      if (error) throw error;
      setProfile(updated as Creator);
      setCreators(current => current.filter(person => person.id !== user.id));
      setActiveCreator(current => current?.id === user.id ? null : current);
      setDeactivationOpen(false);
      setDeactivationPassword("");
      setMessage("Your account is deactivated. Your videos, messages, followers and profile data are preserved. Sign in anytime and reactivate from My profile.");
    } catch (error) {
      setDeactivationError(error instanceof Error ? error.message : "Your account could not be deactivated. Please try again.");
    } finally {
      setDeactivationBusy(false);
    }
  }

  function openExploreVisibilityDialog() {
    setExploreVisibilityPassword("");
    setExploreVisibilityError("");
    setExploreVisibilityOpen(true);
  }

  async function confirmExploreVisibilityChange(event: FormEvent) {
    event.preventDefault();
    if (!user?.email || !user.id || !exploreVisibilityPassword || exploreVisibilityBusy) return;
    setExploreVisibilityBusy(true);
    setExploreVisibilityError("");
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({ email: user.email, password: exploreVisibilityPassword });
      if (authError || data.user?.id !== user.id) throw new Error("Password verification failed. Check your password and try again.");
      const { data: updated, error } = await supabase.from("profiles").update({ is_explore_visible: false }).eq("id", user.id).select("id,username,display_name,bio,avatar_path,website,social_links,is_online,is_deactivated,is_explore_visible").single();
      if (error) throw error;
      setProfile(updated as Creator);
      setCreators(current => current.filter(person => person.id !== user.id));
      setExploreVisibilityOpen(false);
      setExploreVisibilityPassword("");
      setMessage("Your profile is now hidden from Explore. People can still find you by searching your username.");
    } catch (error) {
      setExploreVisibilityError(error instanceof Error ? error.message : "Your Explore visibility could not be changed.");
    } finally {
      setExploreVisibilityBusy(false);
    }
  }

  async function enableExploreVisibility() {
    if (!user?.id || exploreVisibilityBusy) return;
    setExploreVisibilityBusy(true);
    setMessage("");
    try {
      const { data, error } = await supabase.from("profiles").update({ is_explore_visible: true }).eq("id", user.id).select("id,username,display_name,bio,avatar_path,website,social_links,is_online,is_deactivated,is_explore_visible").single();
      if (error) throw error;
      setProfile(data as Creator);
      setMessage("Your profile is visible in Explore again.");
      if (mode === "creators" && !search.trim()) await loadCreators();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Your Explore visibility could not be enabled.");
    } finally {
      setExploreVisibilityBusy(false);
    }
  }

  function openDeleteAccountDialog() {
    setDeleteAccountPassword("");
    setDeleteAccountError("");
    setDeleteAccountOpen(true);
  }

  async function confirmPermanentAccountDeletion(event: FormEvent) {
    event.preventDefault();
    if (!user?.id || !user.email || !deleteAccountPassword || deleteAccountBusy) return;
    setDeleteAccountBusy(true);
    setDeleteAccountError("");
    try {
      const { error } = await supabase.functions.invoke("delete-account", { body: { password: deleteAccountPassword } });
      if (error) throw error;
      localStorage.removeItem("lumen-play-saved-v1");
      localStorage.removeItem("lumen-play-history-v1");
      try {
        const db = await openOfflineDatabase();
        await new Promise<void>((resolve, reject) => {
          const request = db.transaction("videos", "readwrite").objectStore("videos").clear();
          request.onsuccess = () => resolve();
          request.onerror = () => reject(request.error || new Error("Offline files could not be cleared."));
        });
      } catch {}
      await supabase.auth.signOut({ scope: "local" });
      window.location.reload();
    } catch (error) {
      setDeleteAccountError(error instanceof Error ? error.message : "Your account could not be deleted. Please try again.");
      setDeleteAccountBusy(false);
    }
  }

  async function reactivateAccount() {
    if (!user?.id || deactivationBusy) return;
    setDeactivationBusy(true);
    setMessage("");
    try {
      const { data, error } = await supabase.from("profiles").update({ is_deactivated: false }).eq("id", user.id).select("id,username,display_name,bio,avatar_path,website,social_links,is_online,is_deactivated,is_explore_visible").single();
      if (error) throw error;
      setProfile(data as Creator);
      setMessage("Your creator account is active again and visible in Explore and searches.");
      if (mode === "creators") await loadCreators(search);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Your account could not be reactivated. Please try again.");
    } finally {
      setDeactivationBusy(false);
    }
  }

  async function installApp() {
    if (appInstalled) {
      setMessage("Lumen Play is already installed on this device.");
      return;
    }
    const promptEvent = installPrompt;
    if (promptEvent && typeof promptEvent.prompt === "function") {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      onInstallPromptConsumed?.();
      if (choice?.outcome === "accepted") setMessage("Lumen Play installation was accepted. Follow your browser prompt to finish.");
      else setMessage("Installation was cancelled. You can install Lumen Play anytime from this button.");
      return;
    }
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (isIOS) {
      setInstallGuideOpen(true);
      return;
    }
    const isChrome = /chrome|crios/i.test(navigator.userAgent) && !/edg|opr/i.test(navigator.userAgent);
    setMessage(isChrome
        ? "To install Lumen Play, open your browser menu and choose Install app or Add to Home screen."
        : "To install Lumen Play, open this page in Chrome or your browser’s menu and choose Install app or Add to Home screen.");
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    setBusy(true);
    setMessage("");
    const cleanUsername = editUsername.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(cleanUsername)) {
      setMessage("Username must be 3–24 characters and use only letters, numbers or underscores.");
      setBusy(false);
      return;
    }
    if (editDisplayName.trim().length < 2) {
      setMessage("Display name must contain at least 2 characters.");
      setBusy(false);
      return;
    }
    const socialLinks = { instagram: getSocialUrl(editInstagram, "instagram"), tiktok: getSocialUrl(editTikTok, "tiktok"), youtube: getSocialUrl(editYouTube, "youtube"), linkedin: getSocialUrl(editLinkedIn, "linkedin") };
    try {
      if (cleanUsername !== profile?.username) {
        const { data: existing, error: lookupError } = await supabase.from("profiles").select("id").eq("username", cleanUsername).neq("id", user.id).maybeSingle();
        if (lookupError) throw lookupError;
        if (existing) throw new Error("That username is already taken. Choose another one.");
      }
      const { data, error } = await supabase.from("profiles").update({ username: cleanUsername, display_name: editDisplayName.trim(), bio: editBio.trim(), website: editWebsite.trim() || null, social_links: socialLinks }).eq("id", user.id).select("id,username,display_name,bio,avatar_path,website,social_links,is_online,is_deactivated,is_explore_visible").single();
      if (error) {
        if (error.code === "23505") throw new Error("That username is already taken. Choose another one.");
        throw error;
      }
      setProfile(data as Creator);
      setEditUsername(data.username);
      setActiveCreator(current => current?.id === user.id ? { ...current, ...data } : current);
      setCreators(current => current.map(person => person.id === user.id ? { ...person, ...data } : person));
      setFollowList(current => current.map(person => person.id === user.id ? { ...person, ...data } : person));
      setMessage("Your username and creator profile have been updated across your account.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Your creator profile could not be updated.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadAvatar(file: File) {
    if (!user) return setMessage("Sign in to upload a profile photo.");
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) return setMessage("Choose a JPG, PNG, WebP or GIF image.");
    if (file.size > 5 * 1024 * 1024) return setMessage("Profile photos must be 5 MB or smaller.");
    setBusy(true);
    try {
      const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
      const path = user.id + "/" + crypto.randomUUID() + "." + extension;
      const { error: uploadError } = await supabase.storage.from(avatarBucket).upload(path, file, { contentType: file.type, cacheControl: "3600", upsert: false });
      if (uploadError) throw uploadError;
      const { data, error } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", user.id).select("id,username,display_name,bio,avatar_path,website,social_links").single();
      if (error) {
        await supabase.storage.from(avatarBucket).remove([path]);
        throw error;
      }
      setProfile(data as Creator);
      setActiveCreator(current => current?.id === user.id ? { ...current, ...data } as Creator : current);
      showAutoDismissMessage("Your profile photo has been updated on your account.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Profile photo upload failed.");
    } finally {
      setBusy(false);
    }
  }

  async function copyProfileLink(creator: Creator) {
    const url = window.location.origin + window.location.pathname + "?creator=" + encodeURIComponent(creator.username);
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Your public profile link has been copied.");
    } catch {
      setMessage(url);
    }
  }

  async function toggleLike(video: CreatorVideo) {
    if (!user) {
      setMessage("Sign in to like videos.");
      return;
    }
    if (likeRequests.current.has(video.id)) return;
    likeRequests.current.add(video.id);
    try {
      if (video.liked) {
        const { data, error } = await supabase
          .from("video_likes")
          .delete()
          .eq("video_id", video.id)
          .eq("user_id", user.id)
          .select("id");
        if (error) throw error;
        const removed = (data || []).length > 0;
        setVideos(current => current.map(item => item.id === video.id
          ? { ...item, liked: false, likes: Math.max(0, (item.likes || 0) - (removed ? 1 : 0)) }
          : item));
        setStatusPlaylist(current => current.map(item => item.id === video.id
          ? { ...item, liked: false, likes: Math.max(0, (item.likes || 0) - (removed ? 1 : 0)) }
          : item));
      } else {
        const { data, error } = await supabase
          .from("video_likes")
          .upsert(
            { video_id: video.id, user_id: user.id },
            { onConflict: "video_id,user_id", ignoreDuplicates: true }
          )
          .select("id");
        if (error) throw error;
        const inserted = (data || []).length > 0;
        setVideos(current => current.map(item => item.id === video.id
          ? { ...item, liked: true, likes: (item.likes || 0) + (inserted ? 1 : 0) }
          : item));
        setStatusPlaylist(current => current.map(item => item.id === video.id
          ? { ...item, liked: true, likes: (item.likes || 0) + (inserted ? 1 : 0) }
          : item));
      }
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update your like. Please try again.");
    } finally {
      likeRequests.current.delete(video.id);
    }
  }

  async function deletePost(video: CreatorVideo, confirmed = false) {
    if (!user || video.user_id !== user.id || busy) return;
    if (!confirmed) {
      setPostDeleteTarget(video);
      return;
    }
    setPostDeleteTarget(null);
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.from("videos").delete().eq("id", video.id).eq("user_id", user.id);
      if (error) throw error;
      setVideos(current => current.filter(item => item.id !== video.id));
      setExpandedVideo(current => current?.id === video.id ? null : current);
      setComments(current => { const next = { ...current }; delete next[video.id]; return next; });
      setCommentCounts(current => { const next = { ...current }; delete next[video.id]; return next; });
      setOpenComments(current => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith(video.id + ":"))));
      const storageBucket = video.mime_type.startsWith("video/") ? bucket : postAssetsBucket;
      const { error: storageError } = await supabase.storage.from(storageBucket).remove([video.storage_path]);
      setMessage(storageError ? "The post was deleted for everyone. Its video file could not be removed from storage." : "Your post has been deleted for everyone.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The post could not be deleted.");
    } finally {
      setBusy(false);
    }
  }

  async function addComment(videoId: string) {
    if (!user) {
      setMessage("Sign in to comment.");
      return;
    }
    const body = (commentDrafts[videoId] || "").trim();
    if (!body) return;
    const { error } = await supabase.from("video_comments").insert({ video_id: videoId, user_id: user.id, body });
    if (error) setMessage(error.message);
    else {
      setCommentDrafts(current => ({ ...current, [videoId]: "" }));
      loadComments(videoId);
    }
  }

  async function openCamera() {
    setStudioError("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setStudioError("Live recording is not supported in this browser. Try the latest Chrome browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: true });
      setCameraStream(stream);
      if (cameraVideoRef.current) {
        cameraVideoRef.current.srcObject = stream;
        await cameraVideoRef.current.play();
      }
    } catch (error) {
      setStudioError(error instanceof Error ? error.message : "Camera access was not granted. Check your browser permissions.");
    }
  }

  function stopCamera() {
    cameraStream?.getTracks().forEach(track => track.stop());
    setCameraStream(null);
    setRecording(false);
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    recordingTimerRef.current = null;
  }

  function startRecording() {
    if (!cameraStream || recording) return;
    const mimeType = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find(type => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(cameraStream, mimeType ? { mimeType } : undefined);
    recorderChunksRef.current = [];
    recorder.ondataavailable = event => { if (event.data.size) recorderChunksRef.current.push(event.data); };
    recorder.onstop = () => {
      const blob = new Blob(recorderChunksRef.current, { type: recorder.mimeType || "video/webm" });
      const recorded = new File([blob], "lumen-play-recording-" + Date.now() + ".webm", { type: "video/webm" });
      setFile(recorded);
      setStudioCaption("");
      setStudioText("");
      setStudioError("");
      stopCamera();
    };
    recorderRef.current = recorder;
    recorder.start(500);
    setRecording(true);
    setRecordingSeconds(0);
    recordingTimerRef.current = setInterval(() => setRecordingSeconds(value => {
      if (value >= 179) {
        recorderRef.current?.stop();
        return 180;
      }
      return value + 1;
    }), 1000);
  }

  function stopRecording() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  function clearStudioFile() {
    setFile(null);
    setMusicFile(null);
    setStudioCaption("");
    setStudioText("");
    setStudioSticker("");
    setStudioFilter("none");
    if (editorUrlRef.current) URL.revokeObjectURL(editorUrlRef.current);
    editorUrlRef.current = "";
  }


  async function downloadStudioVideo() {
    if (!file || studioRendering) return;
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name || "lumen-play-original-video";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (studioCaption.trim() || studioText.trim() || studioSticker || studioFilter !== "none") {
      setStudioError("Your visual edits are saved with the post and shown in Lumen Play. This download preserves the original video and audio.");
    }
  }

  useEffect(() => {
    if (!cameraStream || !cameraVideoRef.current) return;
    cameraVideoRef.current.srcObject = cameraStream;
    void cameraVideoRef.current.play().catch(() => undefined);
  }, [cameraStream]);

  useEffect(() => {
    if (!postAssetFile || !postAssetFile.type.startsWith("image/")) {
      setPostAssetPreviewUrl("");
      return;
    }
    const url = URL.createObjectURL(postAssetFile);
    setPostAssetPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [postAssetFile]);

  useEffect(() => {
    if (!file) {
      setStudioPreviewUrl("");
      return;
    }
    const url = URL.createObjectURL(file);
    editorUrlRef.current = url;
    setStudioPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => () => {
    cameraStream?.getTracks().forEach(track => track.stop());
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    if (editorUrlRef.current) URL.revokeObjectURL(editorUrlRef.current);
  }, [cameraStream]);

  async function publishVideo(event: FormEvent) {
    event.preventDefault();
    if (!user) return setMessage("Sign in before uploading.");
    if (!file) return setMessage("Choose a video file first.");
    if (!/^video\/(mp4|webm|quicktime)(;|$)/i.test(file.type)) return setMessage("Choose an MP4, WebM or MOV video.");
    if (file.size > 200 * 1024 * 1024) return setMessage("This file is larger than the 200 MB upload limit.");
    if (!title.trim()) return setMessage("Add a title for your video.");
    if (!navigator.onLine) return setMessage("Connect to the internet to publish a status.");
    setBusy(true);
    setMessage("");
    setUploadProgress(0);
    setPublishStage("Getting your post ready…");
    try {
      if (musicFile) throw new Error("Adding a separate music track is temporarily unavailable while we protect the original video's audio from duplication and sync problems. Remove the music track and publish with the original sound.");
      const uploadFile = file;
      setPublishStage("Uploading your original video and edit settings…");
      const path = user.id + "/" + crypto.randomUUID() + "-" + uploadFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) throw new Error("Your session expired. Sign in again.");
      await uploadWithProgress(uploadFile, path, sessionData.session.access_token, setUploadProgress);
      setPublishStage("Finishing your post…");
      const { error } = await supabase.from("videos").insert({
        user_id: user.id,
        title: title.trim(),
        description: description.trim(),
        storage_path: path,
        mime_type: (uploadFile.type || "video/mp4").split(";")[0].trim().toLowerCase(),
        file_size: uploadFile.size,
        edit_settings: {
          caption: studioCaption.trim(),
          text: studioText.trim(),
          sticker: studioSticker,
          filter: studioFilter
        },
        download_allowed: downloadAllowed,
        visibility: "public",
        status: "published"
      });
      if (error) {
        await supabase.storage.from(bucket).remove([path]);
        throw error;
      }
      setTitle("");
      setDescription("");
      setFile(null);
      setMusicFile(null);
      setStudioCaption("");
      setStudioText("");
      setStudioFilter("none");
      setDownloadAllowed(false);
      setUploadProgress(100);
      setMessage("Your video is now published.");
      await loadFeed();
      setMode("feed");
      if (initialMode === "updates") setShowAllVideos(true);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The upload could not be completed.");
    } finally {
      setBusy(false);
      setPublishStage("");
    }
  }

  async function publishOtherPost(event: FormEvent) {
    event.preventDefault();
    if (!user) return setMessage("Sign in before publishing.");
    if (!navigator.onLine) return setMessage("Connect to the internet to publish a post.");
    const postType = postComposerMode;
    if (postType === "text" && !postText.trim()) return setMessage("Write something before publishing.");
    if ((postType === "image" || postType === "file") && !postAssetFile) return setMessage("Choose a file first.");
    if (postAssetFile && postAssetFile.size > 50 * 1024 * 1024) return setMessage("This file is larger than the 50 MB limit.");
    const allowedFileTypes = new Set([
      "application/pdf", "text/plain", "text/csv", "application/rtf", "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-powerpoint", "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "application/vnd.oasis.opendocument.text", "application/vnd.oasis.opendocument.spreadsheet",
      "application/vnd.oasis.opendocument.presentation", "application/zip"
    ]);
    if (postType === "image" && postAssetFile && !postAssetFile.type.startsWith("image/")) return setMessage("Choose an image file.");
    if (postType === "file" && postAssetFile && !allowedFileTypes.has(postAssetFile.type.split(";")[0].toLowerCase())) return setMessage("Choose a supported document, text, spreadsheet, presentation or ZIP file.");
    setBusy(true);
    setMessage("");
    setUploadProgress(0);
    setPublishStage("Preparing your post…");
    let uploadedPath = "";
    try {
      const uploadFile = postType === "text"
        ? new File([postText.trim()], "lumen-play-text-post.txt", { type: "text/plain" })
        : postAssetFile as File;
      const safeName = uploadFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      uploadedPath = user.id + "/" + crypto.randomUUID() + "-" + safeName;
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) throw new Error("Your session expired. Sign in again.");
      setPublishStage("Uploading your post…");
      await uploadWithProgress(uploadFile, uploadedPath, sessionData.session.access_token, setUploadProgress, postAssetsBucket);
      setPublishStage("Publishing your post…");
      const descriptionValue = postType === "text" ? postText.trim() : postCaption.trim();
      const titleValue = postType === "text" ? "Text post" : postCaption.trim().slice(0, 140) || uploadFile.name.slice(0, 140);
      const { error } = await supabase.from("videos").insert({
        user_id: user.id,
        title: titleValue,
        description: descriptionValue,
        storage_path: uploadedPath,
        mime_type: uploadFile.type.split(";")[0].trim().toLowerCase() || "application/octet-stream",
        file_size: uploadFile.size,
        edit_settings: { post_type: postType, file_name: uploadFile.name },
        download_allowed: downloadAllowed,
        visibility: "public",
        status: "published"
      });
      if (error) throw error;
      setPostAssetFile(null);
      setPostText("");
      setPostCaption("");
      setDownloadAllowed(false);
      setUploadProgress(100);
      setMessage("Your post is now published.");
      await loadFeed();
      setMode("feed");
      if (initialMode === "updates") setShowAllVideos(true);
      setPostComposerMode("video");
    } catch (error) {
      if (uploadedPath) await supabase.storage.from(postAssetsBucket).remove([uploadedPath]);
      setMessage(error instanceof Error ? error.message : "Your post could not be published.");
    } finally {
      setBusy(false);
      setPublishStage("");
    }
  }

  async function downloadVideo(video: CreatorVideo) {
    if (!video.download_allowed) return setMessage("The creator has not enabled downloads for this video.");
    setBusy(true);
    setUploadProgress(0);
    setMessage("Preparing offline video...");
    try {
      const { data, error } = await supabase.storage.from(bucket).createSignedUrl(video.storage_path, 300);
      if (error || !data?.signedUrl) throw error || new Error("Download link could not be created.");
      const blob = await downloadBlobWithProgress(data.signedUrl, setUploadProgress);
      await writeOfflineVideo({
        id: video.id,
        title: video.title,
        creator: video.profiles?.username || "creator",
        mime_type: video.mime_type,
        downloaded_at: new Date().toISOString(),
        blob
      });
      setOfflineVideos(await readOfflineVideos());
      setMessage("Saved for offline playback on this device.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The video could not be saved offline.");
    } finally {
      setBusy(false);
    }
  }

  function playOffline(video: OfflineVideo) {
    if (offlineUrl) URL.revokeObjectURL(offlineUrl);
    const url = URL.createObjectURL(video.blob);
    setOfflineUrl(url);
    setOfflineTitle(video.title);
  }

  async function deleteOffline(id: string) {
    await removeOfflineVideo(id);
    setOfflineVideos(await readOfflineVideos());
    if (offlineVideos.some(video => video.id === id) && offlineUrl) {
      URL.revokeObjectURL(offlineUrl);
      setOfflineUrl("");
      setOfflineTitle("");
    }
  }

  async function shareVideo(video: CreatorVideo) {
    const url = window.location.origin + window.location.pathname + "?post=" + encodeURIComponent(video.id);
    const shareData = { title: video.title, text: "Watch " + video.title + " on Lumen Play", url };
    try {
      if (navigator.share) await navigator.share(shareData);
      else {
        await navigator.clipboard.writeText(url);
        setMessage("A permanent post link has been copied.");
      }
    } catch {
      try {
        await navigator.clipboard.writeText(url);
        setMessage("A permanent post link has been copied.");
      } catch {
        setMessage(url);
      }
    }
  }

  async function toggleCreatorVideoRail() {
    if (showAllVideos) {
      setStatusViewerOpen(false);
      setStatusActivityVideo(null);
      setShowAllVideos(false);
      return;
    }
    const videosWithThumbnails = await Promise.all(visibleVideos.map(async video => {
      if (!video.thumbnail_path || video.thumbnailUrl) return video;
      const { data } = await supabase.storage.from(bucket).createSignedUrl(video.thumbnail_path, 3600);
      return { ...video, thumbnailUrl: data?.signedUrl || "" };
    }));
    setVideos(current => current.map(video => videosWithThumbnails.find(item => item.id === video.id) || video));
    const ownIds = videos.filter(video => video.user_id === user?.id).map(video => video.id);
    if (user && ownIds.length) {
      const { data: viewRows } = await supabase.from("video_views").select("video_id").in("video_id", ownIds);
      const counts = (viewRows || []).reduce((result: Record<string, number>, row: any) => {
        result[row.video_id] = (result[row.video_id] || 0) + 1;
        return result;
      }, {});
      setStatusViewCounts(current => ({ ...current, ...counts }));
    }
    setShowAllVideos(true);
  }

  async function markCreatorStatusesSeen(creatorId: string, videoIds: string[], viewerId = user?.id) {
    if (!viewerId || viewerId === creatorId || !videoIds.length) return;
    const uniqueIds = Array.from(new Set(videoIds));
    setStatusViewedIds(current => Array.from(new Set([...current, ...uniqueIds])));
    const { error } = await supabase.from("video_views").upsert(
      uniqueIds.map(videoId => ({ video_id: videoId, viewer_id: viewerId })),
      { onConflict: "video_id,viewer_id", ignoreDuplicates: true }
    );
    if (error) setMessage(error.message);
  }

  async function recordStatusView(video: CreatorVideo) {
    const { data: authResult, error: authError } = await supabase.auth.getUser();
    const viewerId = authResult.user?.id;
    if (authError || !viewerId || viewerId === video.user_id) return;
    await markCreatorStatusesSeen(video.user_id, [video.id], viewerId);
  }

  async function openStatus(creatorId: string) {
    const knownVideoIds = videos.filter(video => video.user_id === creatorId).map(video => video.id);
    void markCreatorStatusesSeen(creatorId, knownVideoIds);
    const cachedRows = videos.filter(video => video.user_id === creatorId);
    const statusResult = navigator.onLine
      ? await supabase.from("videos").select("id,user_id,title,description,storage_path,thumbnail_path,mime_type,edit_settings,file_size,download_allowed,created_at,expires_at,profiles(id,username,display_name,bio,avatar_path,website,social_links)").eq("user_id", creatorId).eq("status", "published").eq("visibility", "public").or("expires_at.is.null,expires_at.gt." + new Date().toISOString()).order("created_at", { ascending: false })
      : { data: cachedRows, error: null };
    if (statusResult.error && !cachedRows.length) {
      setMessage(statusResult.error.message);
      return;
    }
    const rows = (statusResult.data?.length ? statusResult.data : cachedRows) || [];
    if (!rows.length) return;
    void markCreatorStatusesSeen(creatorId, rows.map((video: any) => video.id));
    const statsResult = await supabase.rpc("get_video_feed_stats", { p_video_ids: rows.map((video: any) => video.id) });
    if (statsResult.error) setMessage("Offline mode: showing saved statuses. Live activity needs an internet connection.");
    const stats = new Map((statsResult.data || []).map((item: any) => [item.video_id, item]));
    const playlist = rows.map((video: any) => {
      const item = stats.get(video.id) as { like_count?: number; liked_by_user?: boolean } | undefined;
      return { ...video, playbackUrl: "", likes: Number(item?.like_count || 0), liked: !!item?.liked_by_user };
    }) as CreatorVideo[];
    setStatusPlaylist(playlist);
    setStatusIndex(0);
    setStatusViewerOpen(true);
    await recordStatusView(playlist[0]);
    await playCreatorVideo(playlist[0]);
  }

  async function loadStatusActivity(video: CreatorVideo) {
    if (!user || video.user_id !== user.id) return;
    setStatusActivityVideo(video);
    setStatusActivityLoading(true);
    const [viewsResult, likesResult] = await Promise.all([
      supabase.from("video_views").select("id,viewer_id,viewed_at,viewer:profiles!video_views_viewer_id_fkey(id,username,display_name,avatar_path)").eq("video_id", video.id).order("viewed_at", { ascending: false }),
      supabase.from("video_likes").select("id,user_id,created_at,liker:profiles!video_likes_user_id_fkey(id,username,display_name,avatar_path)").eq("video_id", video.id).order("created_at", { ascending: false })
    ]);
    if (viewsResult.error || likesResult.error) setMessage(viewsResult.error?.message || likesResult.error?.message || "Status activity could not be loaded.");
    setStatusActivity({ viewers: viewsResult.data || [], likers: likesResult.data || [] });
    setStatusViewCounts(current => ({ ...current, [video.id]: viewsResult.data?.length || 0 }));
    setStatusActivityLoading(false);
  }

  async function playCreatorVideo(video: CreatorVideo): Promise<string> {
    if (activePlaybackId === video.id && video.playbackUrl) return video.playbackUrl;
    setLoadingPlaybackId(video.id);
    if (video.edit_settings?.post_type === "text") {
      setLoadingPlaybackId(null);
      return "";
    }
    if (!navigator.onLine) {
      if (!video.mime_type.startsWith("video/")) {
        setMessage("Connect to the internet to open this attachment.");
        setLoadingPlaybackId(null);
        return "";
      }
      const savedVideos = await readOfflineVideos();
      const savedVideo = savedVideos.find(item => item.id === video.id);
      if (!savedVideo) {
        setMessage("Connect to the internet to play this video, or save it to Offline before disconnecting.");
        setLoadingPlaybackId(null);
        return "";
      }
      const offlinePlaybackUrl = URL.createObjectURL(savedVideo.blob);
      setVideos(current => current.map(item => item.id === video.id ? { ...item, playbackUrl: offlinePlaybackUrl } : item));
      setStatusPlaylist(current => current.map(item => item.id === video.id ? { ...item, playbackUrl: offlinePlaybackUrl } : item));
      setActivePlaybackId(video.id);
      setLoadingPlaybackId(null);
      return offlinePlaybackUrl;
    }
    const storageBucket = video.mime_type.startsWith("video/") ? bucket : postAssetsBucket;
    const { data, error } = await supabase.storage.from(storageBucket).createSignedUrl(video.storage_path, 3600);
    if (error || !data?.signedUrl) {
      setMessage(error?.message || "This video could not be opened.");
      setLoadingPlaybackId(null);
      return "";
    }
    setVideos(current => current.map(item => item.id === video.id ? { ...item, playbackUrl: data.signedUrl } : item));
    setStatusPlaylist(current => current.map(item => item.id === video.id ? { ...item, playbackUrl: data.signedUrl } : item));
    setActivePlaybackId(video.id);
    setLoadingPlaybackId(null);
    return data.signedUrl;
  }

  const visibleVideos = useMemo(() => activeCreator ? videos.filter(video => video.user_id === activeCreator.id) : videos, [videos, activeCreator]);

  function hasUnseenStatus(creatorId: string) {
    return !!user && videos.some(video => video.user_id === creatorId && !statusViewedIds.includes(video.id));
  }

  function beginProfileHold(creator: Creator) {
    if (profilePreviewTimer.current) clearTimeout(profilePreviewTimer.current);
    pendingProfileCreator.current = creator;
    profileLongPressTriggered.current = false;
    suppressProfileClick.current = false;
    profilePreviewTimer.current = setTimeout(() => {
      profileLongPressTriggered.current = true;
    }, 550);
  }

  function endProfileHold() {
    if (profilePreviewTimer.current) clearTimeout(profilePreviewTimer.current);
    profilePreviewTimer.current = null;
    pendingProfileCreator.current = null;
    profileLongPressTriggered.current = false;
  }

  return (
    <section className={studioViewActive && initialMode !== "downloads" && initialMode !== "updates" ? "creator-platform creator-platform-focused" : "creator-platform"}>
      {initialMode === "downloads" ? (
        <div className="downloads-page-heading">
          <div className="eyebrow"><span className="eyebrow-mark" /> LUMEN PLAY / YOUR LIBRARY</div>
          <h1>Downloads <span>Library.</span></h1>
          <p>Your saved videos, stored on this device and ready for offline playback.</p>
        </div>
      ) : initialMode === "updates" ? null : <>
      <div className="creator-heading">
        <div><div className="eyebrow"><span className="eyebrow-mark" /> LUMEN PLAY / CREATOR NETWORK</div><h1>Creator <span>Studio.</span></h1><p>Meet creators, publish your videos and build your audience.</p></div>
        {user && <div className="creator-heading-actions"><div className="creator-groups-launcher"><button type="button" className="creator-groups-launch" onClick={() => setShowGroupsMenu(value => !value)} aria-expanded={showGroupsMenu} aria-label="Open Groups"><span><Users size={19} /></span><small>Groups</small></button>{showGroupsMenu && <div className="creator-groups-dropdown"><div className="creator-groups-dropdown-head"><b>Groups</b><button type="button" onClick={() => setShowGroupsMenu(false)} aria-label="Close groups"><X size={16} /></button></div><LumenPlayGroups /></div>}</div><button className="outline-action" onClick={signOut}><LogOut size={15} /> Sign out</button></div>}
      </div>
      {!studioViewActive && <div className="creator-tabs">
        <button type="button" className={mode === "creators" ? "selected" : ""} onClick={() => { setMode("creators"); setStudioViewActive(true); setSearch(""); void loadCreators(); }}>Explore</button>
        <button className={mode === "profile" ? "selected" : ""} onClick={() => { setMode("profile"); setStudioViewActive(true); loadProfile(); }}>My profile</button>
        <button className={mode === "downloads" ? "selected" : ""} onClick={() => { setMode("downloads"); setStudioViewActive(true); }}>Offline</button>
        {user?.email?.toLowerCase() === "emmanuelpobee112@gmail.com" && <button className={mode === "admin" ? "selected" : ""} onClick={() => { setMode("admin"); setStudioViewActive(true); }}>Admin</button>}
      </div>}
      </>}
      {initialMode !== "downloads" && initialMode !== "updates" && studioViewActive && <button type="button" className="creator-studio-back" onClick={() => setStudioViewActive(false)}><span aria-hidden="true">←</span> Back to Creator Studio</button>}
      {initialMode !== "downloads" && followListType && <div className="creator-follow-overlay" onClick={() => setFollowListType(null)}><div className="creator-follow-dialog" onClick={event => event.stopPropagation()}><div className="creator-follow-dialog-head"><b>{followListType === "followers" ? "Followers" : "Following"}</b><button onClick={() => setFollowListType(null)} aria-label="Close list"><X size={17} /></button></div>{followList.length ? <div className="creator-follow-list">{followList.map(person => <button key={person.id} className="creator-follow-person" onClick={event => { if (suppressProfileClick.current) { suppressProfileClick.current = false; event.preventDefault(); return; } setFollowListType(null); openCreator(person); }}><span className="creator-avatar-large creator-preview-trigger" onClick={event => { event.stopPropagation(); onOpenProfile?.(person); }} onPointerDown={event => { event.stopPropagation(); beginProfileHold(person); }} onPointerUp={() => endProfileHold(true)} onPointerLeave={() => endProfileHold(false)} onPointerCancel={() => endProfileHold(false)} onContextMenu={event => event.preventDefault()}>{person.avatar_path ? <img draggable={false} src={getAvatarUrl(person.avatar_path)} alt="" /> : (person.display_name || person.username).slice(0, 1).toUpperCase()}</span><span><b>{person.display_name || person.username}</b><small className="lumen-username">@{person.username}</small></span><Play size={15} /></button>)}</div> : <p className="creator-follow-empty">No {followListType} yet.</p>}</div></div>}
      {message && <div className={messageFading ? "creator-message creator-message-fading" : "creator-message"}><span>{message}</span><button onClick={() => { setMessage(""); setMessageFading(false); }} aria-label="Dismiss"><X size={15} /></button></div>}
      {initialMode !== "downloads" && mode === "admin" && user?.email?.toLowerCase() === "emmanuelpobee112@gmail.com" && <section className="creator-admin-announcements">
        <div className="creator-admin-heading"><span className="lumen-verified-badge"><span>LP</span><BadgeCheck size={14} /> VERIFIED</span><span className="eyebrow">LUMEN PLAY ADMINISTRATOR</span><h2>Official announcements</h2><p>Publish an update that appears for signed-in Lumen Play users.</p></div>
        <form onSubmit={requestAnnouncementVerification}>
          <input value={announcementTitle} onChange={event => setAnnouncementTitle(event.target.value)} maxLength={120} placeholder="Announcement title" required />
          <textarea value={announcementBody} onChange={event => setAnnouncementBody(event.target.value)} maxLength={3000} placeholder="Write your official update… (optional when an image is attached)" />
          <label className="creator-announcement-image-upload">Optional announcement image<input key={announcementImage ? "image-selected" : "image-empty"} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={event => setAnnouncementImage(event.target.files?.[0] || null)} /></label>
          {announcementImage && <div className="creator-announcement-image-selected"><span>{announcementImage.name}</span><button type="button" onClick={() => setAnnouncementImage(null)}>Remove image</button></div>}
          <button type="submit" disabled={announcementBusy || !announcementTitle.trim() || (!announcementBody.trim() && !announcementImage)}>{announcementBusy ? "Publishing…" : "Send announcement to all users"}</button>
        </form>
        {announcementNotice && <small>{announcementNotice}</small>}
      </section>}
      {initialMode !== "downloads" && mode === "admin" && user?.email?.toLowerCase() === "emmanuelpobee112@gmail.com" && <section className="creator-admin-announcement-history">
        <div className="creator-admin-heading"><span className="eyebrow"><ShieldCheck size={14} /> ADMINISTRATOR ARCHIVE</span><h2>Published announcements</h2><p>Review every official announcement published from this account. Deleting one removes it from users’ active announcement popups and notification lists across devices.</p></div>
        <div className="creator-admin-report-toolbar"><b>{adminAnnouncements.length} saved announcements</b><button type="button" onClick={() => void loadAdminAnnouncements()} disabled={adminAnnouncementsLoading}>{adminAnnouncementsLoading ? "Refreshing…" : "Refresh history"}</button></div>
        {adminAnnouncementsLoading && !adminAnnouncements.length ? <p className="creator-follow-empty">Loading announcement history…</p> : adminAnnouncements.length ? <div className="creator-admin-announcement-list">{adminAnnouncements.map(item => <article className="creator-admin-announcement-item" key={item.id}>
          <div className="creator-admin-announcement-content"><div><b>{item.title}</b><time>{new Date(item.created_at).toLocaleString()}</time></div>{item.body && <p>{item.body}</p>}{item.image_path && <img src={supabase.storage.from("official-announcements").getPublicUrl(item.image_path).data.publicUrl} alt="Published announcement" />}</div>
          <div className="creator-admin-announcement-meta"><span>Published by <b>{item.publisher?.display_name || item.publisher?.username || "Lumen Play administrator"}</b>{item.publisher?.username ? " · @" + item.publisher.username : ""}</span><span>Audience: all signed-in Lumen Play accounts</span></div>
          <button type="button" className="creator-admin-announcement-delete" onClick={() => requestAdminAnnouncementDeletion(item)}><Trash2 size={14} /> Delete for everyone</button>
          <button type="button" className="creator-admin-announcement-republish" onClick={() => requestAdminAnnouncementRepublish(item)}><Send size={14} /> Republish announcement</button>
        </article>)}</div> : <div className="creator-follow-empty">No official announcements have been published yet.</div>}
      </section>}
      {initialMode !== "downloads" && mode === "admin" && user?.email?.toLowerCase() === "emmanuelpobee112@gmail.com" && <section className="creator-admin-reports">
        <div className="creator-admin-heading"><span className="eyebrow"><ShieldCheck size={14} /> COMMUNITY SAFETY</span><h2>Reports</h2><p>Review messages reported by members of Community Groups. Direct chats and Creator Groups are not included.</p></div>
        <div className="creator-admin-report-toolbar"><b>{adminReports.length} reports</b><button type="button" onClick={() => void loadAdminReports()} disabled={adminReportsLoading}>{adminReportsLoading ? "Refreshing…" : "Refresh reports"}</button></div>
        {adminReportsError && <p className="creator-admin-report-error">{adminReportsError}</p>}
        {adminReportsLoading && !adminReports.length ? <p className="creator-follow-empty">Loading community group reports…</p> : adminReports.length ? <div className="creator-admin-report-list">{adminReports.map(report => <article key={report.id} className="creator-admin-report-card"><header><div><b>{report.group?.name || "Community group"}</b><small>{new Date(report.created_at).toLocaleString()}</small></div><span className={"creator-admin-report-status status-" + report.status}>{report.status}</span></header><div className="creator-admin-report-parties"><span>Reported by <b>{report.reporter?.display_name || report.reporter?.username || "Member"}</b></span><span>Message author <b>{report.messageAuthor?.display_name || report.messageAuthor?.username || "Member"}</b></span></div><div className="creator-admin-report-message"><small>Reported message</small><p>{report.reported_message?.body || report.reported_message?.attachment_name || "Attachment or media message"}</p></div><div className="creator-admin-report-reason"><small>Reason given</small><p>{report.reason}</p></div></article>)}</div> : <div className="creator-follow-empty">{adminReportsError ? "Reports are unavailable." : "No community group reports have been submitted."}</div>}
      </section>}
      {initialMode !== "downloads" && mode === "admin" && user?.email?.toLowerCase() === "emmanuelpobee112@gmail.com" && <section className="creator-admin-groups">
        <div className="creator-admin-heading"><span className="eyebrow"><Users size={14} /> CREATOR COMMUNITY</span><h2>Creator groups</h2><p>Explore creators, create a group and bring selected accounts into one shared chat space.</p></div>
        <div className="creator-admin-group-summary"><b>{adminGroups.length} groups created</b><span>Only your administrator account can manage group membership and remove creators.</span></div>
        {adminGroups.length > 0 && <div className="creator-admin-group-list">{adminGroups.map(group => <div key={group.id}><span><b>{group.name}</b><small>{group.memberCount} active members</small></span><BadgeCheck size={16} /></div>)}</div>}
        <button type="button" className="creator-admin-explore" onClick={() => { setGroupAdminDirectoryOpen(value => !value); if (!groupAdminDirectoryOpen && !groupAdminCreators.length) void loadAdminGroupCreators(); }}><Users size={16} /> {groupAdminDirectoryOpen ? "Close creator directory" : "Explore all creators"} <span>{groupAdminCreators.length || ""}</span></button>
        {groupAdminDirectoryOpen && <>
          <form className="creator-admin-search" onSubmit={searchAdminGroupCreators}><input value={groupAdminSearch} onChange={event => setGroupAdminSearch(event.target.value)} placeholder="Search creators by name or username" /><button type="submit" disabled={exploreLoading}>{exploreLoading ? "Searching…" : "Search"}</button></form>
          <form className="creator-admin-create-group" onSubmit={createCreatorGroup}>
            <label>Group name<input value={newGroupName} onChange={event => setNewGroupName(event.target.value)} maxLength={80} placeholder="Enter a group name" required /></label>
            <div className="creator-admin-selection-head"><b>Select creators</b><small>{selectedGroupCreatorIds.length} selected</small></div>
            <div className="creator-admin-creator-list">{groupAdminCreators.map(person => <div key={person.id} className="creator-admin-account-row"><label className="creator-admin-creator"><input type="checkbox" checked={selectedGroupCreatorIds.includes(person.id)} onChange={event => setSelectedGroupCreatorIds(current => event.target.checked ? [...current, person.id] : current.filter(id => id !== person.id))} /><span className="creator-avatar-large">{person.avatar_path ? <img src={getAvatarUrl(person.avatar_path)} alt="" /> : (person.display_name || person.username).slice(0,1).toUpperCase()}</span><span><b>{person.display_name || person.username}</b><small className="lumen-username">@{person.username}</small></span></label><button type="button" className="creator-admin-delete-user" onClick={() => requestAdminAccountDeletion(person)}><Trash2 size={14}/> Delete account</button></div>)}
            {!groupAdminCreators.length && <p className="creator-follow-empty">{exploreLoading ? "Loading creators…" : "No creators found. Try another search."}</p>}</div>
            <button type="submit" className="primary-action" disabled={groupAdminBusy || !newGroupName.trim() || !selectedGroupCreatorIds.length}>{groupAdminBusy ? "Creating group…" : "Create group and notify members"}</button>
          </form>
        </>}
      </section>}
      {adminAnnouncementRepublishTarget && createPortal(<div className="creator-announcement-overlay" role="dialog" aria-modal="true" aria-labelledby="admin-announcement-republish-title"><form className="phone-lock-card creator-announcement-delete-card" onSubmit={confirmAdminAnnouncementRepublish}><div className="phone-lock-icon"><Send size={24} /></div><span className="eyebrow">ADMINISTRATOR SECURITY CHECK</span><h2 id="admin-announcement-republish-title">Republish this announcement?</h2><p><b>{adminAnnouncementRepublishTarget.title}</b></p><p>This creates a fresh announcement for all signed-in users. It will appear again in their notifications with the current publication date. The original announcement will remain unchanged.</p><label>Confirm your administrator account password<input type="password" autoComplete="current-password" value={adminAnnouncementRepublishPassword} onChange={event => setAdminAnnouncementRepublishPassword(event.target.value)} placeholder="Enter your account password" required /></label>{adminAnnouncementRepublishError && <small className="phone-lock-error">{adminAnnouncementRepublishError}</small>}<div className="phone-lock-actions"><button type="button" className="phone-lock-cancel" onClick={() => { setAdminAnnouncementRepublishTarget(null); setAdminAnnouncementRepublishPassword(""); setAdminAnnouncementRepublishError(""); }} disabled={adminAnnouncementRepublishBusy}>Cancel</button><button type="submit" className="creator-delete-account-confirm" disabled={adminAnnouncementRepublishBusy || !adminAnnouncementRepublishPassword}>{adminAnnouncementRepublishBusy ? "Republishing…" : "Verify password and republish"}</button></div></form></div>, document.body)}
      {adminAnnouncementDeleteTarget && createPortal(<div className="creator-announcement-overlay" role="dialog" aria-modal="true" aria-labelledby="admin-announcement-delete-title"><form className="phone-lock-card creator-announcement-delete-card" onSubmit={confirmAdminAnnouncementDeletion}><div className="phone-lock-icon"><Trash2 size={24} /></div><span className="eyebrow">ADMINISTRATOR SECURITY CHECK</span><h2 id="admin-announcement-delete-title">Delete this announcement for everyone?</h2><p><b>{adminAnnouncementDeleteTarget.title}</b></p><p>This permanently removes the announcement from users’ active popups and notification history on all connected devices. Its acknowledgement records will also be removed. New announcements will continue working normally. This action cannot be undone.</p><label>Confirm your administrator account password<input type="password" autoComplete="current-password" value={adminAnnouncementDeletePassword} onChange={event => setAdminAnnouncementDeletePassword(event.target.value)} placeholder="Enter your account password" required /></label>{adminAnnouncementDeleteError && <small className="phone-lock-error">{adminAnnouncementDeleteError}</small>}<div className="phone-lock-actions"><button type="button" className="phone-lock-cancel" onClick={() => { setAdminAnnouncementDeleteTarget(null); setAdminAnnouncementDeletePassword(""); setAdminAnnouncementDeleteError(""); }} disabled={adminAnnouncementDeleteBusy}>Cancel</button><button type="submit" className="creator-delete-account-confirm" disabled={adminAnnouncementDeleteBusy || !adminAnnouncementDeletePassword}>{adminAnnouncementDeleteBusy ? "Deleting everywhere…" : "Verify password and delete"}</button></div></form></div>, document.body)}
      {adminDeleteTarget && createPortal(<div className="creator-announcement-overlay" role="dialog" aria-modal="true" aria-labelledby="admin-delete-account-title"><form className="creator-delete-account-card" onSubmit={confirmAdminAccountDeletion}><div className="creator-delete-account-icon"><ShieldCheck size={23}/></div><span className="eyebrow">ADMINISTRATOR SECURITY CHECK</span><h2 id="admin-delete-account-title">Permanently delete @{adminDeleteTarget.username}?</h2><p>This removes the selected user's Lumen Play account, profile, published posts, saved stickers, follows, notifications, comments, likes, private conversations, group messages, saved places and cloud files. The account's sign-in credential is deleted too.</p><p className="creator-delete-account-impact">The user will be signed out across devices when their access tokens expire or are refreshed. Device-only offline files and browser caches cannot be remotely erased from a device that is offline. Provider backups may remain for the provider's normal backup-retention period. This action cannot be undone.</p><label>Enter your administrator account password<input type="password" autoComplete="current-password" value={adminDeletePassword} onChange={event => setAdminDeletePassword(event.target.value)} placeholder="Administrator password" required /></label>{adminDeleteError && <small className="phone-lock-error">{adminDeleteError}</small>}<div className="phone-lock-actions"><button type="button" className="phone-lock-cancel" onClick={() => { setAdminDeleteTarget(null); setAdminDeletePassword(""); setAdminDeleteError(""); }} disabled={adminDeleteBusy}>Cancel</button><button type="submit" className="creator-delete-account-confirm" disabled={adminDeleteBusy || !adminDeletePassword}>{adminDeleteBusy ? "Deleting account…" : "Verify and permanently delete"}</button></div></form></div>, document.body)}
      {deactivationOpen && createPortal(<div className="creator-announcement-overlay" role="dialog" aria-modal="true" aria-labelledby="creator-deactivate-title"><form className="phone-lock-card" onSubmit={confirmAccountDeactivation}><div className="phone-lock-icon"><ShieldCheck size={24} /></div><span className="eyebrow">ACCOUNT SECURITY</span><h2 id="creator-deactivate-title">Deactivate account?</h2><p>Your account will disappear from Explore and searches. Your videos, messages, followers and profile information will remain saved. You can sign in later and reactivate it.</p><label>Confirm your account password<input type="password" autoComplete="current-password" value={deactivationPassword} onChange={event => setDeactivationPassword(event.target.value)} placeholder="Enter your password" required /></label>{deactivationError && <small className="phone-lock-error">{deactivationError}</small>}<div className="phone-lock-actions"><button type="button" className="phone-lock-cancel" onClick={() => setDeactivationOpen(false)}>Cancel</button><button type="submit" disabled={deactivationBusy}>{deactivationBusy ? "Verifying…" : "Confirm deactivation"}</button></div></form></div>, document.body)}
      {exploreVisibilityOpen && createPortal(<div className="creator-announcement-overlay" role="dialog" aria-modal="true" aria-labelledby="creator-explore-visibility-title"><form className="phone-lock-card" onSubmit={confirmExploreVisibilityChange}><div className="phone-lock-icon"><EyeOff size={24} /></div><span className="eyebrow">EXPLORE VISIBILITY</span><h2 id="creator-explore-visibility-title">Hide your profile from Explore?</h2><p>Your profile will stop appearing in the Explore creator list. People can still find your account by searching your username anywhere in Lumen Play.</p><label>Confirm your account password<input type="password" autoComplete="current-password" value={exploreVisibilityPassword} onChange={event => setExploreVisibilityPassword(event.target.value)} placeholder="Enter your password" required /></label>{exploreVisibilityError && <small className="phone-lock-error">{exploreVisibilityError}</small>}<div className="phone-lock-actions"><button type="button" className="phone-lock-cancel" onClick={() => { setExploreVisibilityOpen(false); setExploreVisibilityPassword(""); setExploreVisibilityError(""); }} disabled={exploreVisibilityBusy}>Cancel</button><button type="submit" disabled={exploreVisibilityBusy || !exploreVisibilityPassword}>{exploreVisibilityBusy ? "Verifying…" : "Verify and hide from Explore"}</button></div></form></div>, document.body)}
      {deleteAccountOpen && createPortal(<div className="creator-announcement-overlay" role="dialog" aria-modal="true" aria-labelledby="creator-delete-account-title"><form className="creator-delete-account-card" onSubmit={confirmPermanentAccountDeletion}><div className="creator-delete-account-icon"><Trash2 size={23} /></div><span className="eyebrow">PERMANENT ACCOUNT REMOVAL</span><h2 id="creator-delete-account-title">Delete your account forever?</h2><p>This permanently removes your Lumen Play profile, username, posts, stickers, follows, saved places, account files and account credentials. Your username and email can be used again after deletion.</p><p className="creator-delete-account-impact">Private conversations involving your account will be removed for both participants, and groups you created will be deleted. This action cannot be undone. Service backups may remain for the provider's normal backup-retention period.</p><label>Confirm your account password<input type="password" autoComplete="current-password" value={deleteAccountPassword} onChange={event => setDeleteAccountPassword(event.target.value)} placeholder="Enter your current password" required /></label>{deleteAccountError && <small className="phone-lock-error">{deleteAccountError}</small>}<div className="phone-lock-actions"><button type="button" className="phone-lock-cancel" onClick={() => { setDeleteAccountOpen(false); setDeleteAccountPassword(""); setDeleteAccountError(""); }} disabled={deleteAccountBusy}>Cancel</button><button type="submit" className="creator-delete-account-confirm" disabled={deleteAccountBusy || !deleteAccountPassword}>{deleteAccountBusy ? "Verifying password…" : "Verify and permanently delete account"}</button></div></form></div>, document.body)}
      {phoneLockOpen && createPortal(<div className="creator-announcement-overlay" role="dialog" aria-modal="true" aria-labelledby="phone-lock-title"><form className="phone-lock-card" onSubmit={confirmAnnouncementPublish}><div className="phone-lock-icon"><ShieldCheck size={24} /></div><span className="eyebrow">ADMIN SECURITY CHECK</span><h2 id="phone-lock-title">Phone Lock</h2><p>Confirm your account access before publishing this official announcement.</p><label>Phone Lock<input type="password" autoComplete="current-password" value={phoneLock} onChange={event => setPhoneLock(event.target.value)} placeholder="Enter Phone Lock" required /></label>{phoneLockError && <small className="phone-lock-error">{phoneLockError}</small>}<div className="phone-lock-actions"><button type="button" className="phone-lock-cancel" onClick={() => { setPhoneLockOpen(false); setPhoneLock(""); setPhoneLockError(""); }}>Cancel</button><button type="submit" disabled={phoneLockBusy || !phoneLock}>{phoneLockBusy ? "Verifying…" : "Verify and publish"}</button></div></form></div>, document.body)}
      {mode === "downloads" ? (
        <div className="offline-library">
          <div className="creator-feed-heading"><h2>Offline library</h2><span>{offlineVideos.length} saved</span></div>
          {offlineUrl && <div className="offline-player"><div><b>{offlineTitle}</b><button onClick={() => { URL.revokeObjectURL(offlineUrl); setOfflineUrl(""); setOfflineTitle(""); }}><X size={15} /> Close</button></div><video controls autoPlay src={offlineUrl} /></div>}
          {offlineVideos.length ? <div className="offline-list">{offlineVideos.map(video => <article key={video.id} className="offline-item"><div><b>{video.title}</b><small className="lumen-username">@{video.creator} · {formatSize(video.blob.size)}</small></div><button onClick={() => playOffline(video)}><Play size={14} /> Play</button><button onClick={() => deleteOffline(video.id)}><X size={14} /> Remove</button></article>)}</div> : <div className="empty-state"><div className="empty-icon"><Download size={24} /></div><h3>No offline videos yet</h3><p>Open a creator video and choose Download when the creator allows it. Saved videos remain available on this device.</p></div>}
        </div>
      ) : mode === "admin" && user?.email?.toLowerCase() === "emmanuelpobee112@gmail.com" ? null : !authReady && (mode === "upload" || mode === "profile") ? (
        <div className="creator-auth-layout"><div className="creator-auth-card"><LoaderCircle size={20} /><p>Restoring your account…</p></div></div>
      ) : !user && (mode === "upload" || mode === "profile") ? (
        <div className="creator-auth-layout">
          <div className="creator-pitch"><Users size={28} /><h2>Your channel starts here.</h2><p>Create a Lumen Play account to publish videos, follow creators, like, comment and share your work.</p></div>
          <form className="creator-auth-card" onSubmit={submitAuth}>
            <div className="auth-switch"><button type="button" className={authMode === "signup" ? "active" : ""} onClick={() => setAuthMode("signup")}>Create account</button><button type="button" className={authMode === "signin" ? "active" : ""} onClick={() => setAuthMode("signin")}>Sign in</button></div>
            {authMode === "signup" && <><label>Unique username<input required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" aria-invalid={usernameStatus === "taken" || usernameStatus === "invalid"} value={username} onChange={event => setUsername(event.target.value.toLowerCase())} placeholder="your_username" />{usernameStatus === "checking" && <small className="auth-field-hint">Checking username availability…</small>}{usernameStatus === "available" && <small className="auth-field-success">Username is available.</small>}{usernameStatus === "taken" && <small className="auth-field-error">This username is already taken. Try another.</small>}{usernameStatus === "invalid" && username.length > 0 && <small className="auth-field-error">Use 3–24 letters, numbers or underscores.</small>}</label><label>Display name<input required minLength={2} value={displayName} onChange={event => setDisplayName(event.target.value)} placeholder="Your name" />{displayName.length > 0 && displayName.trim().length < 2 && <small className="auth-field-error">Enter at least 2 characters.</small>}</label></>}
            <label>Email address<input required type="email" autoComplete="email" aria-invalid={!!email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())} value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" />{email.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && <small className="auth-field-error">Enter a valid email address.</small>}</label>
            <label>Password<span className="creator-password-field"><input required minLength={8} type={showPassword ? "text" : "password"} autoComplete={authMode === "signup" ? "new-password" : "current-password"} aria-invalid={authMode === "signup" && password.length > 0 && password.length < 8} value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 8 characters" /><button type="button" className="creator-password-toggle" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>{authMode === "signup" && password.length > 0 && password.length < 8 && <small className="auth-field-error">Password needs at least 8 characters ({password.length}/8).</small>}{authMode === "signup" && password.length >= 8 && <small className="auth-field-success">Password length looks good.</small>}</label>
            <button className="primary-action" disabled={busy}>{busy ? <LoaderCircle size={16} /> : null}{authMode === "signup" ? "Create my account" : "Sign in"}</button>
            <small>Username availability is checked by the database, so each creator gets a unique handle.</small>
          </form>
        </div>
      ) : (
        <>
          {mode === "upload" && <section className={initialMode === "updates" ? "creator-upload-card creator-upload-standalone" : "creator-upload-card"}>
            {initialMode === "updates" && <div className="creator-upload-back-row"><button type="button" className="creator-upload-back" onClick={() => { setMode("feed"); setShowAllVideos(true); setStatusViewerOpen(false); }}><ArrowLeft size={17} /> Back to creator statuses</button></div>}
            <div className="creator-post-composer-tabs"><button type="button" className={postComposerMode === "video" ? "selected" : ""} onClick={() => setPostComposerMode("video")}><Camera size={16} /> Video</button><button type="button" className={postComposerMode === "image" ? "selected" : ""} onClick={() => { setPostComposerMode("image"); setPostAssetFile(null); }}><ImageIcon size={16} /> Image</button><button type="button" className={postComposerMode === "file" ? "selected" : ""} onClick={() => { setPostComposerMode("file"); setPostAssetFile(null); }}><Paperclip size={16} /> File</button><button type="button" className={postComposerMode === "text" ? "selected" : ""} onClick={() => { setPostComposerMode("text"); setPostAssetFile(null); }}><Pencil size={16} /> Write a post</button></div>
            {postComposerMode === "video" && <div className="lumen-video-studio">
            <div className="upload-card-title"><Camera size={22} /><div><h2>Create a video</h2><p>Record with your camera or select a video, then edit it before publishing.</p></div></div>
            {!file && <div className="lumen-studio-source">
              {!cameraStream ? <><button type="button" className="lumen-studio-record" onClick={() => void openCamera()}><Camera size={20} /><b>Record a live video</b><span>Use your phone or computer camera</span></button><label className="file-drop"><UploadCloud size={24} /><b>Choose an existing video</b><span>MP4, WebM or MOV · maximum 200 MB</span><input type="file" accept="video/mp4,video/webm,video/quicktime,video/*" onChange={event => setFile(event.target.files?.[0] || null)} /></label></> : <div className="lumen-camera-stage"><video ref={cameraVideoRef} autoPlay muted playsInline /><div className="lumen-camera-controls"><span>{recording ? "● Recording · " + Math.floor(recordingSeconds / 60) + ":" + String(recordingSeconds % 60).padStart(2,"0") : "Camera ready"}</span>{recording ? <button type="button" className="lumen-record-stop" onClick={stopRecording}>Stop recording</button> : <button type="button" className="lumen-record-start" onClick={startRecording}>Start recording</button>}<button type="button" className="lumen-camera-cancel" onClick={stopCamera}>Close camera</button></div><small>Maximum recording length: 3 minutes</small></div>}
            </div>}
            {file && <div className="lumen-studio-editor">
              <div className="lumen-studio-preview"><video ref={editorVideoRef} key={file.name + file.size} src={studioPreviewUrl} controls playsInline style={{ filter: studioFilter === "warm" ? "sepia(.28) saturate(1.25)" : studioFilter === "mono" ? "grayscale(1)" : studioFilter === "cool" ? "saturate(.85) hue-rotate(12deg)" : studioFilter === "vivid" ? "saturate(1.55) contrast(1.08)" : "none" }} /><div className="lumen-studio-overlay">{studioSticker && <span>{studioSticker}</span>}{studioText && <b>{studioText}</b>}{studioCaption && <small>{studioCaption}</small>}</div></div>
              <div className="lumen-studio-editor-head"><b>Video editor</b><span>{formatSize(file.size)}</span></div>
              <label>Caption<input value={studioCaption} onChange={event => setStudioCaption(event.target.value)} maxLength={180} placeholder="Add a caption to your video" /></label>
              <label>Text overlay<input value={studioText} onChange={event => setStudioText(event.target.value)} maxLength={100} placeholder="Add text on screen" /></label>
              <div className="lumen-studio-tool"><b>Stickers</b><div className="lumen-sticker-row">{["✨","🔥","❤️","😂","🎉","⭐","🌍","🚀","💯","🎬","💡","👏"].map(sticker => <button type="button" className={studioSticker === sticker ? "selected" : ""} key={sticker} onClick={() => setStudioSticker(studioSticker === sticker ? "" : sticker)}>{sticker}</button>)}</div></div>
              <div className="lumen-studio-tool"><b>Visual filters</b><div className="lumen-filter-row">{[{id:"none",label:"Original"},{id:"warm",label:"Warm"},{id:"mono",label:"B&W"},{id:"cool",label:"Cool"},{id:"vivid",label:"Vivid"}].map(filter => <button type="button" key={filter.id} className={studioFilter === filter.id ? "selected" : ""} onClick={() => setStudioFilter(filter.id)}>{filter.label}</button>)}</div></div>
              <label className="lumen-music-picker">Add music or sound<input type="file" accept="audio/*" onChange={event => setMusicFile(event.target.files?.[0] || null)} /><span>{musicFile ? musicFile.name : "Choose an audio track from your device"}</span></label>
              {studioError && <small className="lumen-studio-error">{studioError}</small>}
              <div className="lumen-studio-actions"><button type="button" className="outline-action" onClick={clearStudioFile} disabled={studioRendering}>Discard video</button><button type="button" className="outline-action" onClick={() => void downloadStudioVideo()} disabled={studioRendering || !file}><Download size={15} /> Download original video</button><span className="lumen-studio-auto-note">Visual edits are saved with your post and displayed in Lumen Play. Downloading keeps the original audio and video intact.</span></div>
            </div>}
            <form onSubmit={publishVideo}>
              <label>Video title<input required maxLength={140} value={title} onChange={event => setTitle(event.target.value)} placeholder="Give your video a title" /></label>
              <label>Description<textarea rows={4} maxLength={5000} value={description} onChange={event => setDescription(event.target.value)} placeholder="Tell viewers what this video is about" /></label>
              <label className="download-consent"><input type="checkbox" checked={downloadAllowed} onChange={event => setDownloadAllowed(event.target.checked)} /> Allow viewers to download this video</label>
              {busy && <div className="creator-publish-status" role="status" aria-live="polite"><span className="creator-publish-spinner" /><div className="creator-publish-copy"><b>{publishStage || "Publishing your video…"}</b><small>{publishStage.includes("Uploading") ? uploadProgress + "% uploaded" : publishStage.includes("Preparing") ? "Applying your edits and preparing the final video. Please keep this page open." : "Please keep this page open while Lumen Play finishes."}</small>{publishStage.includes("Uploading") && <div className="upload-progress"><span style={{ width: uploadProgress + "%" }} /></div>}</div></div>}
              <button className="primary-action" disabled={busy || !file || studioRendering}>{busy ? "Publishing..." : "Publish video"}</button>
            </form>
            {studioError && !file && <small className="lumen-studio-error">{studioError}</small>}
            </div>}
            {(postComposerMode === "image" || postComposerMode === "file") && <form className="creator-post-asset-composer" onSubmit={publishOtherPost}>
              <div className="upload-card-title">{postComposerMode === "image" ? <ImageIcon size={22} /> : <FileText size={22} />}<div><h2>{postComposerMode === "image" ? "Share an image" : "Share a file"}</h2><p>{postComposerMode === "image" ? "Choose a picture from your device and add a caption." : "Attach a document, spreadsheet, presentation or other supported file."}</p></div></div>
              <label className="file-drop"><UploadCloud size={24} /><b>{postComposerMode === "image" ? "Choose an image" : "Choose a file"}</b><span>{postComposerMode === "image" ? "JPG, PNG, GIF, WebP and other image formats · maximum 50 MB" : "PDF, Word, Excel, PowerPoint, text, CSV, ODT, ODS, ODP or ZIP · maximum 50 MB"}</span><input type="file" accept={postComposerMode === "image" ? "image/*" : ".pdf,.txt,.csv,.rtf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.zip"} onChange={event => setPostAssetFile(event.target.files?.[0] || null)} /></label>
              {postAssetFile && <div className="creator-post-selected-file">{postAssetPreviewUrl && <img src={postAssetPreviewUrl} alt="Selected image preview" />}<span><b>{postAssetFile.name}</b><small>{formatSize(postAssetFile.size)}</small></span><button type="button" onClick={() => setPostAssetFile(null)}>Remove</button></div>}
              <label>Caption<textarea rows={3} maxLength={5000} value={postCaption} onChange={event => setPostCaption(event.target.value)} placeholder="Write something about this post…"></textarea></label>
              <label className="download-consent"><input type="checkbox" checked={downloadAllowed} onChange={event => setDownloadAllowed(event.target.checked)} /> Allow viewers to download this post</label>
              {busy && <div className="creator-publish-status" role="status" aria-live="polite"><span className="creator-publish-spinner" /><div className="creator-publish-copy"><b>{publishStage || "Publishing your post…"}</b><small>{publishStage.includes("Uploading") ? uploadProgress + "% uploaded" : "Please keep this page open while Lumen Play finishes."}</small>{publishStage.includes("Uploading") && <div className="upload-progress"><span style={{ width: uploadProgress + "%" }} /></div>}</div></div>}
              <button className="primary-action" disabled={busy || !postAssetFile}>{busy ? "Publishing…" : "Publish post"}</button>
            </form>}
            {postComposerMode === "text" && <form className="creator-post-text-composer" onSubmit={publishOtherPost}>
              <div className="upload-card-title"><Pencil size={22} /><div><h2>Write a post</h2><p>Share an update with text and clickable links.</p></div></div>
              <textarea rows={8} maxLength={5000} value={postText} onChange={event => setPostText(event.target.value)} placeholder="What's on your mind?" required />
              <div className="creator-post-link-hint">Links beginning with https:// or www. will be clickable after publishing.</div>
              {busy && <div className="creator-publish-status" role="status" aria-live="polite"><span className="creator-publish-spinner" /><div className="creator-publish-copy"><b>{publishStage || "Publishing your post…"}</b><small>{publishStage.includes("Uploading") ? uploadProgress + "% uploaded" : "Please keep this page open while Lumen Play finishes."}</small>{publishStage.includes("Uploading") && <div className="upload-progress"><span style={{ width: uploadProgress + "%" }} /></div>}</div></div>}
              <button className="primary-action" disabled={busy || !postText.trim()}>{busy ? "Publishing…" : "Publish post"}</button>
            </form>}
          </section>}
          {mode === "profile" && profile && <div className="creator-profile-card creator-profile-card-expanded"><button type="button" className="creator-avatar-large" onClick={() => onOpenProfile?.(profile)}>{profile.avatar_path ? <img src={getAvatarUrl(profile.avatar_path)} alt="Your profile" /> : (profile.display_name || profile.username).slice(0, 1).toUpperCase()}</button><h2>{profile.display_name || profile.username}</h2><p className="lumen-username">@{profile.username}</p><div className="creator-follow-stats creator-own-stats"><button onClick={() => openFollowList("followers", profile.id)}><b>{followerCount}</b> Followers</button><button onClick={() => openFollowList("following", profile.id)}><b>{followingCount}</b> Following</button></div><div className={"creator-account-status " + (profile.is_deactivated ? "deactivated" : "active")}><b>{profile.is_deactivated ? "Account deactivated" : "Account active"}</b><span>{profile.is_deactivated ? "Your account is hidden from Explore and creator searches. Your videos, messages, followers and profile data are safely preserved." : "Your creator account is visible in Explore and creator searches, even when you sign out."}</span>{profile.is_deactivated ? <button type="button" className="primary-action" onClick={() => void reactivateAccount()} disabled={deactivationBusy}>{deactivationBusy ? "Reactivating…" : "Reactivate account"}</button> : <button type="button" className="outline-action" onClick={openDeactivationDialog}>Deactivate account</button>}</div><form className="creator-profile-edit" onSubmit={saveProfile}><label className="avatar-upload-label"><Camera size={16} /> Profile photo<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={event => { const selected = event.target.files?.[0]; if (selected) uploadAvatar(selected); event.currentTarget.value = ""; }} /></label><label>Username<input value={editUsername} onChange={event => setEditUsername(event.target.value.toLowerCase())} minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" autoCapitalize="none" autoCorrect="off" spellCheck={false} required /><small className="auth-field-hint">Your username is unique. Use 3–24 letters, numbers or underscores. Changes update your public profile across devices.</small></label><label>Display name<input value={editDisplayName} onChange={event => setEditDisplayName(event.target.value)} maxLength={60} /></label><label>Creator bio<textarea rows={4} value={editBio} onChange={event => setEditBio(event.target.value)} maxLength={500} placeholder="Tell people what you create" /></label><label>Website<input type="text" value={editWebsite} onChange={event => setEditWebsite(event.target.value)} placeholder="https://yourwebsite.com" /></label><label>Instagram<input type="text" value={editInstagram} onChange={event => setEditInstagram(event.target.value)} placeholder="https://instagram.com/username" /></label><label>TikTok<input type="text" value={editTikTok} onChange={event => setEditTikTok(event.target.value)} placeholder="https://tiktok.com/@username" /></label><label>YouTube<input type="text" value={editYouTube} onChange={event => setEditYouTube(event.target.value)} placeholder="https://youtube.com/@channel" /></label><label>LinkedIn<input type="text" value={editLinkedIn} onChange={event => setEditLinkedIn(event.target.value)} placeholder="https://linkedin.com/in/username" /></label><button className="primary-action" disabled={busy}>Save profile</button><button type="button" className="primary-action creator-install-action" onClick={() => void installApp()} disabled={appInstalled}>{appInstalled ? <><Download size={16} /> App installed</> : <><Download size={16} /> {installPrompt ? "Install Lumen Play" : "Install App"}</>}</button></form><button className="outline-action" onClick={() => copyProfileLink(profile)}><Copy size={15} /> Copy public profile link</button><button type="button" className="creator-explore-visibility-trigger" onClick={profile?.is_explore_visible === false ? () => void enableExploreVisibility() : openExploreVisibilityDialog} disabled={exploreVisibilityBusy}>{profile?.is_explore_visible === false ? <><Eye size={15} /> {exploreVisibilityBusy ? "Enabling Explore…" : "Show me in Explore"}</> : <><EyeOff size={15} /> Hide me from Explore</>}</button><button type="button" className="creator-delete-account-trigger" onClick={openDeleteAccountDialog}><Trash2 size={15} /> Delete account permanently</button></div>}
          {mode === "creators" && !isOnline && !creators.length && <OfflineNotice detail="Creator Explore is unavailable offline. Connect to the internet to discover people." />}
          {mode === "creators" && (isOnline || creators.length > 0) && <><form className="search-panel creator-search" onSubmit={searchCreators}><Search size={17} /><input value={search} onChange={event => setSearch(event.target.value)} type="search" aria-label="Search creators by name or username" placeholder="Search by creator name or @username..." /><button>Search</button></form><div className="creator-results">{exploreLoading ? <div className="empty-state"><span className="loader-ring" /><p>Finding creators…</p></div> : creators.length ? creators.map(creator => <button key={creator.id} className="creator-result" onClick={event => { if (suppressProfileClick.current) { suppressProfileClick.current = false; event.preventDefault(); return; } openCreator(creator); }}><span className="creator-avatar-large creator-preview-trigger" onClick={event => { event.stopPropagation(); onOpenProfile?.(creator); }} onPointerDown={event => { event.stopPropagation(); beginProfileHold(creator); }} onPointerUp={() => endProfileHold(true)} onPointerLeave={() => endProfileHold(false)} onPointerCancel={() => endProfileHold(false)} onContextMenu={event => event.preventDefault()}>{creator.avatar_path ? <img draggable={false} src={getAvatarUrl(creator.avatar_path)} alt="" /> : (creator.display_name || creator.username).slice(0, 1).toUpperCase()}</span><span><b>{creator.display_name || creator.username}</b><small className="lumen-username">@{creator.username}</small><small className={"creator-online-status " + (creator.is_online ? "online" : "")}>{creator.is_online ? "Online" : "Offline"}</small><small className="creator-bio">{creator.bio || "Lumen Play creator"}</small></span><Play size={16} /></button>) : <div className="empty-state"><div className="empty-icon"><Users size={24} /></div><h3>No creators found</h3><p>Try another name or username, or check back when more people join Lumen Play.</p></div>}</div></>}
          {mode === "feed" && <div className="creator-feed-heading"><div>{activeCreator ? <div className="creator-profile-heading"><span className="creator-avatar-large creator-preview-trigger" onClick={event => { event.stopPropagation(); onOpenProfile?.(activeCreator); }} onPointerDown={event => { event.stopPropagation(); beginProfileHold(activeCreator); }} onPointerUp={() => endProfileHold(true)} onPointerLeave={() => endProfileHold(false)} onPointerCancel={() => endProfileHold(false)} onContextMenu={event => event.preventDefault()}>{activeCreator.avatar_path ? <img draggable={false} src={getAvatarUrl(activeCreator.avatar_path)} alt="" /> : (activeCreator.display_name || activeCreator.username).slice(0, 1).toUpperCase()}</span><div><h2>{activeCreator.display_name || activeCreator.username}</h2><small className="lumen-username">@{activeCreator.username}</small><div className="creator-follow-stats"><button onClick={() => openFollowList("followers", activeCreator.id)}><b>{followerCount}</b> Followers</button><button onClick={() => openFollowList("following", activeCreator.id)}><b>{followingCount}</b> Following</button></div></div></div> : null}{activeCreator && <div className="creator-profile-links">{activeCreator.website && <a href={getSocialUrl(activeCreator.website, "website")} target="_blank" rel="noopener noreferrer"><Globe size={13} /> Website</a>}{activeCreator.social_links?.instagram && <a href={getSocialHref(activeCreator.social_links.instagram, "instagram")} target={isAndroidDevice() ? "_self" : "_blank"} rel="noopener noreferrer"><Instagram size={13} /> Instagram</a>}{activeCreator.social_links?.tiktok && <a href={getSocialHref(activeCreator.social_links.tiktok, "tiktok")} target={isAndroidDevice() ? "_self" : "_blank"} rel="noopener noreferrer">TikTok</a>}{activeCreator.social_links?.youtube && <a href={getSocialHref(activeCreator.social_links.youtube, "youtube")} target={isAndroidDevice() ? "_self" : "_blank"} rel="noopener noreferrer"><Youtube size={13} /> YouTube</a>}{activeCreator.social_links?.linkedin && <a href={getSocialHref(activeCreator.social_links.linkedin, "linkedin")} target={isAndroidDevice() ? "_self" : "_blank"} rel="noopener noreferrer"><Linkedin size={13} /> LinkedIn</a>}</div>}</div>{activeCreator && <div className="creator-feed-actions">{activeCreator.id !== user?.id && <button className="outline-action" onClick={toggleFollow}>{following ? <UserCheck size={15} /> : <UserPlus size={15} />}{following ? "Following" : followsYou ? "Follow back" : "Follow"}</button>}<button className="outline-action" onClick={() => copyProfileLink(activeCreator)}><Copy size={14} /> Share profile</button><button className="text-action" onClick={() => { setActiveCreator(null); loadFeed(); }}>Back to all videos</button></div>}</div>}
          {mode === "feed" && <div className="creator-feed-video-section">
            
            {(showAllVideos || statusViewerOpen) && <div className="creator-status-screen">
              <div className="creator-status-screen-head"><div><span className="eyebrow">LUMEN PLAY / UPDATES</span><h1 className="creator-status-page-title">Creator <span>Status</span></h1><p>Recent posts from creators and your own status activity.</p></div><div className="creator-status-page-actions"><button type="button" className="creator-status-upload" onClick={() => { setMode("upload"); setStudioViewActive(true); }} aria-label="Upload a status"><Plus size={19} /><span>Upload</span></button>{initialMode !== "updates" && <button type="button" className="creator-status-close" onClick={() => setShowAllVideos(false)}><X size={17} /> Close</button>}</div></div>
              {user && <section className="creator-status-group"><div className="creator-status-group-title"><b>My Status</b><span>{videos.filter(item => item.user_id === user.id).length} updates</span></div><div className="creator-status-list">{(() => { const ownVideos = videos.filter(item => item.user_id === user.id); const latest = ownVideos[0]; return latest ? <button type="button" className="creator-status-card creator-status-own" key={user.id} onClick={() => void openStatus(user.id)}><span className="creator-status-avatar creator-status-row-avatar">{latest.profiles?.avatar_path ? <img src={getAvatarUrl(latest.profiles.avatar_path)} alt="" /> : (latest.profiles?.display_name || latest.profiles?.username || "You").slice(0,1).toUpperCase()}</span><span className="creator-status-copy"><b>{latest.profiles?.display_name || latest.profiles?.username || "My Status"}</b><small>{new Date(latest.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} · {new Date(latest.created_at).toLocaleDateString()}</small><small>{ownVideos.length} status {ownVideos.length === 1 ? "post" : "posts"}</small></span><span className="creator-status-arrow">›</span></button> : null; })()}</div></section>}
              <section className="creator-status-group"><div className="creator-status-group-title"><b>Recent Updates</b><span>{new Set(videos.filter(item => item.user_id !== user?.id).map(item => item.user_id)).size} creators</span></div><div className="creator-status-list">{Array.from(new Map(videos.filter(item => item.user_id !== user?.id).map(video => [video.user_id, video])).values()).map(video => <button type="button" className="creator-status-card" key={video.user_id} onClick={() => void openStatus(video.user_id)}><span className={"creator-status-avatar creator-status-row-avatar" + (hasUnseenStatus(video.user_id) ? " creator-status-unseen" : "")}>{video.profiles?.avatar_path ? <img src={getAvatarUrl(video.profiles.avatar_path)} alt="" /> : (video.profiles?.display_name || video.profiles?.username || "C").slice(0,1).toUpperCase()}</span><span className="creator-status-copy"><b>{video.profiles?.display_name || video.profiles?.username || "Creator"}</b><small className="lumen-username">@{video.profiles?.username || "creator"} · {new Date(video.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} · {new Date(video.created_at).toLocaleDateString()}</small><small>{videos.filter(item => item.user_id === video.user_id).length} status {videos.filter(item => item.user_id === video.user_id).length === 1 ? "post" : "posts"}</small></span><span className="creator-status-arrow">›</span></button>)}</div></section>
              {!visibleVideos.length && <div className="creator-status-empty">No updates are available yet.</div>}
              {statusViewerOpen && statusPlaylist[statusIndex] && createPortal(<div className="creator-status-viewer" role="dialog" aria-modal="true" aria-label="Status viewer">
                <div className="creator-status-progress">{statusPlaylist.map((item,index) => <span key={item.id} className={index <= statusIndex ? "complete" : ""}><i /></span>)}</div>
                <header className="creator-status-viewer-head"><button type="button" className="creator-status-viewer-profile" onClick={() => { const creator=statusPlaylist[statusIndex].profiles; if(creator) openCreator(creator); }}><span className="creator-status-avatar">{statusPlaylist[statusIndex].profiles?.avatar_path ? <img src={getAvatarUrl(statusPlaylist[statusIndex].profiles?.avatar_path)} alt="" /> : (statusPlaylist[statusIndex].profiles?.display_name || statusPlaylist[statusIndex].profiles?.username || "C").slice(0,1).toUpperCase()}</span><span><b>{statusPlaylist[statusIndex].profiles?.display_name || statusPlaylist[statusIndex].profiles?.username || "Creator"}</b><small>{new Date(statusPlaylist[statusIndex].created_at).toLocaleString()}</small></span></button><div className="creator-status-viewer-tools"><button type="button" className="creator-status-viewer-close" onClick={() => setStatusViewerOpen(false)} aria-label="Close status"><X size={21} /></button><button type="button" className="creator-status-menu-trigger" onClick={() => setStatusMenuOpen(value => !value)} aria-label="Status options"><MoreVertical size={21} /></button>{statusMenuOpen && <div className="creator-status-menu"><button type="button" onClick={() => { setStatusMenuOpen(false); void shareVideo(statusPlaylist[statusIndex]); }}>Share status</button>{statusPlaylist[statusIndex].download_allowed && statusPlaylist[statusIndex].mime_type.startsWith("video/") && <button type="button" onClick={() => { setStatusMenuOpen(false); void downloadVideo(statusPlaylist[statusIndex]); }}>Save offline</button>}</div>}</div></header>
                <button type="button" className="creator-status-nav creator-status-prev" onClick={() => setStatusIndex(index => Math.max(0,index-1))} disabled={statusIndex===0} aria-label="Previous status">‹</button>
                <div className="creator-status-media">
                  {statusPlaylist[statusIndex].edit_settings?.post_type === "text" ? <div className="creator-status-text-post">{renderPostText(statusPlaylist[statusIndex].description)}</div> :
                    statusPlaylist[statusIndex].mime_type.startsWith("image/") ? (statusPlaylist[statusIndex].playbackUrl ? <img src={statusPlaylist[statusIndex].playbackUrl} alt={statusPlaylist[statusIndex].title} decoding="async" fetchPriority="high" /> : <div className="creator-status-media-loading" role="status" aria-label="Loading image"><span className="loader-ring" /></div>) :
                    statusPlaylist[statusIndex].mime_type.startsWith("video/") ? (statusPlaylist[statusIndex].playbackUrl && activePlaybackId===statusPlaylist[statusIndex].id ? <video src={statusPlaylist[statusIndex].playbackUrl} controls autoPlay playsInline onPlay={event => { document.querySelectorAll("video").forEach(other => { if(other!==event.currentTarget) other.pause(); }); }} style={{filter:getCreatorVideoFilter(statusPlaylist[statusIndex].edit_settings?.filter)}} /> : <button type="button" className="creator-status-play" onClick={() => void playCreatorVideo(statusPlaylist[statusIndex])}><Play size={34} /> Play status</button>) :
                    statusPlaylist[statusIndex].playbackUrl && activePlaybackId === statusPlaylist[statusIndex].id ? <a className="creator-status-file-link" href={statusPlaylist[statusIndex].playbackUrl} target="_blank" rel="noopener noreferrer" download={statusPlaylist[statusIndex].edit_settings?.file_name || statusPlaylist[statusIndex].title}><FileText size={28} /><b>{statusPlaylist[statusIndex].edit_settings?.file_name || statusPlaylist[statusIndex].title}</b><span>Open or download file</span></a> : <button type="button" className="creator-status-play" onClick={() => void playCreatorVideo(statusPlaylist[statusIndex])}><FileText size={30} /> Open file</button>}
                  <div className="creator-video-edit-overlay">{statusPlaylist[statusIndex].edit_settings?.sticker && <span>{statusPlaylist[statusIndex].edit_settings.sticker}</span>}{statusPlaylist[statusIndex].edit_settings?.text && <b>{statusPlaylist[statusIndex].edit_settings.text}</b>}{statusPlaylist[statusIndex].edit_settings?.caption && <small>{statusPlaylist[statusIndex].edit_settings.caption}</small>}</div>
                </div>
                <button type="button" className="creator-status-nav creator-status-next" onClick={() => { const next=statusIndex+1; if(next<statusPlaylist.length){setStatusIndex(next); void recordStatusView(statusPlaylist[next]); void playCreatorVideo(statusPlaylist[next]);} else setStatusViewerOpen(false); }} aria-label="Next status">›</button>
                <div className="creator-status-viewer-bottom"><div className="creator-status-caption"><b>{statusPlaylist[statusIndex].title}</b></div><div className="creator-status-reply-row"><form className="creator-status-reply-bar" onSubmit={event => void sendStatusReply(event, statusPlaylist[statusIndex])}><input value={statusReplyDraft} onChange={event => setStatusReplyDraft(event.target.value)} placeholder="Reply" aria-label="Reply privately to status" disabled={statusReplySending} /><button type="submit" disabled={!statusReplyDraft.trim() || statusReplySending} aria-label="Send private reply"><Send size={18}/></button></form><button type="button" className={"creator-status-like-button"+(statusPlaylist[statusIndex].liked?" liked":"")} onClick={() => void toggleLike(statusPlaylist[statusIndex])} aria-label="Like status"><Heart size={23} fill={statusPlaylist[statusIndex].liked ? "currentColor" : "none"} /></button></div><div className="creator-status-meta-row">{user?.id===statusPlaylist[statusIndex].user_id && <button type="button" onClick={() => void loadStatusActivity(statusPlaylist[statusIndex])}><Eye size={16}/>{statusViewCounts[statusPlaylist[statusIndex].id] ?? "Views"}</button>}<span>{statusPlaylist[statusIndex].likes || 0} likes</span></div>
                  {openComments[statusPlaylist[statusIndex].id] && <div className="creator-status-replies">{(comments[statusPlaylist[statusIndex].id] || []).map(comment => <p key={comment.id}><b>{comment.profiles?.display_name || comment.profiles?.username || "Creator"}</b> {comment.body}</p>)}<form onSubmit={event => {event.preventDefault();void addComment(statusPlaylist[statusIndex].id);}}><input value={commentDrafts[statusPlaylist[statusIndex].id] || ""} onChange={event => setCommentDrafts(current => ({...current,[statusPlaylist[statusIndex].id]:event.target.value}))} placeholder="Reply to status..." /><button><MessageCircle size={15} /></button></form></div>}
                </div>
                {statusActivityVideo && <div className="creator-status-activity-backdrop" onClick={() => setStatusActivityVideo(null)}><section className="creator-status-activity" onClick={event => event.stopPropagation()}><header><div><b>Status activity</b><small>{statusViewCounts[statusActivityVideo.id] ?? statusActivity.viewers.length} views · {statusActivity.likers.length} likes</small></div><button type="button" onClick={() => setStatusActivityVideo(null)}><X size={18} /></button></header>{statusActivityLoading ? <p>Loading activity…</p> : <><div className="creator-status-activity-tabs"><b>Viewed by ({statusActivity.viewers.length})</b><b>Liked ({statusActivity.likers.length})</b></div><div className="creator-status-activity-list">{statusActivity.viewers.map(row => <div key={"v"+row.id}><span className="creator-status-avatar">{row.viewer?.avatar_path ? <img src={getAvatarUrl(row.viewer.avatar_path)} alt="" /> : (row.viewer?.display_name || row.viewer?.username || "U").slice(0,1).toUpperCase()}</span><span><b>{row.viewer?.display_name || row.viewer?.username || "Lumen Play member"}</b><small className="lumen-username">@{row.viewer?.username || "member"}</small></span><time>{new Date(row.viewed_at).toLocaleString()}</time></div>)}</div><div className="creator-status-activity-list">{statusActivity.likers.map(row => <div key={"l"+row.id}><span className="creator-status-avatar">{row.liker?.avatar_path ? <img src={getAvatarUrl(row.liker.avatar_path)} alt="" /> : (row.liker?.display_name || row.liker?.username || "U").slice(0,1).toUpperCase()}</span><span><b>{row.liker?.display_name || row.liker?.username || "Lumen Play member"}</b><small className="lumen-username">@{row.liker?.username || "member"}</small></span><time>Liked {new Date(row.created_at).toLocaleString()}</time></div>)}</div></>}</section></div>}
              </div>,document.body)}
            </div>}
          </div>}
          {profileActionCreator && createPortal(<div className="creator-profile-action-overlay" role="dialog" aria-modal="true" onClick={() => { suppressProfileClick.current = false; setProfileActionCreator(null); }}><div className="creator-profile-action-card" onClick={event => event.stopPropagation()}><div><b>{profileActionCreator.display_name || profileActionCreator.username}</b><small className="lumen-username">@{profileActionCreator.username}</small></div><button onClick={() => { suppressProfileClick.current = false; setProfilePreview(profileActionCreator); setProfileActionCreator(null); }}><Eye size={17} /> Preview profile</button></div></div>, document.body)}
          {profileImageFullView && createPortal(<div role="dialog" aria-modal="true" aria-label="Full profile picture" onClick={() => setProfileImageFullView(null)} style={{ position: "fixed", inset: 0, zIndex: 10000, display: "flex", alignItems: "center", justifyContent: "center", padding: 20, background: "rgba(0,0,0,0.96)" }}><button type="button" aria-label="Close full profile picture" onClick={() => setProfileImageFullView(null)} style={{ position: "absolute", top: 18, right: 18, width: 42, height: 42, display: "grid", placeItems: "center", border: "1px solid rgba(255,255,255,0.25)", borderRadius: "50%", background: "rgba(255,255,255,0.1)", color: "#fff", cursor: "pointer" }}><X size={22} /></button><img src={profileImageFullView} alt="Full profile picture" onClick={event => event.stopPropagation()} draggable={false} style={{ display: "block", width: "auto", height: "auto", maxWidth: "92vw", maxHeight: "88vh", objectFit: "contain", borderRadius: 0 }} /></div>, document.body)}
          {profilePreview && createPortal(<div className="creator-profile-preview" role="dialog" aria-modal="true" aria-label="Creator profile preview" onClick={() => setProfilePreview(null)} style={profileImageFullView ? { display: "none" } : undefined}><div className="creator-profile-preview-card" onClick={event => event.stopPropagation()}><button type="button" className="creator-profile-preview-avatar" onClick={() => { const imageUrl = getAvatarUrl(profilePreview.avatar_path); if (imageUrl) setProfileImageFullView(imageUrl); }} disabled={!profilePreview.avatar_path} aria-label="View full profile picture" style={{ padding: 0, border: 0, cursor: profilePreview.avatar_path ? "zoom-in" : "default", font: "inherit" }}>{profilePreview.avatar_path ? <img draggable={false} onContextMenu={event => event.preventDefault()} src={getAvatarUrl(profilePreview.avatar_path)} alt="" /> : (profilePreview.display_name || profilePreview.username).slice(0, 1).toUpperCase()}</button><h2>{profilePreview.display_name || profilePreview.username}</h2><p className="lumen-username">@{profilePreview.username}</p><p className="creator-bio">{profilePreview.bio || "Lumen Play creator"}</p><div className="creator-profile-preview-links">{profilePreview.website && <a href={getSocialUrl(profilePreview.website, "website")} target="_blank" rel="noopener noreferrer"><Globe size={14} /> Website</a>}{profilePreview.social_links?.instagram && <a href={getSocialHref(profilePreview.social_links.instagram, "instagram")} target={isAndroidDevice() ? "_self" : "_blank"} rel="noopener noreferrer"><Instagram size={14} /> Instagram</a>}{profilePreview.social_links?.tiktok && <a href={getSocialHref(profilePreview.social_links.tiktok, "tiktok")} target={isAndroidDevice() ? "_self" : "_blank"} rel="noopener noreferrer">TikTok</a>}{profilePreview.social_links?.youtube && <a href={getSocialHref(profilePreview.social_links.youtube, "youtube")} target={isAndroidDevice() ? "_self" : "_blank"} rel="noopener noreferrer"><Youtube size={14} /> YouTube</a>}{profilePreview.social_links?.linkedin && <a href={getSocialHref(profilePreview.social_links.linkedin, "linkedin")} target={isAndroidDevice() ? "_self" : "_blank"} rel="noopener noreferrer"><Linkedin size={14} /> LinkedIn</a>}</div><span className="creator-profile-preview-hint">Tap outside to close</span></div></div>, document.body)}
          {postDeleteTarget && createPortal(<div className="creator-announcement-overlay creator-post-delete-overlay" role="dialog" aria-modal="true" aria-labelledby="creator-post-delete-title" onClick={() => !busy && setPostDeleteTarget(null)}><div className="creator-post-delete-card" onClick={event => event.stopPropagation()}><div className="creator-post-delete-icon"><Trash2 size={23} /></div><span className="eyebrow">POST REMOVAL</span><h2 id="creator-post-delete-title">Delete this post?</h2><p>This post will be permanently removed for everyone. This action cannot be undone.</p><div className="creator-post-delete-actions"><button type="button" className="creator-post-delete-cancel" onClick={() => setPostDeleteTarget(null)} disabled={busy}>Cancel</button><button type="button" className="creator-post-delete-confirm" onClick={() => void deletePost(postDeleteTarget, true)} disabled={busy}>{busy ? "Deleting…" : "Delete permanently"}</button></div></div></div>, document.body)}
          {expandedVideo && createPortal(<div className="creator-expanded-overlay" role="dialog" aria-modal="true" aria-label="Expanded video"><button className="creator-expanded-close" onClick={() => setExpandedVideo(null)} aria-label="Close expanded video"><X size={23} /></button><div className="creator-expanded-panel"><div className="creator-expanded-header"><div><b>{expandedVideo.title}</b><small className="lumen-username">@{expandedVideo.profiles?.username || "creator"}</small></div>{user?.id === expandedVideo.user_id && <button type="button" className="creator-expanded-delete" onClick={() => deletePost(expandedVideo)} disabled={busy}><Trash2 size={15} /> Delete post</button>}</div><div className="creator-video-media creator-expanded-media"><video controls autoPlay playsInline preload="auto" onPlay={event => { document.querySelectorAll("video").forEach(other => { if (other !== event.currentTarget) other.pause(); }); }} src={expandedVideo.playbackUrl} style={{ filter: getCreatorVideoFilter(expandedVideo.edit_settings?.filter) }} /><div className="creator-video-edit-overlay">{expandedVideo.edit_settings?.sticker && <span>{expandedVideo.edit_settings.sticker}</span>}{expandedVideo.edit_settings?.text && <b>{expandedVideo.edit_settings.text}</b>}{expandedVideo.edit_settings?.caption && <small>{expandedVideo.edit_settings.caption}</small>}</div></div><p>{expandedVideo.description}</p></div></div>, document.body)}
          {mode === "profile" && <div className="creator-video-grid">{videos.filter(video => video.user_id === user?.id).map(video => <article className="creator-video-card" key={video.id}>
            <div className="creator-video-player">{video.edit_settings?.post_type === "text" ? <div className="creator-status-text-post">{renderPostText(video.description)}</div> : video.mime_type.startsWith("image/") ? (video.playbackUrl ? <img className="creator-profile-post-image" src={video.playbackUrl} alt={video.title} loading="lazy" decoding="async" /> : <div className="creator-post-image-loading" role="status" aria-label="Loading image"><span className="loader-ring" /></div>) : video.mime_type.startsWith("video/") ? (video.playbackUrl ? <div className="creator-video-media"><video controls preload="metadata" onPlay={event => { document.querySelectorAll("video").forEach(other => { if (other !== event.currentTarget) other.pause(); }); }} src={video.playbackUrl} style={{ filter: getCreatorVideoFilter(video.edit_settings?.filter) }} /><div className="creator-video-edit-overlay">{video.edit_settings?.sticker && <span>{video.edit_settings.sticker}</span>}{video.edit_settings?.text && <b>{video.edit_settings.text}</b>}{video.edit_settings?.caption && <small>{video.edit_settings.caption}</small>}</div></div> : <span>Video unavailable</span>) : video.playbackUrl ? <a className="creator-post-open-media" href={video.playbackUrl} target="_blank" rel="noopener noreferrer" download={video.edit_settings?.file_name || video.title}><FileText size={18} /> {video.edit_settings?.file_name || video.title}</a> : <button type="button" className="creator-post-open-media" onClick={() => void playCreatorVideo(video)}><FileText size={18} /> Open file</button>}</div>
            <div className="creator-video-body"><b>{video.title}</b><button className="creator-video-author" onClick={() => video.profiles && openCreator(video.profiles)}>{video.profiles?.display_name || video.profiles?.username || "Creator"} · <span className="lumen-username">@{video.profiles?.username || "creator"}</span> · {formatSize(video.file_size)}</button><p>{renderPostText(video.description)}</p><div className="creator-video-actions"><button onClick={() => toggleLike(video)} className={video.liked ? "liked" : ""}><Heart size={15} fill={video.liked ? "currentColor" : "none"} /> {video.likes || 0}</button><button className="creator-comment-trigger" onClick={() => toggleComments(video.id)} aria-expanded={!!openComments[video.id]}><MessageCircle size={15} /> Comments <span className="creator-comment-count">{commentCounts[video.id] ?? 0}</span></button><button onClick={() => shareVideo(video)}><Share2 size={15} /> Share</button>{user?.id === video.user_id && <button onClick={() => deletePost(video)} disabled={busy}><Trash2 size={15} /> Delete</button>}{video.download_allowed && video.mime_type.startsWith("video/") && <button onClick={() => downloadVideo(video)} disabled={busy}><Download size={15} /> Save offline</button>}</div>
              {openComments[video.id] && <div className="creator-comments">{(comments[video.id] || []).map(comment => <p key={comment.id}><b>{comment.profiles?.display_name || comment.profiles?.username || "Creator"}</b> <small className="lumen-username">@{comment.profiles?.username || "creator"}</small> {comment.body}</p>)}
                <form onSubmit={event => { event.preventDefault(); addComment(video.id); }}><input value={commentDrafts[video.id] || ""} onChange={event => setCommentDrafts(current => ({ ...current, [video.id]: event.target.value }))} placeholder="Write a comment..." /><button><MessageCircle size={14} /></button></form>
              </div>}
            </div>
          </article>)}</div>}
        </>
      )}
      {installGuideOpen && <InstallGuide onClose={() => setInstallGuideOpen(false)} />}
    </section>
  );
}
