import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import InstallGuide from "./InstallGuide";
import { supabase } from "./supabaseClient";
import "./SettingsPanel.css";
import {
  AlertCircle, ArrowLeft, ArrowRight, Bell, Camera, Check, ChevronDown, CircleHelp, Database, Eye, EyeOff, Film,
  FileText, Globe, HardDrive, LockKeyhole, LogOut, MessageCircle, Monitor, Save, Search,
  Settings, ShieldCheck, Trash2, User, UserRound, X, Instagram, Youtube, Linkedin, Copy, Download
} from "lucide-react";

type Preferences = {
  appearance: { theme: "light" | "dark" };
  privacy: {
    whoCanMessage: "everyone" | "following" | "nobody";
    onlineStatus: boolean;
    readReceipts: boolean;
    profileVisibility: "public" | "private";
  };
  notifications: {
    messages: boolean;
    groups: boolean;
    posts: boolean;
    comments: boolean;
    sound: boolean;
    quietMode: boolean;
  };
  storage: { dataSaver: boolean };
  chat: {
    enterToSend: boolean;
    wallpaper: "default" | "sand" | "blue" | "plain" | "lavender" | "mint" | "rose" | "ocean" | "forest" | "midnight" | "sunset" | "paper";
    messagePreview: boolean;
    fontSize: "small" | "medium" | "large";
    autoDownload: boolean;
  };
};

const defaults: Preferences = {
  appearance: { theme: "light" },
  privacy: { whoCanMessage: "everyone", onlineStatus: true, readReceipts: true, profileVisibility: "public" },
  notifications: { messages: true, groups: true, posts: true, comments: true, sound: true, quietMode: false },
  storage: { dataSaver: true },
  chat: { enterToSend: true, wallpaper: "default", messagePreview: true, fontSize: "medium", autoDownload: true }
};

const sections = [
  { id: "privacy", label: "Privacy & Security", icon: ShieldCheck, description: "Control who can reach you and what others can see." },
  { id: "notifications", label: "Notifications", icon: Bell, description: "Choose which activity deserves an alert." },
  { id: "chat", label: "Chat Preferences", icon: MessageCircle, description: "Adjust how conversations look and behave." },
  { id: "storage", label: "Storage & Data", icon: HardDrive, description: "Review local storage and clear temporary app data." },
  { id: "account", label: "Personal Account", icon: UserRound, description: "Create or manage your Lumen Play creator account." },
  { id: "help", label: "Help & Support", icon: CircleHelp, description: "Get help or send a report to the Lumen Play admin." }
] as const;

type SectionId = typeof sections[number]["id"];

function mergePreferences(value: unknown): Preferences {
  const saved = value && typeof value === "object" ? value as Partial<Preferences> : {};
  return {
    appearance: { ...defaults.appearance, ...(saved.appearance || {}) },
    privacy: { ...defaults.privacy, ...(saved.privacy || {}) },
    notifications: { ...defaults.notifications, ...(saved.notifications || {}) },
    storage: { ...defaults.storage, ...(saved.storage || {}) },
    chat: { ...defaults.chat, ...(saved.chat || {}) }
  };
}

function formatBytes(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  return (value / Math.pow(1024, index)).toFixed(index ? 1 : 0) + " " + units[index];
}

