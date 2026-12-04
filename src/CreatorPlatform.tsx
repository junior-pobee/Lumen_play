import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { createClient } from "@supabase/supabase-js";
import type { User } from "@supabase/supabase-js";
import { Heart, MessageCircle, Search, UploadCloud, Download, LogOut, UserRound, Users, Play, X, LoaderCircle } from "lucide-react";

const supabaseUrl = "https://rzscnbieokanffsivacd.supabase.co";
const supabaseKey = "sb_publishable_Ip0xFdbbCrmHuuMx3mJETw_7b-ZYIfE";
const supabase = createClient(supabaseUrl, supabaseKey);
const bucket = "creator-videos";

type CreatorVideo = {
  id: string;
  user_id: string;
  title: string;
  description: string;
  storage_path: string;
  mime_type: string;
  file_size: number;
  download_allowed: boolean;
  created_at: string;
  profiles?: { username: string; display_name: string } | null;
  playbackUrl?: string;
  likes?: number;
  liked?: boolean;
};

type Creator = {
  id: string;
  username: string;
  display_name: string;
  bio: string;
};

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function uploadWithProgress(file: File, path: string, token: string, onProgress: (value: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", supabaseUrl + "/storage/v1/object/" + bucket + "/" + path.split("/").map(encodeURIComponent).join("/"));
    xhr.setRequestHeader("Authorization", "Bearer " + token);
    xhr.setRequestHeader("apikey", supabaseKey);
    xhr.setRequestHeader("Content-Type", file.type);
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

export default function CreatorPlatform() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Creator | null>(null);
  const [videos, setVideos] = useState<CreatorVideo[]>([]);
  const [creators, setCreators] = useState<Creator[]>([]);
  const [mode, setMode] = useState<"feed" | "creators" | "upload" | "profile">("feed");
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [downloadAllowed, setDownloadAllowed] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [comments, setComments] = useState<Record<string, any[]>>({});
  const [activeCreator, setActiveCreator] = useState<Creator | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      return;
    }
    loadProfile();
  }, [user]);

  useEffect(() => {
    loadFeed();
  }, [user]);

  async function loadProfile() {
    if (!user) return;
    const { data, error } = await supabase.from("profiles").select("id,username,display_name,bio").eq("id", user.id).maybeSingle();
    if (error) setMessage(error.message);
    setProfile(data);
  }

  async function loadFeed() {
    const { data, error } = await supabase.from("videos").select("id,user_id,title,description,storage_path,mime_type,file_size,download_allowed,created_at,profiles(username,display_name)").eq("status", "published").eq("visibility", "public").order("created_at", { ascending: false }).limit(30);
    if (error) {
      setMessage(error.message);
      return;
    }
    const rows = await Promise.all((data || []).map(async (video: any) => {
      const [{ data: signed }, { count }] = await Promise.all([
        supabase.storage.from(bucket).createSignedUrl(video.storage_path, 3600),
        supabase.from("video_likes").select("id", { count: "exact", head: true }).eq("video_id", video.id)
      ]);
      let liked = false;
      if (user) {
        const { data: like } = await supabase.from("video_likes").select("id").eq("video_id", video.id).eq("user_id", user.id).maybeSingle();
        liked = !!like;
      }
      return { ...video, playbackUrl: signed?.signedUrl || "", likes: count || 0, liked };
    }));
    setVideos(rows);
    await Promise.all(rows.map(video => loadComments(video.id)));
  }

  async function loadComments(videoId: string) {
    const { data } = await supabase.from("video_comments").select("id,body,created_at,user_id,profiles(username,display_name)").eq("video_id", videoId).order("created_at", { ascending: false }).limit(8);
    setComments(current => ({ ...current, [videoId]: data || [] }));
  }

  async function submitAuth(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const result = authMode === "signup"
      ? await supabase.auth.signUp({ email: email.trim(), password, options: { data: { username: username.trim().toLowerCase(), display_name: displayName.trim() } } })
      : await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (result.error) {
      const text = result.error.message.toLowerCase().includes("duplicate") || result.error.message.toLowerCase().includes("unique")
        ? "That username is already taken. Choose another one."
        : result.error.message;
      setMessage(text);
      return;
    }
    if (authMode === "signup" && !result.data.session) {
      setMessage("Your account has been created. Check your email to confirm it, then sign in.");
    } else {
      setMessage("You're signed in.");
    }
  }

  async function signOut() {
    await supabase.auth.signOut();
    setMessage("You have signed out.");
  }

  async function searchCreators(event: FormEvent) {
    event.preventDefault();
    const term = search.trim().replace(/^@/, "");
    if (!term) return;
    const { data, error } = await supabase.from("profiles").select("id,username,display_name,bio").ilike("username", "%" + term + "%").limit(20);
    if (error) setMessage(error.message);
    setCreators(data || []);
    setMode("creators");
  }

  async function openCreator(creator: Creator) {
    setActiveCreator(creator);
    const { data, error } = await supabase.from("videos").select("id,user_id,title,description,storage_path,mime_type,file_size,download_allowed,created_at,profiles(username,display_name)").eq("user_id", creator.id).eq("status", "published").eq("visibility", "public").order("created_at", { ascending: false });
    if (error) setMessage(error.message);
    const rows = await Promise.all((data || []).map(async (video: any) => {
      const { data: signed } = await supabase.storage.from(bucket).createSignedUrl(video.storage_path, 3600);
      return { ...video, playbackUrl: signed?.signedUrl || "" };
    }));
    setVideos(rows);
    setMode("feed");
  }

  async function toggleLike(video: CreatorVideo) {
    if (!user) {
      setMessage("Sign in to like videos.");
      return;
    }
    if (video.liked) {
      const { error } = await supabase.from("video_likes").delete().eq("video_id", video.id).eq("user_id", user.id);
      if (error) setMessage(error.message);
    } else {
      const { error } = await supabase.from("video_likes").insert({ video_id: video.id, user_id: user.id });
      if (error) setMessage(error.message);
    }
    setVideos(current => current.map(item => item.id === video.id ? { ...item, liked: !item.liked, likes: Math.max(0, (item.likes || 0) + (item.liked ? -1 : 1)) } : item));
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

  async function publishVideo(event: FormEvent) {
    event.preventDefault();
    if (!user) return setMessage("Sign in before uploading.");
    if (!file) return setMessage("Choose a video file first.");
    if (!["video/mp4", "video/webm", "video/quicktime"].includes(file.type)) return setMessage("Choose an MP4, WebM or MOV video.");
    if (file.size > 200 * 1024 * 1024) return setMessage("This file is larger than the 200 MB upload limit.");
    if (!title.trim()) return setMessage("Add a title for your video.");
    setBusy(true);
    setMessage("");
    setUploadProgress(0);
    const path = user.id + "/" + crypto.randomUUID() + "-" + file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) throw new Error("Your session expired. Sign in again.");
      await uploadWithProgress(file, path, sessionData.session.access_token, setUploadProgress);
      const { error } = await supabase.from("videos").insert({
        user_id: user.id,
        title: title.trim(),
        description: description.trim(),
        storage_path: path,
        mime_type: file.type,
        file_size: file.size,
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
      setDownloadAllowed(false);
      setUploadProgress(100);
      setMessage("Your video is now published.");
      await loadFeed();
      setMode("feed");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The upload could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  async function downloadVideo(video: CreatorVideo) {
    if (!video.download_allowed) return setMessage("The creator has not enabled downloads for this video.");
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(video.storage_path, 120, { download: video.title.replace(/[^a-z0-9-_ ]/gi, "") + ".mp4" });
    if (error || !data?.signedUrl) return setMessage(error?.message || "Download link could not be created.");
    const link = document.createElement("a");
    link.href = data.signedUrl;
    link.download = video.title + ".mp4";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  const visibleVideos = useMemo(() => activeCreator ? videos.filter(video => video.user_id === activeCreator.id) : videos, [videos, activeCreator]);

  return (
    <section className="creator-platform">
      <div className="creator-heading">
        <div><div className="eyebrow"><span className="eyebrow-mark" /> LUMEN PLAY / CREATOR NETWORK</div><h1>Creator <span>Studio.</span></h1><p>Meet creators, publish your videos and build your audience.</p></div>
        {user && <button className="outline-action" onClick={signOut}><LogOut size={15} /> Sign out</button>}
      </div>
      <div className="creator-tabs">
        <button className={mode === "feed" ? "selected" : ""} onClick={() => { setActiveCreator(null); setMode("feed"); loadFeed(); }}><Play size={15} /> Videos</button>
        <button className={mode === "creators" ? "selected" : ""} onClick={() => setMode("creators")}><Users size={15} /> Creators</button>
        <button className={mode === "upload" ? "selected" : ""} onClick={() => setMode("upload")}><UploadCloud size={15} /> Upload</button>
        <button className={mode === "profile" ? "selected" : ""} onClick={() => { setMode("profile"); loadProfile(); }}><UserRound size={15} /> My profile</button>
      </div>
      {message && <div className="creator-message"><span>{message}</span><button onClick={() => setMessage("")} aria-label="Dismiss"><X size={15} /></button></div>}
      {!user ? (
        <div className="creator-auth-layout">
          <div className="creator-pitch"><Users size={28} /><h2>Your channel starts here.</h2><p>Create a Lumen Play account to publish videos, follow creators, like, comment and share your work.</p></div>
          <form className="creator-auth-card" onSubmit={submitAuth}>
            <div className="auth-switch"><button type="button" className={authMode === "signup" ? "active" : ""} onClick={() => setAuthMode("signup")}>Create account</button><button type="button" className={authMode === "signin" ? "active" : ""} onClick={() => setAuthMode("signin")}>Sign in</button></div>
            {authMode === "signup" && <><label>Unique username<input required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" value={username} onChange={event => setUsername(event.target.value.toLowerCase())} placeholder="your_username" /></label><label>Display name<input required value={displayName} onChange={event => setDisplayName(event.target.value)} placeholder="Your name" /></label></>}
            <label>Email address<input required type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" /></label>
            <label>Password<input required minLength={8} type="password" value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 8 characters" /></label>
            <button className="primary-action" disabled={busy}>{busy ? <LoaderCircle size={16} /> : null}{authMode === "signup" ? "Create my account" : "Sign in"}</button>
            <small>Username availability is checked by the database, so each creator gets a unique handle.</small>
          </form>
        </div>
      ) : (
        <>
          {mode === "upload" && <form className="creator-upload-card" onSubmit={publishVideo}>
            <div className="upload-card-title"><UploadCloud size={22} /><div><h2>Publish a video</h2><p>Upload your own video or content you have permission to distribute.</p></div></div>
            <label>Video title<input required maxLength={140} value={title} onChange={event => setTitle(event.target.value)} placeholder="Give your video a title" /></label>
            <label>Description<textarea rows={4} maxLength={5000} value={description} onChange={event => setDescription(event.target.value)} placeholder="Tell viewers what this video is about" /></label>
            <label className="file-drop"><UploadCloud size={24} /><b>{file ? file.name : "Choose a video file"}</b><span>MP4, WebM or MOV · maximum 200 MB</span><input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={event => setFile(event.target.files?.[0] || null)} /></label>
            <label className="download-consent"><input type="checkbox" checked={downloadAllowed} onChange={event => setDownloadAllowed(event.target.checked)} /> Allow viewers to download this video</label>
            {busy && <div className="upload-progress"><span style={{ width: uploadProgress + "%" }} /><small>{uploadProgress}% uploaded</small></div>}
            <button className="primary-action" disabled={busy || !file}>{busy ? "Publishing..." : "Publish video"}</button>
          </form>}
          {mode === "profile" && profile && <div className="creator-profile-card"><div className="creator-avatar-large">{(profile.display_name || profile.username).slice(0, 1).toUpperCase()}</div><h2>{profile.display_name || profile.username}</h2><p>@{profile.username}</p><span>Your creator profile is active.</span></div>}
          {mode === "creators" && <><form className="search-panel creator-search" onSubmit={searchCreators}><Search size={17} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Find a creator by username..." /><button>Search</button></form><div className="creator-results">{creators.map(creator => <button key={creator.id} className="creator-result" onClick={() => openCreator(creator)}><span className="creator-avatar-large">{(creator.display_name || creator.username).slice(0, 1).toUpperCase()}</span><span><b>{creator.display_name || creator.username}</b><small>@{creator.username}</small><small>{creator.bio || "Lumen Play creator"}</small></span><Play size={16} /></button>)}</div></>}
          {mode === "feed" && <div className="creator-feed-heading"><h2>{activeCreator ? "@" + activeCreator.username : "Latest creator videos"}</h2>{activeCreator && <button className="text-action" onClick={() => { setActiveCreator(null); loadFeed(); }}>Back to all videos</button>}</div>}
          {(mode === "feed" || mode === "profile") && <div className="creator-video-grid">{(mode === "profile" ? videos.filter(video => video.user_id === user.id) : visibleVideos).map(video => <article className="creator-video-card" key={video.id}>
            <div className="creator-video-player">{video.playbackUrl ? <video controls preload="metadata" src={video.playbackUrl} /> : <span>Video unavailable</span>}</div>
            <div className="creator-video-body"><b>{video.title}</b><small>@{video.profiles?.username || "creator"} · {formatSize(video.file_size)}</small><p>{video.description}</p><div className="creator-video-actions"><button onClick={() => toggleLike(video)} className={video.liked ? "liked" : ""}><Heart size={15} fill={video.liked ? "currentColor" : "none"} /> {video.likes || 0}</button><button onClick={() => loadComments(video.id)}><MessageCircle size={15} /> Comments</button>{video.download_allowed && <button onClick={() => downloadVideo(video)}><Download size={15} /> Download</button>}</div>
              <div className="creator-comments">{(comments[video.id] || []).map(comment => <p key={comment.id}><b>@{comment.profiles?.username || "creator"}</b> {comment.body}</p>)}
                <form onSubmit={event => { event.preventDefault(); addComment(video.id); }}><input value={commentDrafts[video.id] || ""} onChange={event => setCommentDrafts(current => ({ ...current, [video.id]: event.target.value }))} placeholder="Write a comment..." /><button><MessageCircle size={14} /></button></form>
              </div>
            </div>
          </article>)}</div>}
        </>
      )}
    </section>
  );
}
