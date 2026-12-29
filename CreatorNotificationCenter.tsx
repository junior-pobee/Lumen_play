import { useEffect, useMemo, useState } from "react";
import { Bell, Check, UserRound, UserPlus } from "lucide-react";
import { supabase } from "./supabaseClient";
import LumenAlertModal from "./LumenAlertModal";

type OfficialAnnouncementNotice = { id: string; title: string; body: string; image_path: string | null; created_at: string };

type FollowNotice = {
  id: string;
  recipient_id: string;
  actor_id: string;
  created_at: string;
  read_at: string | null;
  notification_type: string;
  support_report_id?: string | null;
  actor: {
    id: string;
    username: string;
    display_name: string;
    avatar_path?: string | null;
  } | null;
};

function avatarUrl(path?: string | null) {
  return path ? supabase.storage.from("creator-avatars").getPublicUrl(path).data.publicUrl : "";
}

export default function CreatorNotificationCenter({ onOpenCreators }: { onOpenCreators: () => void }) {
  const [userId, setUserId] = useState("");
  const [items, setItems] = useState<FollowNotice[]>([]);
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [busyIds, setBusyIds] = useState<string[]>([]);
  const [selectedReport, setSelectedReport] = useState<any>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [officialAnnouncements, setOfficialAnnouncements] = useState<OfficialAnnouncementNotice[]>([]);
  const [announcementReadIds, setAnnouncementReadIds] = useState<string[]>([]);
  const [clearedAt, setClearedAt] = useState("");
  const [clearing, setClearing] = useState(false);
  const [lumenAlert, setLumenAlert] = useState<{ title: string; message: string } | null>(null);
  const unreadCount = useMemo(() => items.filter(item => !item.read_at).length + officialAnnouncements.filter(item => !announcementReadIds.includes(item.id)).length, [items, officialAnnouncements, announcementReadIds]);

  async function loadNotifications(id: string, cutoff: string) {
    let query = supabase
      .from("creator_notifications")
      .select("id,recipient_id,actor_id,created_at,read_at,notification_type,support_report_id,actor:profiles!creator_notifications_actor_id_fkey(id,username,display_name,avatar_path)")
      .eq("recipient_id", id)
      .order("created_at", { ascending: false })
      .limit(50);
    if (cutoff) query = query.gt("created_at", cutoff);
    const { data, error } = await query;
    if (error) return;
    const rows = (data || []) as unknown as FollowNotice[];
    setItems(rows);
    const actorIds = Array.from(new Set(rows.map(item => item.actor_id)));
    if (!actorIds.length) {
      setFollowingIds([]);
      return;
    }
    const { data: follows } = await supabase.from("creator_follows").select("creator_id").eq("follower_id", id).in("creator_id", actorIds);
    setFollowingIds((follows || []).map(item => item.creator_id));
  }

  async function loadOfficialAnnouncements(id: string, cutoff: string) {
    let announcementsQuery = supabase.from("official_announcements").select("id,title,body,image_path,created_at").order("created_at", { ascending: false }).limit(20);
    if (cutoff) announcementsQuery = announcementsQuery.gt("created_at", cutoff);
    const [{ data: announcements }, { data: receipts }] = await Promise.all([
      announcementsQuery,
      supabase.from("official_announcement_reads").select("announcement_id").eq("user_id", id)
    ]);
    setOfficialAnnouncements((announcements || []) as OfficialAnnouncementNotice[]);
    setAnnouncementReadIds((receipts || []).map(item => item.announcement_id));
  }

  async function openOfficialAnnouncement(item: OfficialAnnouncementNotice) {
    if (userId && !announcementReadIds.includes(item.id)) {
      const { error } = await supabase.from("official_announcement_reads").upsert({ user_id: userId, announcement_id: item.id }, { onConflict: "user_id,announcement_id", ignoreDuplicates: true });
      if (!error) setAnnouncementReadIds(current => current.includes(item.id) ? current : [...current, item.id]);
    }
    if (item.image_path) window.open(supabase.storage.from("official-announcements").getPublicUrl(item.image_path).data.publicUrl, "_blank", "noopener,noreferrer");
  }

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (alive) setUserId(data.session?.user?.id || "");
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user?.id || "");
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!userId) {
      setItems([]);
      setFollowingIds([]);
      setOfficialAnnouncements([]);
      setAnnouncementReadIds([]);
      setClearedAt("");
      return;
    }
    void loadNotifications(userId, clearedAt);
    void loadOfficialAnnouncements(userId, clearedAt);
    const channel = supabase
      .channel("creator-follow-notifications:" + userId)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "creator_notifications", filter: "recipient_id=eq." + userId }, () => {
        void loadNotifications(userId, clearedAt);
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "official_announcements" }, () => {
        void loadOfficialAnnouncements(userId, clearedAt);
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "official_announcement_reads", filter: "user_id=eq." + userId }, () => {
        void loadOfficialAnnouncements(userId, clearedAt);
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "official_announcements" }, () => {
        void loadOfficialAnnouncements(userId, clearedAt);
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, clearedAt]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    supabase.from("creator_notification_clears").select("cleared_at").eq("user_id", userId).maybeSingle().then(({ data }) => {
      if (active) setClearedAt(data?.cleared_at || "");
    });
    return () => { active = false; };
  }, [userId]);

  async function clearNotifications() {
    if (!userId || clearing) return;
    setClearing(true);
    const { data, error } = await supabase.from("creator_notification_clears").upsert({ user_id: userId, cleared_at: new Date().toISOString() }, { onConflict: "user_id" }).select("cleared_at").single();
    if (error) {
      setLumenAlert({ title: "Could not clear notifications", message: error.message });
    } else {
      setClearedAt(data.cleared_at);
      setItems([]);
      setOfficialAnnouncements([]);
    }
    setClearing(false);
  }

  async function openPanel() {
    setOpen(value => !value);
    if (!userId || open) return;
    const unreadIds = items.filter(item => !item.read_at).map(item => item.id);
    if (unreadIds.length) {
      const readAt = new Date().toISOString();
      const { error } = await supabase.from("creator_notifications").update({ read_at: readAt }).in("id", unreadIds).eq("recipient_id", userId);
      if (!error) setItems(current => current.map(item => unreadIds.includes(item.id) ? { ...item, read_at: readAt } : item));
    }
  }

  async function openSupportReport(item: FollowNotice) {
    if (!item.support_report_id) return;
    setReportLoading(true);
    const { data, error } = await supabase.from("lumen_play_reports").select("id,report_type,subject,details,reported_user_id,status,created_at,reporter_id").eq("id", item.support_report_id).maybeSingle();
    if (error || !data) {
      setLumenAlert({ title: "Report unavailable", message: error?.message || "This report is unavailable." });
    } else {
      setSelectedReport(data);
    }
    setReportLoading(false);
  }

  async function updateReportStatus(status: "reviewing" | "resolved") {
    if (!selectedReport) return;
    const { error } = await supabase.from("lumen_play_reports").update({ status }).eq("id", selectedReport.id);
    if (error) setLumenAlert({ title: "Could not update report", message: error.message });
    else setSelectedReport((current: any) => current ? { ...current, status } : current);
  }

  async function followBack(item: FollowNotice) {
    if (!userId || item.actor_id === userId || busyIds.includes(item.actor_id) || followingIds.includes(item.actor_id)) return;
    setBusyIds(current => [...current, item.actor_id]);
    const { data, error } = await supabase.from("creator_follows").upsert(
      { follower_id: userId, creator_id: item.actor_id },
      { onConflict: "follower_id,creator_id", ignoreDuplicates: true }
    ).select("follower_id");
    if (!error) {
      setFollowingIds(current => current.includes(item.actor_id) ? current : [...current, item.actor_id]);
      if ((data || []).length) await supabase.from("creator_notifications").insert({ recipient_id: item.actor_id, actor_id: userId, notification_type: "follow" });
    }
    setBusyIds(current => current.filter(id => id !== item.actor_id));
  }

  if (!userId) return null;

  return (
    <div className="creator-notification-center">
      {lumenAlert && <LumenAlertModal title={lumenAlert.title} message={lumenAlert.message} onClose={() => setLumenAlert(null)} />}
      <button className="creator-notification-trigger" onClick={openPanel} aria-label="Creator notifications">
        <Bell size={18} />
        {unreadCount > 0 && <small>{unreadCount > 99 ? "99+" : unreadCount}</small>}
      </button>
      {open && <div className="creator-notification-panel">
        <div className="creator-notification-panel-head"><b>Creator notifications</b><span>{items.length}</span></div>
        {!userId ? <div className="creator-notification-empty">Sign in to view your notifications.</div> : <>
        {officialAnnouncements.length > 0 && <section className="creator-official-announcement-notices"><b>Official announcements</b>{officialAnnouncements.map(item => <button type="button" key={item.id} className={"creator-official-announcement-notice " + (announcementReadIds.includes(item.id) ? "read" : "unread")} onClick={() => void openOfficialAnnouncement(item)}>{item.image_path && <img src={supabase.storage.from("official-announcements").getPublicUrl(item.image_path).data.publicUrl} alt="" />}<span><strong>{item.title}</strong>{item.body && <small>{item.body}</small>}<time>{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.created_at))}</time></span>{!announcementReadIds.includes(item.id) && <i />}</button>)}</section>}
        {selectedReport ? <div className="creator-report-review">
          <button type="button" onClick={() => setSelectedReport(null)}>Back to notifications</button>
          <span className="creator-report-review-kicker">{selectedReport.report_type === "problem" ? "PROBLEM REPORT" : "ACCOUNT REPORT"}</span>
          <b>{selectedReport.subject}</b>
          <p>{selectedReport.details}</p>
          {selectedReport.reported_user_id && <small>Reported account ID: {selectedReport.reported_user_id}</small>}
          <small>Submitted {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(selectedReport.created_at))}</small>
          <span className="creator-report-review-status">Status: {selectedReport.status}</span>
          <button type="button" onClick={() => void updateReportStatus("reviewing")}>Mark as reviewing</button>
          <button type="button" onClick={() => void updateReportStatus("resolved")}>Mark as resolved</button>
        </div> : reportLoading ? <div className="creator-notification-empty">Loading report…</div> : items.filter(item => item.actor_id !== userId).length ? items.filter(item => item.actor_id !== userId).map(item => <div className="creator-notification-item" key={item.id}>
          <span className="creator-notification-avatar">{item.actor?.avatar_path ? <img src={avatarUrl(item.actor.avatar_path)} alt="" /> : <UserRound size={18} />}</span>
          <span className="creator-notification-copy"><b>{item.actor?.display_name || "A creator"}</b><small className="lumen-username">@{item.actor?.username || "creator"}</small><span>{item.notification_type === "group_request" ? "submitted a new group creation request for administrator review." : item.notification_type === "support_report" ? "submitted a Lumen Play support report." : "started following you"}</span><time>{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.created_at))}</time></span>
          {item.notification_type === "group_request" ? <span className="creator-followback-done"><Check size={14} /> Review in Groups</span> : item.notification_type === "support_report" ? <button className="creator-followback-button" onClick={() => void openSupportReport(item)}>Review report</button> : followingIds.includes(item.actor_id) ? <span className="creator-followback-done"><Check size={14} /> Following</span> : <button className="creator-followback-button" onClick={() => void followBack(item)} disabled={busyIds.includes(item.actor_id)}><UserPlus size={14} /> Follow back</button>}
        </div>) : <div className="creator-notification-empty">No notifications yet.</div>}
        <button className="creator-notification-clear" onClick={() => void clearNotifications()} disabled={clearing}>{clearing ? "Clearing…" : "Clear notifications"}</button>
        <button className="creator-notification-footer" onClick={() => { setOpen(false); onOpenCreators(); }}>Open creators</button>
        </>}
      </div>}
    </div>
  );
}