export default function SettingsPanel({ onClose, installPrompt, appInstalled, onInstallPromptConsumed }: { onClose: () => void; installPrompt?: any; appInstalled?: boolean; onInstallPromptConsumed?: () => void }) {
  const [section, setSection] = useState<SectionId>("privacy");
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [mobileSectionOpen, setMobileSectionOpen] = useState(false);
  const [wallpaperGalleryOpen, setWallpaperGalleryOpen] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState({ username: "", display_name: "", bio: "", website: "", social_links: { instagram: "", tiktok: "", youtube: "", linkedin: "" }, avatar_path: "", is_deactivated: false, is_explore_visible: true });
  const [authMode, setAuthMode] = useState<"signup" | "signin">("signup");
  const [authUsername, setAuthUsername] = useState("");
  const [authDisplayName, setAuthDisplayName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [accountAction, setAccountAction] = useState<"hide" | "deactivate" | "delete" | null>(null);
  const [accountActionPassword, setAccountActionPassword] = useState("");
  const [accountActionError, setAccountActionError] = useState("");
  const [accountActionBusy, setAccountActionBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [preferences, setPreferences] = useState<Preferences>(defaults);
  const [postLifetime, setPostLifetime] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [clearCacheConfirmOpen, setClearCacheConfirmOpen] = useState(false);
  const [status, setStatus] = useState("");
  const [statusIsError, setStatusIsError] = useState(false);
  const [storageUsage, setStorageUsage] = useState("Checking…");
  const [reportType, setReportType] = useState<"problem" | "account">("problem");
  const [reportSubject, setReportSubject] = useState("");
  const [reportDetails, setReportDetails] = useState("");
  const [reportedUsername, setReportedUsername] = useState("");
  const [faqsOpen, setFaqsOpen] = useState<number[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<any[]>([]);
  const [blockQuery, setBlockQuery] = useState("");
  const [blockResults, setBlockResults] = useState<any[]>([]);
  const [blockLoading, setBlockLoading] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const activeSection = useMemo(() => sections.find(item => item.id === section) || sections[0], [section]);

  useEffect(() => {
    let alive = true;
    async function load() {
      setLoading(true);
      setStatus("");
      try {
        const { data: auth, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!alive) return;
        if (!auth.user) {
          setUser(null);
          setLoading(false);
          return;
        }
        setUser(auth.user);
        const [settingsResult, profileResult] = await Promise.all([
          supabase.from("lumen_play_settings").select("preferences,post_lifetime_hours").eq("user_id", auth.user.id).maybeSingle(),
          supabase.from("profiles").select("username,display_name,bio,website,social_links,avatar_path,is_deactivated,is_explore_visible").eq("id", auth.user.id).maybeSingle()
        ]);
        if (settingsResult.error) throw settingsResult.error;
        if (profileResult.error) throw profileResult.error;
        if (!alive) return;
        setPreferences(mergePreferences(settingsResult.data?.preferences));
        setPostLifetime(settingsResult.data?.post_lifetime_hours == null ? "" : String(settingsResult.data.post_lifetime_hours));
        setProfile({
          username: profileResult.data?.username || "",
          display_name: profileResult.data?.display_name || "",
          bio: profileResult.data?.bio || "",
          website: profileResult.data?.website || "",
          social_links: { instagram: profileResult.data?.social_links?.instagram || "", tiktok: profileResult.data?.social_links?.tiktok || "", youtube: profileResult.data?.social_links?.youtube || "", linkedin: profileResult.data?.social_links?.linkedin || "" },
          avatar_path: profileResult.data?.avatar_path || "",
          is_deactivated: !!profileResult.data?.is_deactivated,
          is_explore_visible: profileResult.data?.is_explore_visible !== false
        });
        await loadBlockedUsers(auth.user.id);
        await refreshStorageUsage();
      } catch (error) {
        if (alive) setStatus(error instanceof Error ? error.message : "Settings could not be loaded.");
      } finally {
        if (alive) setLoading(false);
      }
    }
    void load();
    return () => { alive = false; };
  }, []);

  async function loadBlockedUsers(userId: string) {
    const { data, error } = await supabase.from("lumen_play_blocked_users").select("blocked_user_id").eq("blocker_id", userId).order("created_at", { ascending: false });
    if (error) throw error;
    const ids = (data || []).map(item => item.blocked_user_id);
    if (!ids.length) {
      setBlockedUsers([]);
      return;
    }
    const { data: profiles, error: profileError } = await supabase.from("profiles").select("id,username,display_name").in("id", ids);
    if (profileError) throw profileError;
    const byId = new Map((profiles || []).map(item => [item.id, item]));
    setBlockedUsers(ids.map(id => byId.get(id)).filter(Boolean));
  }

  async function searchBlockedAccounts(value: string) {
    setBlockQuery(value);
    const term = value.trim().replace(/^@/, "");
    if (term.length < 2 || !user?.id) {
      setBlockResults([]);
      return;
    }
    setBlockLoading(true);
    const { data, error } = await supabase.from("profiles").select("id,username,display_name").ilike("username", "%" + term + "%").neq("id", user.id).limit(8);
    setBlockResults(error ? [] : (data || []).filter(profile => !blockedUsers.some(item => item.id === profile.id)));
    setBlockLoading(false);
  }

  async function blockAccount(profile: any) {
    if (!user?.id || busy) return;
    setBusy(true);
    setStatus("");
    const { error } = await supabase.from("lumen_play_blocked_users").insert({ blocker_id: user.id, blocked_user_id: profile.id });
    if (error && error.code !== "23505") setStatus(error.message);
    else {
      await loadBlockedUsers(user.id);
      setBlockQuery("");
      setBlockResults([]);
      setStatus("Account blocked.");
    }
    setBusy(false);
  }

  async function unblockAccount(profile: any) {
    if (!user?.id || busy) return;
    setBusy(true);
    setStatus("");
    const { error } = await supabase.from("lumen_play_blocked_users").delete().eq("blocker_id", user.id).eq("blocked_user_id", profile.id);
    if (error) setStatus(error.message);
    else {
      setBlockedUsers(current => current.filter(item => item.id !== profile.id));
      setStatus("Account unblocked.");
    }
    setBusy(false);
  }

  async function refreshStorageUsage() {
    try {
      const estimate = await navigator.storage?.estimate?.();
      setStorageUsage(formatBytes(estimate?.usage || 0) + " used of " + formatBytes(estimate?.quota || 0));
    } catch {
      setStorageUsage("Storage details are unavailable on this browser.");
    }
  }

  async function updatePreference<K extends keyof Preferences>(group: K, key: keyof Preferences[K], value: Preferences[K][keyof Preferences[K]]) {
    const previous = preferences;
    const next = { ...preferences, [group]: { ...preferences[group], [key]: value } } as Preferences;
    setPreferences(next);
    window.dispatchEvent(new CustomEvent("lumen-play-preferences-updated", { detail: next }));
    setBusy(true);
    setStatus("");
    setStatusIsError(false);
    try {
      const { data, error } = await supabase.rpc("save_lumen_play_preference", {
        p_group: group,
        p_key: key,
        p_value: value
      });
      if (error) throw error;
      const savedPreferences = mergePreferences(data || next);
      setPreferences(savedPreferences);
      window.dispatchEvent(new CustomEvent("lumen-play-preferences-updated", { detail: savedPreferences }));
      if (group === "privacy" && key === "profileVisibility" && user?.id) {
        const { error: visibilityError } = await supabase.from("profiles").update({ is_profile_private: value === "private" }).eq("id", user.id);
        if (visibilityError) {
          setStatusIsError(true);
          setStatus("Your preference was saved, but profile visibility could not be synchronized: " + visibilityError.message);
          return;
        }
      }
      setStatus("Preference saved to your account.");
    } catch (error) {
      setPreferences(previous);
      window.dispatchEvent(new CustomEvent("lumen-play-preferences-updated", { detail: previous }));
      setStatusIsError(true);
      setStatus(error instanceof Error ? error.message : "Could not save this preference.");
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    if (!user?.id) return;
    const username = profile.username.trim().toLowerCase().replace(/^@/, "");
    if (!/^[a-z0-9_]{3,24}$/.test(username)) {
      setStatus("Username must be 3–24 characters and use only letters, numbers or underscores.");
      return;
    }
    setBusy(true);
    setStatus("");
    try {
      const { error } = await supabase.from("profiles").update({
        username,
        display_name: profile.display_name.trim().slice(0, 60),
        bio: profile.bio.trim().slice(0, 240),
        website: profile.website.trim() || null,
        social_links: { instagram: profile.social_links.instagram.trim(), tiktok: profile.social_links.tiktok.trim(), youtube: profile.social_links.youtube.trim(), linkedin: profile.social_links.linkedin.trim() },
        is_profile_private: preferences.privacy.profileVisibility === "private"
      }).eq("id", user.id);
      if (error) throw error;
      setProfile(current => ({ ...current, username, display_name: profile.display_name.trim().slice(0, 60), bio: profile.bio.trim().slice(0, 240), website: profile.website.trim(), social_links: { instagram: profile.social_links.instagram.trim(), tiktok: profile.social_links.tiktok.trim(), youtube: profile.social_links.youtube.trim(), linkedin: profile.social_links.linkedin.trim() } }));
      setStatus("Profile details saved.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Your profile could not be updated.");
    } finally {
      setBusy(false);
    }
  }

  async function installPersonalApp() {
    if (appInstalled) {
      setStatus("Lumen Play is already installed on this device.");
      setStatusIsError(false);
      return;
    }
    const promptEvent = installPrompt;
    if (promptEvent && typeof promptEvent.prompt === "function") {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      onInstallPromptConsumed?.();
      setStatus(choice?.outcome === "accepted" ? "Lumen Play installation was accepted. Follow your browser prompt to finish." : "Installation was cancelled. You can install Lumen Play anytime from this button.");
      setStatusIsError(false);
      return;
    }
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (isIOS) {
      setInstallGuideOpen(true);
      return;
    }
    const isChrome = /chrome|crios/i.test(navigator.userAgent) && !/edg|opr/i.test(navigator.userAgent);
    setStatus(isChrome
        ? "To install Lumen Play, open your browser menu and choose Install app or Add to Home screen."
        : "To install Lumen Play, open this page in Chrome or your browser’s menu and choose Install app or Add to Home screen.");
    setStatusIsError(false);
  }

  async function copyPersonalProfileLink() {
    if (!profile.username) return;
    const url = window.location.origin + window.location.pathname + "?creator=" + encodeURIComponent(profile.username);
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Your public profile link has been copied.");
      setStatusIsError(false);
    } catch {
      setStatus(url);
      setStatusIsError(false);
    }
  }

  async function submitPersonalAccount(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    setStatusIsError(false);
    try {
      if (authMode === "signup") {
        const cleanUsername = authUsername.trim().toLowerCase();
        if (!/^[a-z0-9_]{3,24}$/.test(cleanUsername)) throw new Error("Username must be 3–24 characters and use only letters, numbers or underscores.");
        if (authDisplayName.trim().length < 2) throw new Error("Display name must contain at least 2 characters.");
        if (authPassword.length < 8) throw new Error("Password must contain at least 8 characters.");
        const { data: existing, error: lookupError } = await supabase.from("profiles").select("id").eq("username", cleanUsername).maybeSingle();
        if (lookupError) throw lookupError;
        if (existing) throw new Error("That username is already taken. Choose another one.");
        const { data, error } = await supabase.auth.signUp({ email: authEmail.trim(), password: authPassword, options: { data: { username: cleanUsername, display_name: authDisplayName.trim() } } });
        if (error) throw error;
        if (!data.session || !data.user) {
          setStatus("Your account request was accepted. Follow the email instructions if confirmation is required. Once signed in, this section will show your Personal Account controls.");
          return;
        }
        setUser(data.user);
        const { data: savedProfile, error: profileError } = await supabase.from("profiles").select("username,display_name,bio,website,social_links,avatar_path,is_deactivated,is_explore_visible").eq("id", data.user.id).maybeSingle();
        if (profileError) throw profileError;
        setProfile({ username: savedProfile?.username || cleanUsername, display_name: savedProfile?.display_name || authDisplayName.trim(), bio: savedProfile?.bio || "", website: savedProfile?.website || "", social_links: { instagram: savedProfile?.social_links?.instagram || "", tiktok: savedProfile?.social_links?.tiktok || "", youtube: savedProfile?.social_links?.youtube || "", linkedin: savedProfile?.social_links?.linkedin || "" }, avatar_path: savedProfile?.avatar_path || "", is_deactivated: !!savedProfile?.is_deactivated, is_explore_visible: savedProfile?.is_explore_visible !== false });
        setAuthPassword("");
        setStatus("Your Lumen Play account has been created.");
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword });
        if (error) throw error;
        if (!data.user) throw new Error("We could not verify this account.");
        setUser(data.user);
        const { data: savedProfile, error: profileError } = await supabase.from("profiles").select("username,display_name,bio,website,social_links,avatar_path,is_deactivated,is_explore_visible").eq("id", data.user.id).maybeSingle();
        if (profileError) throw profileError;
        setProfile({ username: savedProfile?.username || "", display_name: savedProfile?.display_name || "", bio: savedProfile?.bio || "", website: savedProfile?.website || "", social_links: { instagram: savedProfile?.social_links?.instagram || "", tiktok: savedProfile?.social_links?.tiktok || "", youtube: savedProfile?.social_links?.youtube || "", linkedin: savedProfile?.social_links?.linkedin || "" }, avatar_path: savedProfile?.avatar_path || "", is_deactivated: !!savedProfile?.is_deactivated, is_explore_visible: savedProfile?.is_explore_visible !== false });
        setAuthPassword("");
        setStatus("You are signed in. Your Personal Account controls are now available.");
      }
    } catch (error) {
      setStatusIsError(true);
      setStatus(error instanceof Error ? error.message : "Your account request could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadPersonalAvatar(file?: File) {
    if (!user?.id || !file) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) {
      setStatusIsError(true);
      setStatus("Choose a JPG, PNG, WebP or GIF image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setStatusIsError(true);
      setStatus("Profile photos must be 5 MB or smaller.");
      return;
    }
    setAvatarBusy(true);
    setStatus("");
    try {
      const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
      const path = user.id + "/" + crypto.randomUUID() + "." + extension;
      const { error: uploadError } = await supabase.storage.from("creator-avatars").upload(path, file, { contentType: file.type, cacheControl: "3600", upsert: false });
      if (uploadError) throw uploadError;
      const { error: updateError } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", user.id);
      if (updateError) {
        await supabase.storage.from("creator-avatars").remove([path]);
        throw updateError;
      }
      if (profile.avatar_path) await supabase.storage.from("creator-avatars").remove([profile.avatar_path]);
      setProfile(current => ({ ...current, avatar_path: path }));
      setStatus("Your profile picture has been updated.");
      setStatusIsError(false);
    } catch (error) {
      setStatusIsError(true);
      setStatus(error instanceof Error ? error.message : "Your profile picture could not be uploaded.");
    } finally {
      setAvatarBusy(false);
    }
  }

  async function confirmPersonalAccountAction(event: FormEvent) {
    event.preventDefault();
    if (!user?.email || !user.id || !accountAction || !accountActionPassword || accountActionBusy) return;
    setAccountActionBusy(true);
    setAccountActionError("");
    try {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({ email: user.email, password: accountActionPassword });
      if (authError || authData.user?.id !== user.id) throw new Error("Password verification failed. Check your password and try again.");
      if (accountAction === "delete") {
        const { error } = await supabase.functions.invoke("delete-account", { body: { password: accountActionPassword } });
        if (error) throw error;
        await supabase.auth.signOut({ scope: "local" });
        setUser(null);
        setAccountAction(null);
        setAccountActionPassword("");
        setStatus("Your Lumen Play account has been permanently deleted.");
        return;
      }
      const changes = accountAction === "hide" ? { is_explore_visible: false } : { is_deactivated: true, is_online: false };
      const { error } = await supabase.from("profiles").update(changes).eq("id", user.id);
      if (error) throw error;
      setProfile(current => ({ ...current, ...(accountAction === "hide" ? { is_explore_visible: false } : { is_deactivated: true }) }));
      setStatus(accountAction === "hide" ? "Your profile is now hidden from Explore. Your creator profile remains available elsewhere." : "Your account is deactivated. Your profile and content are preserved; sign in again and reactivate when you are ready.");
      setStatusIsError(false);
      setAccountAction(null);
      setAccountActionPassword("");
    } catch (error) {
      setAccountActionError(error instanceof Error ? error.message : "This account action could not be completed.");
    } finally {
      setAccountActionBusy(false);
    }
  }

  async function updatePersonalAccountVisibility(visible: boolean) {
    if (!user?.id || busy) return;
    setBusy(true);
    setStatus("");
    const { error } = await supabase.from("profiles").update({ is_explore_visible: visible }).eq("id", user.id);
    if (error) {
      setStatusIsError(true);
      setStatus(error.message);
    } else {
      setProfile(current => ({ ...current, is_explore_visible: visible }));
      setStatus(visible ? "Your profile is visible in Explore again." : "Your profile is hidden from Explore.");
      setStatusIsError(false);
    }
    setBusy(false);
  }

  async function reactivatePersonalAccount() {
    if (!user?.id || busy) return;
    setBusy(true);
    setStatus("");
    const { error } = await supabase.from("profiles").update({ is_deactivated: false }).eq("id", user.id);
    if (error) {
      setStatusIsError(true);
      setStatus(error.message);
    } else {
      setProfile(current => ({ ...current, is_deactivated: false }));
      setStatus("Your account is active again.");
      setStatusIsError(false);
    }
    setBusy(false);
  }

  async function savePostLifetime(event: FormEvent) {
    event.preventDefault();
    const hours = postLifetime.trim() ? Number(postLifetime) : null;
    if (hours !== null && (!Number.isInteger(hours) || hours < 1 || hours > 8760)) {
      setStatus("Enter a whole number from 1 to 8760, or leave it empty for no expiry.");
      return;
    }
    setBusy(true);
    setStatus("");
    try {
      const { error } = await supabase.rpc("save_lumen_play_settings", { p_post_lifetime_hours: hours });
      if (error) throw error;
      setStatus("Post duration saved.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Post duration could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function clearTemporaryData() {
    if (busy) return;
    setClearCacheConfirmOpen(false);
    setBusy(true);
    setStatus("");
    try {
      const cacheNames = await caches.keys();
      const lumenCaches = cacheNames.filter(name => name.toLowerCase().includes("lumen"));
      await Promise.all(lumenCaches.map(name => caches.delete(name)));
      const databases = await indexedDB.databases?.();
      const lumenDatabases = (databases || []).map(item => item.name).filter((name): name is string => !!name && name.toLowerCase().includes("lumen") && name.toLowerCase().includes("cache"));
      await Promise.all(lumenDatabases.map(name => new Promise<void>(resolve => {
        const request = indexedDB.deleteDatabase(name);
        request.onsuccess = () => resolve();
        request.onerror = () => resolve();
        request.onblocked = () => resolve();
      })));
      await refreshStorageUsage();
      setStatus("Temporary cached data cleared. Your account content was kept.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Temporary data could not be cleared.");
    } finally {
      setBusy(false);
    }
  }

  async function sendReport(event: FormEvent) {
    event.preventDefault();
    if (!user?.id || busy) return;
    const subject = reportSubject.trim();
    const details = reportDetails.trim();
    if (subject.length < 3 || details.length < 10) {
      setStatusIsError(true);
      setStatus("Add a clear subject and at least 10 characters of detail.");
      return;
    }
    setBusy(true);
    setStatus("");
    setStatusIsError(false);
    try {
      let reportedUserId: string | null = null;
      if (reportType === "account") {
        const username = reportedUsername.trim().replace(/^@/, "");
        if (username.length < 2) throw new Error("Enter the username of the account you are reporting.");
        const { data, error } = await supabase.from("profiles").select("id").ilike("username", username).maybeSingle();
        if (error) throw error;
        if (!data) throw new Error("That username could not be found.");
        if (data.id === user.id) throw new Error("You cannot report your own account.");
        reportedUserId = data.id;
      }
      const { error } = await supabase.from("lumen_play_reports").insert({
        reporter_id: user.id,
        report_type: reportType,
        subject,
        details,
        reported_user_id: reportedUserId
      });
      if (error) throw error;
      setReportSubject("");
      setReportDetails("");
      setReportedUsername("");
      setStatus("Your report has been submitted to the in-app support queue.");
    } catch (error) {
      setStatusIsError(true);
      setStatus(error instanceof Error ? error.message : "Your report could not be submitted.");
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!currentPassword || !newPassword || !confirmNewPassword) {
      setStatusIsError(true);
      setStatus("Complete all password fields.");
      return;
    }
    if (newPassword.length < 8) {
      setStatusIsError(true);
      setStatus("Your new password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setStatusIsError(true);
      setStatus("The new passwords do not match.");
      return;
    }
    if (currentPassword === newPassword) {
      setStatusIsError(true);
      setStatus("Choose a new password that is different from your current one.");
      return;
    }
    setBusy(true);
    setStatus("");
    setStatusIsError(false);
    try {
      const { data, error } = await supabase.functions.invoke("lumen-play-change-password", {
        body: { currentPassword, newPassword }
      });
      if (error) {
        let message = error.message || "Your password could not be changed.";
        try {
          const details = await error.context?.json?.();
          if (details?.error) message = details.error;
        } catch {}
        throw new Error(message);
      }
      if (!data?.success) throw new Error(data?.error || "Your password could not be changed.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setStatus(data.changesUsed === 2
        ? "Password changed successfully. You have used both changes; password changes are locked for two months."
        : "Password changed successfully. You have one password change remaining in this cycle.");
    } catch (error) {
      setStatusIsError(true);
      setStatus(error instanceof Error ? error.message : "Your password could not be changed.");
    } finally {
      setBusy(false);
    }
  }

  async function requestPasswordReset() {
    if (!user?.email) {
      setStatus("No email address is attached to this account.");
      return;
    }
    setBusy(true);
    setStatus("");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(user.email, { redirectTo: window.location.origin + window.location.pathname });
      if (error) throw error;
      setStatus("Password recovery email requested. Check your inbox.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Password recovery could not be started.");
    } finally {
      setBusy(false);
    }
  }

  async function signOutOtherSessions() {
    if (!window.confirm("Sign out of every other device and browser, keeping this one signed in?")) return;
    setBusy(true);
    setStatus("");
    try {
      const { error } = await supabase.auth.signOut({ scope: "others" });
      if (error) throw error;
      setStatus("Other sessions have been signed out.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Other sessions could not be signed out.");
    } finally {
      setBusy(false);
    }
  }

  async function signOutCurrentSession() {
    if (!window.confirm("Sign out of Lumen Play on this device?")) return;
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) setStatus(error.message);
    else {
      setUser(null);
      setProfile({ username: "", display_name: "", bio: "", website: "", avatar_path: "", is_deactivated: false, is_explore_visible: true });
      setSection("account");
      setStatus("You have signed out. You can sign in or create an account from Personal Account.");
    }
  }

  function toggleFaq(index: number) {
    setFaqsOpen(current => current.includes(index) ? current.filter(item => item !== index) : [...current, index]);
  }

  const toggle = (label: string, value: boolean, onChange: (next: boolean) => void, note?: string) => (
    <div className="lp-settings-row">
      <div><b>{label}</b>{note && <small>{note}</small>}</div>
      <button type="button" className={"lp-settings-toggle " + (value ? "is-on" : "")} aria-pressed={value} onClick={() => onChange(!value)} disabled={busy}><span /></button>
    </div>
  );

  return (
    <main className="lumen-settings-page lp-settings-v2" role="dialog" aria-modal="true" aria-label="Lumen Play settings">
      <header className="lumen-settings-page-top">
        <div className="lumen-settings-brand"><span><Settings size={19} /></span><div><b>LUMEN PLAY</b><small>PERSONAL CONTROL CENTRE</small></div></div>
        <button className="lumen-settings-close" onClick={onClose} aria-label="Close settings"><X size={19} /></button>
      </header>
      <div className="lp-settings-layout">
        <aside className={"lp-settings-sidebar " + (mobileSectionOpen ? "mobile-hidden" : "")}>
          <div className="lumen-settings-page-intro"><span className="lumen-settings-kicker">YOUR SPACE · YOUR RULES</span><h1>Settings</h1><p>Manage your privacy, experience and account.</p></div>
          <nav>
            {sections.map(item => {
              const Icon = item.icon;
              return <button key={item.id} className={section === item.id ? "active" : ""} onClick={() => { setSection(item.id); setStatus(""); setMobileSectionOpen(true); }}><Icon size={17} /><span>{item.label}</span><ArrowRight size={14} /></button>;
            })}
          </nav>
        </aside>
        <section className={"lp-settings-main " + (mobileSectionOpen ? "mobile-section-open" : "mobile-section-hidden")}>
          <div className="lp-settings-heading"><button type="button" className="lp-settings-mobile-back" onClick={() => { setMobileSectionOpen(false); setStatus(""); }} aria-label="Back to settings categories"><ArrowLeft size={18} /><span>Settings</span></button><div><span className="lumen-settings-kicker">CONTROL CENTRE</span><h2>{activeSection.label}</h2><p>{activeSection.description}</p></div></div>
          {loading ? <div className="lumen-settings-page-card lumen-settings-state-card"><span className="lumen-settings-loader" /><h2>Loading settings</h2><p>Checking your account and preferences…</p></div> : <>
            {section === "privacy" && <>
              <section className="lumen-settings-page-card lp-settings-card">
                <div className="lumen-settings-section-title"><span className="lumen-settings-card-icon"><ShieldCheck size={19} /></span><div><b>Who can contact you</b><p>Choose who can start a private conversation with you.</p></div></div>
                <label className="lp-settings-field">Allow messages from<select value={preferences.privacy.whoCanMessage} disabled={busy} onChange={event => void updatePreference("privacy", "whoCanMessage", event.target.value as Preferences["privacy"]["whoCanMessage"])}><option value="everyone">Everyone</option><option value="following">Creators I follow</option><option value="nobody">Nobody</option></select></label>
                <p className="lumen-settings-note">This preference is saved to your account. Blocking an account still takes priority over this setting.</p>
              </section>
              <section className="lumen-settings-page-card lp-settings-card">
                <div className="lumen-settings-section-title"><span className="lumen-settings-card-icon"><Eye size={19} /></span><div><b>Visibility and privacy</b><p>Manage your presence and profile visibility.</p></div></div>
                {toggle("Show my online status", preferences.privacy.onlineStatus, value => void updatePreference("privacy", "onlineStatus", value), "When off, your profile should not advertise your online presence.")}
                {toggle("Read receipts", preferences.privacy.readReceipts, value => void updatePreference("privacy", "readReceipts", value), "Control whether your chats share read status.")}
                <label className="lp-settings-field">Profile visibility<select value={preferences.privacy.profileVisibility} disabled={busy} onChange={event => void updatePreference("privacy", "profileVisibility", event.target.value as Preferences["privacy"]["profileVisibility"])}><option value="public">Public</option><option value="private">Private</option></select></label>
              </section>
              <section className="lumen-settings-page-card lp-settings-card">
                <div className="lumen-settings-section-title"><span className="lumen-settings-card-icon"><LockKeyhole size={19} /></span><div><b>Change password</b><p>Update your account password securely.</p></div></div>
                <form className="lp-settings-password-form" onSubmit={changePassword}>
                  <label className="lp-settings-field">Current password<span className="lp-settings-password-input"><input type={showCurrentPassword ? "text" : "password"} autoComplete="current-password" value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} placeholder="Enter current password" disabled={busy} /><button type="button" onClick={() => setShowCurrentPassword(value => !value)} aria-label={showCurrentPassword ? "Hide current password" : "Show current password"} disabled={busy}>{showCurrentPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>
                  <label className="lp-settings-field">New password<span className="lp-settings-password-input"><input type={showNewPassword ? "text" : "password"} autoComplete="new-password" value={newPassword} onChange={event => setNewPassword(event.target.value)} placeholder="At least 8 characters" disabled={busy} /><button type="button" onClick={() => setShowNewPassword(value => !value)} aria-label={showNewPassword ? "Hide new password" : "Show new password"} disabled={busy}>{showNewPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>
                  <label className="lp-settings-field">Confirm new password<span className="lp-settings-password-input"><input type={showConfirmPassword ? "text" : "password"} autoComplete="new-password" value={confirmNewPassword} onChange={event => setConfirmNewPassword(event.target.value)} placeholder="Re-enter new password" disabled={busy} /><button type="button" onClick={() => setShowConfirmPassword(value => !value)} aria-label={showConfirmPassword ? "Hide confirmation password" : "Show confirmation password"} disabled={busy}>{showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>
                  <p className="lumen-settings-note">You can successfully change your password twice per cycle. After the second change, password changes are locked for two months. Your allowance then resets automatically.</p>
                  <button className="lumen-settings-primary" type="submit" disabled={busy}>{busy ? "Updating password…" : "Update password"}</button>
                </form>
              </section>
              <section className="lumen-settings-page-card lp-settings-card">
                <div className="lumen-settings-section-title"><span className="lumen-settings-card-icon"><LockKeyhole size={19} /></span><div><b>Blocked accounts</b><p>Manage accounts you have already blocked.</p></div></div>
                <label className="lp-settings-field">Find an account to block<input value={blockQuery} onChange={event => void searchBlockedAccounts(event.target.value)} placeholder="Search by username" /></label>
                {blockLoading && <p className="lumen-settings-block-hint">Searching accounts…</p>}
                {!!blockResults.length && <div className="lumen-settings-block-results">{blockResults.map(person => <div className="lumen-settings-block-person" key={person.id}><span><b>{person.display_name || person.username}</b><small>@{person.username}</small></span><button type="button" onClick={() => void blockAccount(person)} disabled={busy}>Block</button></div>)}</div>}
                <div className="lumen-settings-blocked-list"><div className="lumen-settings-blocked-heading"><b>People you’ve blocked</b><span>{blockedUsers.length}</span></div>
                  {blockedUsers.length ? blockedUsers.map(person => <div className="lumen-settings-block-person" key={person.id}><span><b>{person.display_name || person.username}</b><small>@{person.username}</small></span><button type="button" className="lumen-settings-unblock" onClick={() => void unblockAccount(person)} disabled={busy}>Unblock</button></div>) : <p className="lumen-settings-block-empty">You haven’t blocked anyone.</p>}
                </div>
              </section>
            </>}
            {section === "notifications" && <section className="lumen-settings-page-card lp-settings-card">
              <div className="lumen-settings-section-title"><span className="lumen-settings-card-icon"><Bell size={19} /></span><div><b>Notification controls</b><p>Choose which updates you want to receive.</p></div></div>
              {toggle("Private messages", preferences.notifications.messages, value => void updatePreference("notifications", "messages", value))}
              {toggle("Group activity", preferences.notifications.groups, value => void updatePreference("notifications", "groups", value))}
              {toggle("Creator posts", preferences.notifications.posts, value => void updatePreference("notifications", "posts", value))}
              {toggle("Comments and replies", preferences.notifications.comments, value => void updatePreference("notifications", "comments", value))}
              {toggle("Notification sounds", preferences.notifications.sound, value => void updatePreference("notifications", "sound", value))}
              {toggle("Quiet mode", preferences.notifications.quietMode, value => void updatePreference("notifications", "quietMode", value), "Save your preference to silence supported in-app notifications.")}
            </section>}
            {section === "chat" && <>
              <section className="lumen-settings-page-card lp-settings-card">
                <div className="lumen-settings-section-title"><span className="lumen-settings-card-icon"><MessageCircle size={19} /></span><div><b>Message behaviour</b><p>Set your preferred way to write and read messages.</p></div></div>
                {toggle("Enter key sends messages", preferences.chat.enterToSend, value => void updatePreference("chat", "enterToSend", value))}
                {toggle("Show message previews", preferences.chat.messagePreview, value => void updatePreference("chat", "messagePreview", value))}
                {toggle("Auto-download media", preferences.chat.autoDownload, value => void updatePreference("chat", "autoDownload", value), "Controls automatic media downloads where supported.")}
                <label className="lp-settings-field">Message text size<select value={preferences.chat.fontSize} disabled={busy} onChange={event => void updatePreference("chat", "fontSize", event.target.value as Preferences["chat"]["fontSize"])}><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select></label>
                <div className="lp-chat-wallpaper-picker">
                  <div className="lp-chat-wallpaper-heading"><b>Chat wallpaper</b><span>Choose a background for your private conversations.</span></div>
                  {(() => {
                    const themes = [
                      { id: "default", name: "Lumen default", preview: "linear-gradient(135deg,#f5f0e8,#e8e1d6)" },
                      { id: "sand", name: "Warm sand", preview: "#f3eadc" },
                      { id: "blue", name: "Soft blue", preview: "#eaf2fb" },
                      { id: "plain", name: "Plain", preview: "#ffffff" },
                      { id: "lavender", name: "Lavender", preview: "linear-gradient(135deg,#eee8ff,#dcd2f5)" },
                      { id: "mint", name: "Mint", preview: "linear-gradient(135deg,#e5f5ec,#ccebdc)" },
                      { id: "rose", name: "Rose", preview: "linear-gradient(135deg,#fff0f1,#f5d9df)" },
                      { id: "ocean", name: "Ocean", preview: "linear-gradient(135deg,#dceff5,#b9dce8)" },
                      { id: "forest", name: "Forest", preview: "linear-gradient(135deg,#e5eee4,#c7d9c5)" },
                      { id: "midnight", name: "Midnight", preview: "linear-gradient(135deg,#28334b,#151d30)" },
                      { id: "sunset", name: "Sunset", preview: "linear-gradient(135deg,#ffe0c2,#f3b6a4)" },
                      { id: "paper", name: "Soft paper", preview: "repeating-linear-gradient(0deg,#f7f4ec,#f7f4ec 13px,#eee9de 14px)" }
                    ] as const;
                    const selected = themes.find(theme => theme.id === preferences.chat.wallpaper) || themes[0];
                    return wallpaperGalleryOpen ? <div className="lp-chat-wallpaper-gallery">
                      <button className="lp-chat-wallpaper-back" type="button" onClick={() => setWallpaperGalleryOpen(false)}><ArrowLeft size={15} /> Back to chat preferences</button>
                      <div className="lp-chat-wallpaper-options">
                        {themes.map(theme => <button key={theme.id} type="button" disabled={busy} onClick={() => void updatePreference("chat", "wallpaper", theme.id)} aria-pressed={preferences.chat.wallpaper === theme.id} className={preferences.chat.wallpaper === theme.id ? "active" : ""}>
                          <span className="lp-chat-wallpaper-swatch" style={{ background: theme.preview }} />
                          <span className="lp-chat-wallpaper-name">{theme.name}{preferences.chat.wallpaper === theme.id && <Check size={14} />}</span>
                        </button>)}
                      </div>
                    </div> : <div className="lp-chat-wallpaper-current">
                      <button type="button" className="lp-chat-wallpaper-current-card" disabled={busy} onClick={() => void updatePreference("chat", "wallpaper", "default")} aria-pressed={preferences.chat.wallpaper === "default"}>
                        <span className="lp-chat-wallpaper-current-swatch" style={{ background: selected.preview }} />
                        <span><b>{selected.name}</b><small>Current chat background</small></span>
                        {preferences.chat.wallpaper === "default" && <Check size={16} />}
                      </button>
                      <button type="button" className="lp-chat-wallpaper-more" onClick={() => setWallpaperGalleryOpen(true)}><span>More backgrounds</span><ArrowRight size={16} /></button>
                    </div>;
                  })()}
                </div>
              </section>
              <section className="lumen-settings-page-card lp-settings-card">
                <div className="lumen-settings-section-title"><span className="lumen-settings-card-icon"><Film size={19} /></span><div><b>Creator post duration</b><p>Choose how long each new status remains visible. Existing statuses keep their original expiry.</p></div></div>
                <form className="lumen-settings-form" onSubmit={savePostLifetime}>
                  <label>Post expiry duration <span className="lumen-settings-label-note">Whole number of hours; leave empty for no expiry</span><input type="number" min="1" max="8760" step="1" value={postLifetime} onChange={event => setPostLifetime(event.target.value)} placeholder="No expiry" /></label>
                  <div className="lumen-settings-presets"><button type="button" onClick={() => setPostLifetime("24")}>24 hours</button><button type="button" onClick={() => setPostLifetime("168")}>7 days</button><button type="button" onClick={() => setPostLifetime("")}>No expiry</button></div>
                  <button className="lumen-settings-primary" type="submit" disabled={busy}><Save size={15} /> Save post duration</button>
                </form>
              </section>
            </>}
            {section === "storage" && <section className="lumen-settings-page-card lp-settings-card">
              <div className="lumen-settings-section-title"><span className="lumen-settings-card-icon"><Database size={19} /></span><div><b>Storage overview</b><p>Review this browser’s local Lumen Play storage.</p></div></div>
              <div className="lp-settings-storage-value"><HardDrive size={22} /><b>{storageUsage}</b></div>
              {toggle("Data saver", preferences.storage.dataSaver, value => void updatePreference("storage", "dataSaver", value), "Reduce optional data use during calls and media previews where supported.")}
              <button className="lumen-settings-primary" onClick={() => void refreshStorageUsage()}><Search size={15} /> Refresh usage</button>
              <div className="lp-settings-storage-action"><div><b>Clear temporary cached data</b><small>Removes temporary app caches only. Your account, messages and saved videos are kept.</small></div><button className="lp-settings-danger" onClick={() => setClearCacheConfirmOpen(true)} disabled={busy}><Trash2 size={15} /> Clear cache</button></div>
              <p className="lumen-settings-note">Downloaded video files are managed by your browser or device. This panel will not delete files outside Lumen Play’s own caches.</p>
            </section>}
            {section === "account" && <>
              {!user ? <section className="lumen-settings-page-card lp-settings-card lp-personal-auth-card">
                <div className="lumen-settings-section-title"><span className="lumen-settings-card-icon"><UserRound size={19} /></span><div><b>{authMode === "signup" ? "Create your Lumen Play account" : "Welcome back"}</b><p>{authMode === "signup" ? "Set up your creator identity and start building your profile." : "Sign in to access your Personal Account settings."}</p></div></div>
                <div className="lp-personal-auth-switch"><button type="button" className={authMode === "signup" ? "active" : ""} onClick={() => { setAuthMode("signup"); setStatus(""); }}>Create account</button><button type="button" className={authMode === "signin" ? "active" : ""} onClick={() => { setAuthMode("signin"); setStatus(""); }}>Sign in</button></div>
                <form className="lumen-settings-form" onSubmit={submitPersonalAccount}>
                  {authMode === "signup" && <>
                    <label>Username<input required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" value={authUsername} onChange={event => setAuthUsername(event.target.value.toLowerCase())} placeholder="your_username" /></label>
                    <label>Display name<input required minLength={2} maxLength={60} value={authDisplayName} onChange={event => setAuthDisplayName(event.target.value)} placeholder="Your name" /></label>
                  </>}
                  <label>Email address<input required type="email" autoComplete="email" value={authEmail} onChange={event => setAuthEmail(event.target.value)} placeholder="you@example.com" /></label>
                  <label>Password<input required minLength={authMode === "signup" ? 8 : 1} type="password" autoComplete={authMode === "signup" ? "new-password" : "current-password"} value={authPassword} onChange={event => setAuthPassword(event.target.value)} placeholder={authMode === "signup" ? "At least 8 characters" : "Enter your password"} /></label>
                  <button className="lumen-settings-primary" type="submit" disabled={busy}>{busy ? "Please wait…" : authMode === "signup" ? "Create my account" : "Sign in"}</button>
                </form>
                <p className="lumen-settings-note">You can also create or manage your creator profile from the Creators page. Once you sign in here, these account options replace the sign-in form.</p>
              </section> : <>
                <section className="lumen-settings-page-card lp-settings-card lp-personal-profile-card">
                  <div className="lumen-settings-section-title"><span className="lumen-settings-card-icon"><User size={19} /></span><div><b>Your creator identity</b><p>Manage the same profile shown on your Creators page.</p></div></div>
                  <div className="lp-personal-avatar-row">
                    <div className="lp-personal-avatar">{profile.avatar_path ? <img src={supabase.storage.from("creator-avatars").getPublicUrl(profile.avatar_path).data.publicUrl} alt="Your profile" /> : <span>{(profile.display_name || profile.username || "U").slice(0,1).toUpperCase()}</span>}</div>
                    <div><b>Profile picture</b><small>JPG, PNG, WebP or GIF · up to 5 MB</small><label className="lp-personal-upload"><Camera size={15} /> {avatarBusy ? "Uploading…" : "Upload picture"}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={avatarBusy} onChange={event => { void uploadPersonalAvatar(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label></div>
                  </div>
                  <form className="lumen-settings-form" onSubmit={saveProfile}>
                    <label>Username<input value={profile.username} onChange={event => setProfile(current => ({ ...current, username: event.target.value }))} placeholder="username" maxLength={24} required /></label>
                    <label>Display name<input value={profile.display_name} onChange={event => setProfile(current => ({ ...current, display_name: event.target.value }))} placeholder="Your display name" maxLength={60} required /></label>
                    <label>Bio<textarea value={profile.bio} onChange={event => setProfile(current => ({ ...current, bio: event.target.value }))} placeholder="A short description" maxLength={240} rows={3} /></label>
                    <label>Website<input value={profile.website} onChange={event => setProfile(current => ({ ...current, website: event.target.value }))} placeholder="https://example.com" /></label>
                    <label>Instagram<input value={profile.social_links.instagram} onChange={event => setProfile(current => ({ ...current, social_links: { ...current.social_links, instagram: event.target.value } }))} placeholder="Instagram profile URL or username" /></label>
                    <label>TikTok<input value={profile.social_links.tiktok} onChange={event => setProfile(current => ({ ...current, social_links: { ...current.social_links, tiktok: event.target.value } }))} placeholder="TikTok profile URL or username" /></label>
                    <label>YouTube<input value={profile.social_links.youtube} onChange={event => setProfile(current => ({ ...current, social_links: { ...current.social_links, youtube: event.target.value } }))} placeholder="YouTube channel URL" /></label>
                    <label>LinkedIn<input value={profile.social_links.linkedin} onChange={event => setProfile(current => ({ ...current, social_links: { ...current.social_links, linkedin: event.target.value } }))} placeholder="LinkedIn profile URL" /></label>
                    <button type="button" className="lp-personal-copy-link" onClick={() => void copyPersonalProfileLink()} disabled={!profile.username}><Copy size={15} /> Copy public profile link</button>
                    <button type="button" className="lp-personal-install-button" onClick={() => void installPersonalApp()} disabled={!!appInstalled}><Download size={16} /> {appInstalled ? "App installed" : installPrompt ? "Install Lumen Play" : "Install App"}</button>
                    <button className="lumen-settings-primary" type="submit" disabled={busy}><Save size={15} /> Save profile</button>
                  </form>
                </section>
                <section className="lumen-settings-page-card lp-settings-card">
                  <div className="lumen-settings-section-title"><span className="lumen-settings-card-icon"><Eye size={19} /></span><div><b>Creator visibility</b><p>Choose whether your creator profile appears in Explore.</p></div></div>
                  <div className="lp-settings-account-state"><div><b>{profile.is_explore_visible ? "Visible in Explore" : "Hidden from Explore"}</b><small>{profile.is_explore_visible ? "Your profile can appear in the Explore creator list." : "Your profile is excluded from the Explore creator list."}</small></div><button type="button" className="lumen-settings-switch" disabled={busy || profile.is_deactivated} onClick={() => profile.is_explore_visible ? (setAccountAction("hide"), setAccountActionPassword(""), setAccountActionError("")) : void updatePersonalAccountVisibility(true)}>{profile.is_explore_visible ? <><EyeOff size={15} /> Hide from Explore</> : <><Eye size={15} /> Show in Explore</>}</button></div>
                </section>
                <section className="lumen-settings-page-card lp-settings-card">
                  <div className="lumen-settings-section-title"><span className="lumen-settings-card-icon"><ShieldCheck size={19} /></span><div><b>Account status</b><p>Temporarily deactivate or permanently remove your account.</p></div></div>
                  <div className="lp-settings-account-state"><div><b>{profile.is_deactivated ? "Account deactivated" : "Account active"}</b><small>{profile.is_deactivated ? "Your creator account is currently inactive." : "Your account is active and available."}</small></div>{profile.is_deactivated && <button type="button" className="lumen-settings-primary" onClick={() => void reactivatePersonalAccount()} disabled={busy}>Reactivate account</button>}</div>
                  {!profile.is_deactivated && <button type="button" className="lp-settings-danger" onClick={() => { setAccountAction("deactivate"); setAccountActionPassword(""); setAccountActionError(""); }}><ShieldCheck size={15} /> Deactivate account</button>}
                  <div className="lp-settings-account-danger"><div><b>Delete account permanently</b><small>This cannot be undone. Your creator account and associated cloud content will be removed.</small></div><button type="button" className="lp-settings-danger" onClick={() => { setAccountAction("delete"); setAccountActionPassword(""); setAccountActionError(""); }}><Trash2 size={15} /> Delete account</button></div>
                </section>
                <section className="lumen-settings-page-card lp-settings-card">
                  <div className="lumen-settings-section-title"><span className="lumen-settings-card-icon"><Monitor size={19} /></span><div><b>Sessions and account access</b><p>Manage the devices signed in to your account.</p></div></div>
                  <div className="lp-settings-session"><Monitor size={19} /><div><b>This device</b><small>{user.email || "Signed-in account"}</small></div><span>Active</span></div>
                  <button className="lumen-settings-switch" onClick={() => void signOutOtherSessions()} disabled={busy}><LogOut size={16} /> Sign out other sessions <ArrowRight size={16} /></button>
                  <button className="lumen-settings-switch" onClick={() => void requestPasswordReset()} disabled={busy}><LockKeyhole size={16} /> Send password recovery email <ArrowRight size={16} /></button>
                  <button className="lp-settings-danger" onClick={() => void signOutCurrentSession()}><LogOut size={15} /> Sign out</button>
                </section>
              </>}
            </>}
            {section === "help" && <>
              <section className="lumen-settings-page-card lp-settings-card">
                <div className="lumen-settings-section-title"><span className="lumen-settings-card-icon"><CircleHelp size={19} /></span><div><b>Frequently asked questions</b><p>Quick answers about your Lumen Play account.</p></div></div>
                {[
                  ["How do I manage my account?", "Open Account Management to edit your profile, request a password recovery email, or sign out other sessions."],
                  ["How do I protect my privacy?", "Use Privacy & Security to adjust contact permissions, online visibility, read receipts and profile visibility. Blocking remains available in the Chat controls."],
                  ["How do I clear app storage?", "Open Storage & Data and choose Clear cache. This removes temporary browser caches without deleting your account or saved videos."],
                  ["How do I report a problem or account?", "Choose the relevant report type below, provide details and submit. The report is stored securely and the admin account receives an in-app notification."]
                ].map(([question, answer], index) => <div className="lp-settings-faq" key={question}><button onClick={() => toggleFaq(index)}><b>{question}</b><ChevronDown size={17} /></button>{faqsOpen.includes(index) && <p>{answer}</p>}</div>)}
              </section>
              <section className="lumen-settings-page-card lp-settings-card">
                <div className="lumen-settings-section-title"><span className="lumen-settings-card-icon"><Settings size={19} /></span><div><b>About Lumen Play</b><p>Watch Beyond.</p></div></div>
                <div className="lp-settings-session"><Settings size={19} /><div><b>Lumen Play</b><small>Version 0.1.0 · Personal video and creator space</small></div><span>Current</span></div>
                <p className="lumen-settings-note">Lumen Play is part of the Grand Lumen ecosystem.</p>
              </section>
              <section className="lumen-settings-page-card lp-settings-card">
                <div className="lumen-settings-section-title"><span className="lumen-settings-card-icon"><MessageCircle size={19} /></span><div><b>Contact Lumen Play support</b><p>Send a report directly through Lumen Play. The support team can review it in-app.</p></div></div>
                <form className="lumen-settings-form" onSubmit={sendReport}>
                  <label>Report type<select value={reportType} onChange={event => setReportType(event.target.value as "problem" | "account")}><option value="problem">Report a problem</option><option value="account">Report an account</option></select></label>
                  {reportType === "account" && <label>Username to report<input value={reportedUsername} onChange={event => setReportedUsername(event.target.value)} placeholder="@username" /></label>}
                  <label>Subject<input value={reportSubject} onChange={event => setReportSubject(event.target.value)} placeholder="Briefly describe the issue" maxLength={160} required /></label>
                  <label>Details<textarea value={reportDetails} onChange={event => setReportDetails(event.target.value)} placeholder="Explain what happened and include useful context." minLength={10} maxLength={5000} rows={5} required /></label>
                  <button className="lumen-settings-primary" type="submit" disabled={busy}><MessageCircle size={15} /> Submit report</button>
                </form>
                <p className="lumen-settings-note">Your report is submitted securely inside Lumen Play. You do not need to contact anyone separately.</p>
              </section>
            </>}
          </>}
          {status && <div className={"lp-settings-status " + (statusIsError ? "is-error" : "is-success")} role="status"><span>{statusIsError ? <AlertCircle size={15} /> : <Check size={15} />}</span>{status}</div>}
        </section>
      </div>
      {accountAction && <div className="creator-announcement-overlay" role="dialog" aria-modal="true" aria-labelledby="lp-personal-action-title"><form className="phone-lock-card lp-personal-action-dialog" onSubmit={confirmPersonalAccountAction}><div className="phone-lock-icon">{accountAction === "delete" ? <Trash2 size={24} /> : accountAction === "hide" ? <EyeOff size={24} /> : <ShieldCheck size={24} />}</div><span className="eyebrow">PERSONAL ACCOUNT SECURITY</span><h2 id="lp-personal-action-title">{accountAction === "delete" ? "Delete your account permanently?" : accountAction === "hide" ? "Hide your profile from Explore?" : "Deactivate your account?"}</h2><p>{accountAction === "delete" ? "This permanently removes your Lumen Play account and associated cloud content. This action cannot be undone." : accountAction === "hide" ? "Your profile will stop appearing in Explore. Your account and creator content remain available." : "Your profile and content will be preserved while your account is inactive. You can sign in again and reactivate it later."}</p><label>Confirm your account password<input type="password" autoComplete="current-password" value={accountActionPassword} onChange={event => setAccountActionPassword(event.target.value)} placeholder="Enter your password" required /></label>{accountActionError && <small className="phone-lock-error">{accountActionError}</small>}<div className="phone-lock-actions"><button type="button" className="phone-lock-cancel" onClick={() => { setAccountAction(null); setAccountActionPassword(""); setAccountActionError(""); }} disabled={accountActionBusy}>Cancel</button><button type="submit" className={accountAction === "delete" ? "creator-delete-account-confirm" : ""} disabled={accountActionBusy || !accountActionPassword}>{accountActionBusy ? "Verifying…" : accountAction === "delete" ? "Verify and delete permanently" : accountAction === "hide" ? "Verify and hide profile" : "Verify and deactivate"}</button></div></form></div>}
      {clearCacheConfirmOpen && <div className="creator-announcement-overlay lp-cache-confirm-overlay" role="presentation" onClick={() => !busy && setClearCacheConfirmOpen(false)}><section className="phone-lock-card lp-cache-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="lp-cache-confirm-title" aria-describedby="lp-cache-confirm-message" onClick={event => event.stopPropagation()}><button className="lp-cache-confirm-close" type="button" onClick={() => setClearCacheConfirmOpen(false)} disabled={busy} aria-label="Close confirmation"><X size={17} /></button><span className="lp-cache-confirm-icon"><Database size={23} /></span><span className="eyebrow">LUMEN PLAY STORAGE</span><h2 id="lp-cache-confirm-title">Clear temporary cache?</h2><p id="lp-cache-confirm-message">This will remove temporary Lumen Play cached data from this device. Your account, chats and saved videos will not be deleted.</p><div className="phone-lock-actions"><button type="button" className="phone-lock-cancel" onClick={() => setClearCacheConfirmOpen(false)} disabled={busy}>Cancel</button><button type="button" className="lp-cache-confirm-action" onClick={() => void clearTemporaryData()} disabled={busy}>{busy ? "Clearing…" : "Clear cache"}</button></div></section></div>}
      {installGuideOpen && <InstallGuide onClose={() => setInstallGuideOpen(false)} />}
      <footer className="lumen-settings-page-footer">LUMEN PLAY <span>·</span> WATCH BEYOND</footer>
    </main>
  );
}
