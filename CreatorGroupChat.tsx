import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ArrowLeft, BadgeCheck, Bell, Check, CheckCheck, Copy, FileText, ImagePlus, MessageCircle, Mic, Paperclip, Plus, Search, Send, ShieldCheck, SmilePlus, Square, Trash2, Users, X } from "lucide-react";
import { supabase } from "./supabaseClient";

type GroupRow = { id: string; name: string; admin_id: string; created_at: string; disabled_at?: string | null };
type GroupMember = { id: string; group_id: string; user_id: string; added_by: string; is_active: boolean; profile?: GroupProfile };
type GroupProfile = { id: string; username: string; display_name: string; avatar_path?: string | null };
type GroupMessage = { id: string; group_id: string; sender_id: string; body: string; created_at: string; attachment_path?: string | null; attachment_name?: string | null; attachment_mime_type?: string | null; attachment_size?: number | null; attachment_url?: string; sender?: GroupProfile };
type GroupReaction = { id: string; message_id: string; group_id: string; user_id: string; emoji: string };
type GroupSticker = { id: string; storage_path: string; sticker_name: string; mime_type: string; caption?: string | null; url?: string };

const quickEmojis = ["😀","😂","🥰","😍","😎","😭","😮","🙏","👏","🔥","❤️","💯","👍","🎉","✨","🤝","🤔","😅","🥳","💡","🌍","🚀","💪","🙌","🤍","💚"];

function avatarUrl(path?: string | null) {
  return path ? supabase.storage.from("creator-avatars").getPublicUrl(path).data.publicUrl : "";
}

function groupTime(value: string) {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

export default function CreatorGroupChat({ active = true, onClose, targetGroupId }: { active?: boolean; onClose: () => void; targetGroupId?: string | null }) {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<GroupProfile | null>(null);
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<GroupRow | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const [reactions, setReactions] = useState<GroupReaction[]>([]);
  const [draft, setDraft] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [memberResults, setMemberResults] = useState<GroupProfile[]>([]);
  const [memberSearchBusy, setMemberSearchBusy] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [stickersOpen, setStickersOpen] = useState(false);
  const [stickers, setStickers] = useState<GroupSticker[]>([]);
  const [notification, setNotification] = useState("");
  const [groupNameDraft, setGroupNameDraft] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [reactionMenuMessageId, setReactionMenuMessageId] = useState<string | null>(null);
  const [emojiPickerMessageId, setEmojiPickerMessageId] = useState<string | null>(null);
  const [emojiSearch, setEmojiSearch] = useState("");
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const longPressRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const messageEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const selectedGroupRef = useRef<GroupRow | null>(null);
  selectedGroupRef.current = selectedGroup;

  const loadGroups = useCallback(async () => {
    if (!user?.id) {
      setGroups([]);
      setLoading(false);
      return;
    }
    const { data, error } = await supabase.from("creator_group_members").select("group_id,creator_groups(id,name,admin_id,created_at,disabled_at)").eq("user_id", user.id).eq("is_active", true);
    if (error) {
      setNotice(error.message);
      setLoading(false);
      return;
    }
    const next = (data || []).map((row: any) => Array.isArray(row.creator_groups) ? row.creator_groups[0] : row.creator_groups).filter((group: any) => group && !group.disabled_at) as GroupRow[];
    setGroups(next);
    setSelectedGroup(current => {
      const target = targetGroupId ? next.find(group => group.id === targetGroupId) : null;
      return target || (current && next.some(group => group.id === current.id) ? next.find(group => group.id === current.id) || current : next[0] || null);
    });
    setLoading(false);
  }, [user?.id, targetGroupId]);

  const loadMembers = useCallback(async (groupId: string) => {
    const { data, error } = await supabase.from("creator_group_members").select("id,group_id,user_id,added_by,is_active").eq("group_id", groupId).eq("is_active", true).order("joined_at", { ascending: true });
    if (error) {
      setNotice(error.message);
      return;
    }
    const rows = data || [];
    const ids = rows.map((row: any) => row.user_id);
    const people = ids.length ? await supabase.from("profiles").select("id,username,display_name,avatar_path").in("id", ids) : { data: [] };
    const byId = new Map((people.data || []).map((person: any) => [person.id, person]));
    setMembers(rows.map((row: any) => ({ ...row, profile: byId.get(row.user_id) as GroupProfile | undefined })));
  }, []);

  const loadMessages = useCallback(async (groupId: string) => {
    const { data, error } = await supabase.from("creator_group_messages").select("id,group_id,sender_id,body,created_at,attachment_path,attachment_name,attachment_mime_type,attachment_size").eq("group_id", groupId).order("created_at", { ascending: true }).limit(150);
    if (error) {
      setNotice(error.message);
      return;
    }
    const rows = data || [];
    const ids = Array.from(new Set(rows.map((row: any) => row.sender_id)));
    const [people, attachmentResult] = await Promise.all([
      ids.length ? supabase.from("profiles").select("id,username,display_name,avatar_path").in("id", ids) : Promise.resolve({ data: [] as any[] }),
      rows.some((row: any) => row.attachment_path) ? supabase.storage.from("chat-attachments").createSignedUrls(rows.filter((row: any) => row.attachment_path).map((row: any) => row.attachment_path), 3600) : Promise.resolve({ data: [] as any[], error: null })
    ]);
    const byId = new Map((people.data || []).map((person: any) => [person.id, person]));
    let attachmentIndex = 0;
    const resolved = rows.map((row: any) => {
      const signed = row.attachment_path ? attachmentResult.data?.[attachmentIndex++]?.signedUrl || "" : "";
      return { ...row, sender: byId.get(row.sender_id), attachment_url: signed } as GroupMessage;
    });
    setMessages(resolved);
    const messageIds = resolved.map(row => row.id);
    if (messageIds.length) {
      const reactionResult = await supabase.from("creator_group_reactions").select("id,message_id,group_id,user_id,emoji").in("message_id", messageIds);
      if (!reactionResult.error) setReactions(reactionResult.data || []);
    } else {
      setReactions([]);
    }
  }, []);

  const loadProfileAndSession = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    const current = data.session?.user || null;
    setUser(current);
    if (current?.id) {
      const result = await supabase.from("profiles").select("id,username,display_name,avatar_path").eq("id", current.id).maybeSingle();
      setProfile(result.data || null);
    }
  }, []);

  useEffect(() => {
    void loadProfileAndSession();
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null);
    });
    return () => data.subscription.unsubscribe();
  }, [loadProfileAndSession]);

  useEffect(() => {
    if (!user?.id || !active) return;
    const loadPendingGroupNotices = async () => {
      const { data } = await supabase.from("creator_group_notifications").select("id,group_id,actor_id,notification_type,created_at").eq("recipient_id", user.id).is("read_at", null).order("created_at", { ascending: false }).limit(20);
      if (!data?.length) return;
      const latest = data[0];
      const [actor, group] = await Promise.all([
        supabase.from("profiles").select("display_name").eq("id", latest.actor_id).maybeSingle(),
        supabase.from("creator_groups").select("name").eq("id", latest.group_id).maybeSingle()
      ]);
      setNotification(latest.notification_type === "added_to_group" ? (actor.data?.display_name || "A creator") + " added you to " + (group.data?.name || "a group") : "New activity in " + (group.data?.name || "your creator group"));
      setUnreadCount(data.length);
      await supabase.from("creator_group_notifications").update({ read_at: new Date().toISOString() }).in("id", data.map(item => item.id));
    };
    void loadPendingGroupNotices();
  }, [user?.id, active]);

  useEffect(() => {
    if (!user?.id || !active) return;
    void loadGroups();
    const channel = supabase.channel("creator-groups-user-" + user.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "creator_group_members", filter: "user_id=eq." + user.id }, () => { void loadGroups(); })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "creator_group_notifications", filter: "recipient_id=eq." + user.id }, async payload => {
        const row = payload.new as any;
        const [actor, group] = await Promise.all([
          supabase.from("profiles").select("display_name").eq("id", row.actor_id).maybeSingle(),
          supabase.from("creator_groups").select("name").eq("id", row.group_id).maybeSingle()
        ]);
        setNotification(row.notification_type === "added_to_group" ? (actor.data?.display_name || "A creator") + " added you to " + (group.data?.name || "a group") : "New activity in " + (group.data?.name || "your creator group"));
        setUnreadCount(value => value + 1);
        void loadGroups();
      })
      .subscribe();
    const recover = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        void loadGroups();
        if (selectedGroupRef.current) void loadMessages(selectedGroupRef.current.id);
      }
    };
    document.addEventListener("visibilitychange", recover);
    window.addEventListener("online", recover);
    return () => {
      document.removeEventListener("visibilitychange", recover);
      window.removeEventListener("online", recover);
      void supabase.removeChannel(channel);
    };
  }, [user?.id, active, loadGroups, loadMessages]);

  useEffect(() => {
    if (!selectedGroup || !active) {
      setMembers([]);
      setMessages([]);
      setReactions([]);
      return;
    }
    setGroupNameDraft(selectedGroup.name);
    void loadMembers(selectedGroup.id);
    void loadMessages(selectedGroup.id);
    const channel = supabase.channel("creator-group-thread-" + selectedGroup.id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "creator_group_messages", filter: "group_id=eq." + selectedGroup.id }, async payload => {
        const row = payload.new as any;
        if (row.sender_id === user?.id) return;
        const [senderResult, signedResult] = await Promise.all([
          supabase.from("profiles").select("id,username,display_name,avatar_path").eq("id", row.sender_id).maybeSingle(),
          row.attachment_path ? supabase.storage.from("chat-attachments").createSignedUrl(row.attachment_path, 3600) : Promise.resolve({ data: null })
        ]);
        const incoming = { ...row, sender: senderResult.data || undefined, attachment_url: signedResult.data?.signedUrl || "" } as GroupMessage;
        setMessages(current => current.some(item => item.id === incoming.id) ? current : [...current, incoming]);
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "creator_group_messages", filter: "group_id=eq." + selectedGroup.id }, payload => {
        const row = payload.old as any;
        setMessages(current => current.filter(item => item.id !== row.id));
        setReactions(current => current.filter(item => item.message_id !== row.id));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "creator_group_members", filter: "group_id=eq." + selectedGroup.id }, () => { void loadMembers(selectedGroup.id); void loadGroups(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "creator_group_reactions", filter: "group_id=eq." + selectedGroup.id }, payload => {
        const changed = (payload.eventType === "DELETE" ? payload.old : payload.new) as GroupReaction;
        if (!changed?.id) return;
        setReactions(current => {
          if (payload.eventType === "DELETE") return current.filter(item => item.id !== changed.id);
          return [...current.filter(item => item.id !== changed.id && !(item.message_id === changed.message_id && item.user_id === changed.user_id)), payload.new as GroupReaction];
        });
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [selectedGroup?.id, active, user?.id, loadMembers, loadMessages, loadGroups]);

  useEffect(() => () => {
    cancelMessageLongPress();
    recordingStreamRef.current?.getTracks().forEach(track => track.stop());
    if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
  }, []);

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  useEffect(() => {
    if (!user?.id) return;
    supabase.from("user_stickers").select("id,storage_path,sticker_name,mime_type,caption").eq("user_id", user.id).order("created_at", { ascending: false }).then(({ data }) => {
      if (!data?.length) {
        setStickers([]);
        return;
      }
      const paths = data.map((item: any) => item.storage_path);
      supabase.storage.from("lumen-stickers").createSignedUrls(paths, 3600).then(({ data: signed }) => {
        setStickers(data.map((item: any, index: number) => ({ ...item, url: signed?.[index]?.signedUrl || "" })));
      });
    });
  }, [user?.id]);

  const isAdmin = selectedGroup?.admin_id === user?.id && user?.email?.toLowerCase() === "emmanuelpobee112@gmail.com";
  const memberIds = useMemo(() => new Set(members.map(member => member.user_id)), [members]);

  async function searchGroupMembers(event: FormEvent) {
    event.preventDefault();
    if (!memberSearch.trim()) return;
    setMemberSearchBusy(true);
    const term = memberSearch.trim().replace(/^@/, "");
    const pattern = "%" + term + "%";
    const [names, handles] = await Promise.all([
      supabase.from("profiles").select("id,username,display_name,avatar_path").eq("is_deactivated", false).ilike("display_name", pattern).limit(30),
      supabase.from("profiles").select("id,username,display_name,avatar_path").eq("is_deactivated", false).ilike("username", pattern).limit(30)
    ]);
    if (names.error || handles.error) setNotice(names.error?.message || handles.error?.message || "Creator search failed.");
    const map = new Map<string, GroupProfile>();
    [...(names.data || []), ...(handles.data || [])].forEach((person: any) => {
      if (person.id !== user?.id && !memberIds.has(person.id)) map.set(person.id, person);
    });
    setMemberResults(Array.from(map.values()));
    setMemberSearchBusy(false);
  }

  async function addGroupMember(person: GroupProfile) {
    if (!selectedGroup || !user?.id) return;
    const { error } = await supabase.from("creator_group_members").insert({ group_id: selectedGroup.id, user_id: person.id, added_by: user.id });
    if (error) {
      setNotice(error.code === "23505" ? "This creator is already in the group." : error.message);
      return;
    }
    const { error: notificationError } = await supabase.from("creator_group_notifications").insert({ group_id: selectedGroup.id, recipient_id: person.id, actor_id: user.id, notification_type: "added_to_group" });
    if (notificationError) setNotice("Creator added, but the notification could not be delivered.");
    else setNotice("Creator added to the group.");
    setMemberResults(current => current.filter(item => item.id !== person.id));
    void loadMembers(selectedGroup.id);
  }

  async function removeGroupMember(member: GroupMember) {
    if (!selectedGroup || !isAdmin || member.user_id === user?.id) return;
    const { error } = await supabase.from("creator_group_members").update({ is_active: false, removed_at: new Date().toISOString() }).eq("id", member.id);
    if (error) setNotice(error.message);
    else {
      setNotice((member.profile?.display_name || "Creator") + " was removed from the group.");
      void loadMembers(selectedGroup.id);
    }
  }

  async function renameGroup(event: FormEvent) {
    event.preventDefault();
    if (!selectedGroup || !isAdmin || !groupNameDraft.trim() || renaming) return;
    setRenaming(true);
    const { error } = await supabase.from("creator_groups").update({ name: groupNameDraft.trim(), updated_at: new Date().toISOString() }).eq("id", selectedGroup.id);
    if (error) setNotice(error.message);
    else {
      const updated = { ...selectedGroup, name: groupNameDraft.trim() };
      setSelectedGroup(updated);
      setGroups(current => current.map(group => group.id === updated.id ? updated : group));
      setNotice("Group name updated.");
    }
    setRenaming(false);
  }

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    if (!selectedGroup || !user?.id || sending || (!draft.trim() && !file)) return;
    setSending(true);
    let attachment: Record<string, any> = {};
    if (file) {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120) || "attachment";
      const path = selectedGroup.id + "/" + user.id + "/" + crypto.randomUUID() + "-" + safeName;
      const { error: uploadError } = await supabase.storage.from("chat-attachments").upload(path, file, { cacheControl: "3600", upsert: false, contentType: file.type || "application/octet-stream" });
      if (uploadError) {
        setNotice(uploadError.message);
        setSending(false);
        return;
      }
      attachment = { attachment_path: path, attachment_name: file.name, attachment_mime_type: file.type || "application/octet-stream", attachment_size: file.size };
    }
    const { data, error } = await supabase.from("creator_group_messages").insert({ group_id: selectedGroup.id, sender_id: user.id, body: draft.trim(), ...attachment }).select("id,group_id,sender_id,body,created_at,attachment_path,attachment_name,attachment_mime_type,attachment_size").single();
    if (error) {
      if (attachment.attachment_path) await supabase.storage.from("chat-attachments").remove([attachment.attachment_path]);
      setNotice(error.message);
    } else if (data) {
      const sender = profile || { id: user.id, username: "", display_name: "You" };
      const signed = data.attachment_path ? await supabase.storage.from("chat-attachments").createSignedUrl(data.attachment_path, 3600) : { data: null };
      setMessages(current => [...current, { ...data, sender, attachment_url: signed.data?.signedUrl || "" } as GroupMessage]);
      setDraft("");
      setFile(null);
      setEmojiOpen(false);
      setStickersOpen(false);
    }
    setSending(false);
  }

  async function sendSticker(sticker: GroupSticker) {
    if (!selectedGroup || !user?.id || sending) return;
    setSending(true);
    try {
      const { data: blob, error: downloadError } = await supabase.storage.from("lumen-stickers").download(sticker.storage_path);
      if (downloadError || !blob) throw downloadError || new Error("Sticker unavailable.");
      const extension = sticker.storage_path.split(".").pop() || "png";
      const path = selectedGroup.id + "/" + user.id + "/" + crypto.randomUUID() + "." + extension;
      const { error: uploadError } = await supabase.storage.from("chat-attachments").upload(path, blob, { cacheControl: "3600", upsert: false, contentType: sticker.mime_type });
      if (uploadError) throw uploadError;
      const { data, error } = await supabase.from("creator_group_messages").insert({ group_id: selectedGroup.id, sender_id: user.id, body: sticker.caption || "", attachment_path: path, attachment_name: "sticker:" + sticker.sticker_name, attachment_mime_type: sticker.mime_type, attachment_size: blob.size }).select("id,group_id,sender_id,body,created_at,attachment_path,attachment_name,attachment_mime_type,attachment_size").single();
      if (error) throw error;
      const signed = await supabase.storage.from("chat-attachments").createSignedUrl(path, 3600);
      setMessages(current => [...current, { ...data, sender: profile || undefined, attachment_url: signed.data?.signedUrl || "" } as GroupMessage]);
      setStickersOpen(false);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Sticker could not be sent.");
    }
    setSending(false);
  }

  function beginMessageLongPress(message: GroupMessage) {
    if (longPressRef.current) clearTimeout(longPressRef.current);
    longPressRef.current = setTimeout(() => {
      setReactionMenuMessageId(message.id);
      setEmojiPickerMessageId(null);
    }, 520);
  }

  function cancelMessageLongPress() {
    if (longPressRef.current) clearTimeout(longPressRef.current);
    longPressRef.current = null;
  }

  async function copyGroupMessage(message: GroupMessage) {
    if (!message.body.trim()) return;
    try {
      await navigator.clipboard.writeText(message.body);
      setReactionMenuMessageId(null);
      setNotice("Message copied.");
    } catch {
      setNotice("Could not copy this message on this device.");
    }
  }

  async function startVoiceRecording() {
    if (recording || sending) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordingStreamRef.current = stream;
      recordingChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = event => {
        if (event.data.size) recordingChunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordingChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (blob.size) setFile(new File([blob], "group-voice-note.webm", { type: blob.type }));
        stream.getTracks().forEach(track => track.stop());
        recordingStreamRef.current = null;
        setRecording(false);
        setNotice(blob.size ? "Voice note ready. Press send to share it." : "No voice recording was captured.");
      };
      recorder.start();
      setRecording(true);
      setNotice("Recording voice note…");
    } catch {
      setNotice("Microphone access was not available.");
    }
  }

  function stopVoiceRecording() {
    if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
  }

  async function setReaction(message: GroupMessage, emoji: string) {
    if (!selectedGroup || !user?.id) return;
    const current = reactions.find(item => item.message_id === message.id && item.user_id === user.id);
    if (current?.emoji === emoji) {
      const { error } = await supabase.from("creator_group_reactions").delete().eq("id", current.id);
      if (error) setNotice(error.message);
      else setReactions(rows => rows.filter(item => item.id !== current.id));
      setReactionMenuMessageId(null);
      setEmojiPickerMessageId(null);
      return;
    }
    const { data, error } = await supabase.from("creator_group_reactions").upsert({ message_id: message.id, group_id: selectedGroup.id, user_id: user.id, emoji }, { onConflict: "message_id,user_id" }).select("id,message_id,group_id,user_id,emoji").single();
    if (error) setNotice(error.message);
    else if (data) setReactions(rows => [...rows.filter(item => item.message_id !== message.id || item.user_id !== user.id), data as GroupReaction]);
    setReactionMenuMessageId(null);
    setEmojiPickerMessageId(null);
  }

  return (
    <section className={"chat-platform chat-group-platform" + (selectedGroup ? " chat-platform-fullscreen" : "")} onPointerDownCapture={event => { if (!reactionMenuMessageId && !emojiPickerMessageId) return; const target = event.target as HTMLElement; if (target.closest(".chat-reaction-toolbar, .chat-emoji-picker")) return; setReactionMenuMessageId(null); setEmojiPickerMessageId(null); }}>
      <div className="chat-heading">
        <div><div className="eyebrow"><span className="eyebrow-mark" /> LUMEN PLAY / CREATOR GROUPS</div><h1>Group <span>conversations.</span></h1><p>Creator communities, connected in real time.</p></div>
        <div className="chat-heading-actions"><button type="button" className="chat-notification-button" onClick={() => { setUnreadCount(0); setNotification(""); }} aria-label="Dismiss group notifications"><Bell size={17} />{unreadCount > 0 && <small>{unreadCount}</small>}</button><button type="button" className="outline-action" onClick={onClose}><ArrowLeft size={15} /> Private chats</button></div>
      </div>
      {notification && <div className="creator-message"><span><BadgeCheck size={14} /> {notification}</span><button onClick={() => setNotification("")}><X size={14} /></button></div>}
      {notice && <div className="creator-message"><span>{notice}</span><button onClick={() => setNotice("")}><X size={14} /></button></div>}
      <div className="chat-layout chat-group-layout">
        <aside className="chat-sidebar">
          <div className="chat-list-heading"><b>Your groups</b><small>{groups.length} groups</small></div>
          <div className="chat-conversation-list">
            {loading ? <div className="chat-empty-small">Loading your groups…</div> : groups.length ? groups.map(group => <button type="button" key={group.id} className={"chat-conversation-row " + (selectedGroup?.id === group.id ? "active" : "")} onClick={() => { setSelectedGroup(group); setMembersOpen(false); setMemberResults([]); }}><span className="chat-avatar"><Users size={18} /></span><span className="chat-conversation-copy"><b>{group.name}</b><small>Creator group</small><small className="chat-preview">Open group conversation</small></span><MessageCircle size={16} /></button>) : <div className="chat-empty-small">You have not been added to a creator group yet.</div>}
          </div>
          <div className="chat-data-note"><ShieldCheck size={15} /><span>Messages sync live while connected and catch up when you reconnect.</span></div>
        </aside>
        <main className={"chat-panel " + (selectedGroup ? "chat-panel-active" : "")}>
          {!selectedGroup ? <div className="chat-welcome"><div className="chat-welcome-icon"><Users size={30} /></div><h2>Your creator groups.</h2><p>When a creator adds you to a group, it appears here with a notification.</p></div> : <>
            <header className="chat-thread-header">
              <div className="chat-thread-person"><span className="chat-avatar"><Users size={18} /></span><span><b>{selectedGroup.name}</b><small>{members.length} active members</small></span></div>
              <div className="chat-thread-actions"><button type="button" onClick={() => { setSelectedGroup(null); setMembersOpen(false); setEmojiOpen(false); setStickersOpen(false); setReactionMenuMessageId(null); setEmojiPickerMessageId(null); }} title="Close group and return to groups"><ArrowLeft size={17} /></button><button type="button" onClick={() => setMembersOpen(value => !value)} title="View members and add creators"><Users size={16} /></button><button type="button" onClick={() => { setEmojiOpen(value => !value); setStickersOpen(false); }} title="Emoji"><SmilePlus size={16} /></button>{isAdmin && <button type="button" onClick={() => setGroupNameDraft(selectedGroup.name)} title="Edit group name"><BadgeCheck size={16} /></button>}</div>
            </header>
            {isAdmin && <form className="chat-group-rename" onSubmit={renameGroup}><input value={groupNameDraft} onChange={event => setGroupNameDraft(event.target.value)} maxLength={80} aria-label="Group name" /><button type="submit" disabled={renaming || !groupNameDraft.trim()}>{renaming ? "Saving…" : "Save name"}</button></form>}
            {membersOpen && <section className="chat-group-members"><div className="chat-group-members-head"><b>Group members</b><button type="button" onClick={() => setMembersOpen(false)}><X size={15} /></button></div>{members.map(member => <div className="chat-group-member" key={member.id}><span className="chat-avatar">{member.profile?.avatar_path ? <img src={avatarUrl(member.profile.avatar_path)} alt="" /> : <Users size={15} />}</span><span><b>{member.profile?.display_name || "Creator"}</b><small>@{member.profile?.username || "creator"}{member.user_id === selectedGroup.admin_id ? " · Admin" : ""}</small></span>{isAdmin && member.user_id !== user?.id && <button type="button" onClick={() => void removeGroupMember(member)} title="Remove member"><Trash2 size={14} /></button>}</div>)}<form className="chat-group-member-search" onSubmit={searchGroupMembers}><input value={memberSearch} onChange={event => setMemberSearch(event.target.value)} placeholder="Find creators to add" /><button type="submit" disabled={memberSearchBusy || !memberSearch.trim()}><Search size={15} /></button></form>{memberSearchBusy && <small>Searching creators…</small>}{memberResults.map(person => <button type="button" className="chat-group-add-result" key={person.id} onClick={() => void addGroupMember(person)}><span><b>{person.display_name}</b><small>@{person.username}</small></span><Plus size={16} /></button>)}</section>}
            <div className="chat-messages chat-group-messages">
              {messages.length ? messages.map(message => {
                const own = message.sender_id === user?.id;
                const messageReactions = reactions.filter(item => item.message_id === message.id);
                return <article key={message.id} onContextMenu={event => { event.preventDefault(); setReactionMenuMessageId(message.id); setEmojiPickerMessageId(null); }} onTouchStart={() => beginMessageLongPress(message)} onTouchEnd={cancelMessageLongPress} onTouchMove={cancelMessageLongPress} onTouchCancel={cancelMessageLongPress} className={"chat-message " + (own ? "mine" : "theirs")}>
                  <small className="chat-group-sender">{own ? "You" : message.sender?.display_name || "Creator"}</small>
                  <div className="chat-message-bubble">{message.body && !message.attachment_name?.startsWith("sticker:") && <p>{message.body}</p>}{message.attachment_url && message.attachment_mime_type?.startsWith("image/") && <a className={message.attachment_name?.startsWith("sticker:") ? "chat-sticker-message" : "chat-attachment-preview"} href={message.attachment_url} target="_blank" rel="noopener noreferrer"><img src={message.attachment_url} alt={message.attachment_name || "Group attachment"} loading="lazy" /></a>}{message.attachment_url && message.attachment_mime_type?.startsWith("video/") && <video className="chat-attachment-video" controls playsInline preload="metadata" src={message.attachment_url} />}{message.attachment_url && message.attachment_mime_type?.startsWith("audio/") && <audio className="chat-attachment-audio" controls preload="none" src={message.attachment_url} />}{message.attachment_url && !message.attachment_mime_type?.startsWith("image/") && !message.attachment_mime_type?.startsWith("video/") && !message.attachment_mime_type?.startsWith("audio/") && <a className="chat-attachment-file" href={message.attachment_url} target="_blank" rel="noopener noreferrer"><FileText size={15} /> {message.attachment_name || "Download file"}</a>}<footer><time>{groupTime(message.created_at)}</time>{own && <CheckCheck size={12} />}</footer></div>
                  {messageReactions.length > 0 && <div className="chat-message-reactions">{quickEmojis.filter(emoji => messageReactions.some(item => item.emoji === emoji)).map(emoji => <button type="button" key={emoji} className={messageReactions.some(item => item.emoji === emoji && item.user_id === user?.id) ? "active" : ""} onClick={() => void setReaction(message, emoji)}>{emoji}<small>{messageReactions.filter(item => item.emoji === emoji).length}</small></button>)}</div>}
                  {reactionMenuMessageId === message.id && <div className="chat-reaction-toolbar" onClick={event => event.stopPropagation()}>{quickEmojis.slice(0, 7).map(emoji => <button type="button" key={emoji} onClick={() => void setReaction(message, emoji)}>{emoji}</button>)}<button type="button" className="chat-reaction-more" onClick={() => { setEmojiPickerMessageId(message.id); setEmojiSearch(""); }} aria-label="More emojis"><Plus size={18}/></button>{message.body && <button type="button" className="chat-reaction-copy" onClick={() => void copyGroupMessage(message)} title="Copy message text"><span><Copy size={14}/></span><small>Copy</small></button>}<button type="button" className="chat-reaction-close" onClick={() => setReactionMenuMessageId(null)} aria-label="Close reactions"><X size={14}/></button></div>}
                  {emojiPickerMessageId === message.id && <div className="chat-emoji-picker" onClick={event => event.stopPropagation()}><div className="chat-emoji-picker-head"><b>Choose an emoji</b><button type="button" onClick={() => setEmojiPickerMessageId(null)}><X size={15}/></button></div><input value={emojiSearch} onChange={event => setEmojiSearch(event.target.value)} placeholder="Search emojis or paste one" /><div className="chat-emoji-grid">{quickEmojis.filter(emoji => !emojiSearch || emoji.includes(emojiSearch)).map(emoji => <button type="button" key={emoji} onClick={() => void setReaction(message, emoji)}>{emoji}</button>)}</div></div>}
                  <div className="chat-group-quick-reactions">{quickEmojis.slice(0, 7).map(emoji => <button type="button" key={emoji} onClick={() => void setReaction(message, emoji)}>{emoji}</button>)}</div>
                </article>;
              }) : <div className="chat-thread-empty">Start the conversation with your group.</div>}
              <div ref={messageEndRef} />
            </div>
            <form className="chat-composer chat-group-composer" onSubmit={sendMessage}>
              {file && <div className="chat-selected-attachment"><span><Paperclip size={13} /> {file.name}</span><button type="button" onClick={() => setFile(null)}><X size={13} /></button></div>}
              <button type="button" className="chat-sticker-button" onClick={() => { setStickersOpen(value => !value); setEmojiOpen(false); }} title="Stickers" aria-label="Open stickers"><SmilePlus size={18} /></button>
              <label className="chat-attachment-button" title="Attach image, video or file"><Paperclip size={17} /><input ref={fileInputRef} type="file" onChange={event => setFile(event.target.files?.[0] || null)} /></label>
              <textarea value={draft} onChange={event => setDraft(event.target.value)} rows={1} maxLength={4000} placeholder={recording ? "Recording voice message..." : "Write a message..."} disabled={recording} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} />
              <button type="button" className={"chat-record-button" + (recording ? " recording" : "")} onClick={recording ? stopVoiceRecording : () => void startVoiceRecording()} title={recording ? "Stop voice recording" : "Record voice note"} disabled={sending || (!!file && !recording)}>{recording ? <Square size={15} /> : <Mic size={17} />}</button>
              <button type="submit" disabled={sending || recording || (!draft.trim() && !file)} aria-label="Send message">{sending ? <Check size={16} /> : <Send size={16} />}</button>
            </form>
            {emojiOpen && <div className="chat-group-emoji-picker">{quickEmojis.map(emoji => <button type="button" key={emoji} onClick={() => setDraft(value => value + emoji)}>{emoji}</button>)}</div>}
            {stickersOpen && <div className="chat-group-sticker-picker">{stickers.length ? stickers.map(sticker => <button type="button" key={sticker.id} onClick={() => void sendSticker(sticker)}>{sticker.mime_type.startsWith("video/") ? <video src={sticker.url} muted autoPlay loop playsInline /> : <img src={sticker.url} alt={sticker.sticker_name} loading="lazy" />}</button>) : <span>Your saved stickers will appear here.</span>}</div>}
          </>}
        </main>
      </div>
    </section>
  );
}
