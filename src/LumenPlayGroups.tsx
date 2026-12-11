import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "./supabaseClient";
import { ArrowLeft, Check, CircleAlert, Crown, MessageCircle, Plus, Send, Shield, ShieldAlert, Trash2, Users, X } from "lucide-react";
import "./LumenPlayGroups.css";

type Group = {
  id: string;
  creator_id: string;
  name: string;
  purpose: string;
  policies: string;
  status: "pending" | "active" | "rejected" | "suspended" | "terminated";
  created_at: string;
};

type GroupMessage = {
  id: string;
  group_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  pending?: boolean;
};

type GroupReport = {
  id: string;
  group_id: string;
  reporter_id: string;
  message_id: string | null;
  reason: string;
  status: string;
  created_at: string;
  group?: Group;
};

type PendingMessage = {
  id: string;
  group_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

const ADMIN_EMAIL = "emmanuelpobee112@gmail.com";
const queueKey = (userId: string) => "lumen-play-group-outbox-v1-" + userId;

function readQueue(userId: string): PendingMessage[] {
  try {
    return JSON.parse(localStorage.getItem(queueKey(userId)) || "[]") as PendingMessage[];
  } catch {
    return [];
  }
}

export default function LumenPlayGroups() {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [myGroupIds, setMyGroupIds] = useState<Set<string>>(() => new Set());
  const [members, setMembers] = useState<any[]>([]);
  const [reports, setReports] = useState<GroupReport[]>([]);
  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const [selected, setSelected] = useState<Group | null>(null);
  const [showRequest, setShowRequest] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [purpose, setPurpose] = useState("");
  const [policies, setPolicies] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [draft, setDraft] = useState("");
  const [memberUsername, setMemberUsername] = useState("");
  const [reportReason, setReportReason] = useState("");
  const [reportMessage, setReportMessage] = useState<GroupMessage | null>(null);
  const [queue, setQueue] = useState<PendingMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [adminView, setAdminView] = useState(false);
  const [adminSearch, setAdminSearch] = useState("");
  const [selectedAdminGroup, setSelectedAdminGroup] = useState<Group | null>(null);

  const isAdmin = useMemo(() => (user?.email || "").toLowerCase() === ADMIN_EMAIL, [user?.email]);
  const activeGroups = useMemo(() => groups.filter(group => group.status === "active"), [groups]);
  const pendingGroups = useMemo(() => groups.filter(group => group.status === "pending"), [groups]);
  const memberVisibleGroups = useMemo(() => groups.filter(group => myGroupIds.has(group.id) || (group.creator_id === user?.id && group.status !== "active")), [groups, myGroupIds, user?.id]);

  const loadGroups = useCallback(async () => {
    if (!user?.id) return;
    const { data, error } = await supabase.from("lumen_groups").select("*").order("created_at", { ascending: false });
    if (error) {
      setNotice(error.message);
      return;
    }
    setGroups((data || []) as Group[]);
  }, [user?.id]);

  const loadMyMemberships = useCallback(async () => {
    if (!user?.id) {
      setMyGroupIds(new Set());
      return;
    }
    const { data, error } = await supabase.from("lumen_group_members").select("group_id").eq("user_id", user.id);
    if (error) {
      setNotice(error.message);
      return;
    }
    setMyGroupIds(new Set((data || []).map(row => row.group_id)));
  }, [user?.id]);

  const loadReports = useCallback(async () => {
    if (!isAdmin) return;
    const { data, error } = await supabase.from("lumen_group_reports").select("*").order("created_at", { ascending: false }).limit(200);
    if (error) {
      setNotice(error.message);
      return;
    }
    setReports((data || []) as GroupReport[]);
  }, [isAdmin]);

  const loadMembers = useCallback(async (groupId: string) => {
    const { data, error } = await supabase.from("lumen_group_members").select("user_id,role,joined_at").eq("group_id", groupId).order("joined_at", { ascending: true });
    if (error) {
      setNotice(error.message);
      return;
    }
    const rows = data || [];
    setMembers(rows);
    if (rows.length) {
      const ids = rows.map(row => row.user_id);
      const profiles = await supabase.from("profiles").select("id,username,display_name,avatar_path").in("id", ids);
      const byId = new Map((profiles.data || []).map(person => [person.id, person]));
      setMembers(rows.map(row => ({ ...row, profile: byId.get(row.user_id) })));
    }
  }, []);

  const loadMessages = useCallback(async (groupId: string) => {
    const { data, error } = await supabase.from("lumen_group_messages").select("*").eq("group_id", groupId).order("created_at", { ascending: true }).limit(300);
    if (error) {
      setNotice(error.message);
      return;
    }
    setMessages((data || []) as GroupMessage[]);
  }, []);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (alive) setUser(data.session?.user || null);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user || null));
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setProfile(null);
      setGroups([]);
      setMyGroupIds(new Set());
      setQueue([]);
      return;
    }
    supabase.from("profiles").select("id,username,display_name").eq("id", user.id).maybeSingle().then(({ data }) => setProfile(data));
    const saved = readQueue(user.id);
    setQueue(saved);
    void loadGroups();
    void loadMyMemberships();
  }, [user?.id, loadGroups, loadMyMemberships]);

  useEffect(() => {
    if (!isAdmin) return;
    void loadReports();
  }, [isAdmin, loadReports]);

  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase.channel("lumen-groups-live-" + user.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "lumen_groups" }, () => { void loadGroups(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "lumen_group_reports" }, () => { if (isAdmin) void loadReports(); })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "lumen_group_messages" }, payload => {
        const row = payload.new as GroupMessage;
        if (row.group_id === selected?.id) setMessages(current => current.some(item => item.id === row.id) ? current : [...current, row]);
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [user?.id, selected?.id, isAdmin, loadGroups, loadReports]);

  useEffect(() => {
    if (!selected) {
      setMessages([]);
      setMembers([]);
      return;
    }
    void loadMessages(selected.id);
    void loadMembers(selected.id);
  }, [selected?.id, loadMessages, loadMembers]);

  const flushQueue = useCallback(async () => {
    if (!user?.id || !navigator.onLine) return;
    const pending = readQueue(user.id);
    if (!pending.length) return;
    const remaining: PendingMessage[] = [];
    for (const item of pending) {
      const { error } = await supabase.from("lumen_group_messages").insert({
        group_id: item.group_id,
        sender_id: item.sender_id,
        body: item.body,
        created_at: item.created_at
      });
      if (error) remaining.push(item);
    }
    localStorage.setItem(queueKey(user.id), JSON.stringify(remaining));
    setQueue(remaining);
    if (selected) void loadMessages(selected.id);
    if (remaining.length !== pending.length) setNotice("Your queued group messages have been synchronized.");
  }, [user?.id, selected?.id, loadMessages]);

  useEffect(() => {
    window.addEventListener("online", flushQueue);
    if (navigator.onLine) void flushQueue();
    return () => window.removeEventListener("online", flushQueue);
  }, [flushQueue]);

  async function submitRequest(event: React.FormEvent) {
    event.preventDefault();
    if (!user) {
      setNotice("Sign in before requesting a group.");
      return;
    }
    if (!accepted) {
      setNotice("Please agree to the group policies before submitting.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.from("lumen_groups").insert({
      creator_id: user.id,
      name: groupName.trim(),
      purpose: purpose.trim(),
      policies: policies.trim(),
      status: "pending"
    });
    setBusy(false);
    if (error) {
      setNotice(error.message);
      return;
    }
    setGroupName("");
    setPurpose("");
    setPolicies("");
    setAccepted(false);
    setShowRequest(false);
    setNotice("Your group request has been sent to the Lumen Play administrator.");
    void loadGroups();
  }

  async function sendMessage(event: React.FormEvent) {
    event.preventDefault();
    if (!user || !selected || !draft.trim()) return;
    const body = draft.trim();
    setDraft("");
    if (!navigator.onLine) {
      const item: PendingMessage = {
        id: crypto.randomUUID(),
        group_id: selected.id,
        sender_id: user.id,
        body,
        created_at: new Date().toISOString()
      };
      const next = [...readQueue(user.id), item];
      localStorage.setItem(queueKey(user.id), JSON.stringify(next));
      setQueue(next);
      setMessages(current => [...current, { ...item, pending: true }]);
      setNotice("Message saved. It will send automatically when your connection returns.");
      return;
    }
    const { error } = await supabase.from("lumen_group_messages").insert({ group_id: selected.id, sender_id: user.id, body });
    if (error) {
      const item: PendingMessage = { id: crypto.randomUUID(), group_id: selected.id, sender_id: user.id, body, created_at: new Date().toISOString() };
      const next = [...readQueue(user.id), item];
      localStorage.setItem(queueKey(user.id), JSON.stringify(next));
      setQueue(next);
      setMessages(current => [...current, { ...item, pending: true }]);
      setNotice("Message saved to retry when your connection returns.");
      return;
    }
    void loadMessages(selected.id);
  }

  async function addMember(event: React.FormEvent) {
    event.preventDefault();
    if (!selected || !memberUsername.trim()) return;
    setBusy(true);
    const { data: person, error: lookupError } = await supabase.from("profiles").select("id,username").ilike("username", memberUsername.trim().replace(/^@/, "")).maybeSingle();
    if (lookupError || !person) {
      setBusy(false);
      setNotice(lookupError?.message || "No account found with that username.");
      return;
    }
    const { error } = await supabase.from("lumen_group_members").insert({ group_id: selected.id, user_id: person.id, role: "member", added_by: user.id });
    setBusy(false);
    if (error) {
      setNotice(error.code === "23505" ? "That person is already in this group." : error.message);
      return;
    }
    setMemberUsername("");
    setNotice("Member added to the group.");
    void loadMembers(selected.id);
  }

  async function submitReport(event: React.FormEvent) {
    event.preventDefault();
    if (!selected || !user || !reportReason.trim()) return;
    const { error } = await supabase.from("lumen_group_reports").insert({
      group_id: selected.id,
      reporter_id: user.id,
      message_id: reportMessage?.id || null,
      reason: reportReason.trim()
    });
    if (error) {
      setNotice(error.message);
      return;
    }
    setReportReason("");
    setReportMessage(null);
    setNotice("Your report has been sent to the administrator.");
  }

  async function adminAction(group: Group, action: "approve" | "reject" | "suspend" | "activate" | "terminate" | "delete") {
    if (!isAdmin) return;
    setBusy(true);
    let result: any;
    if (action === "approve") result = await supabase.rpc("lumen_approve_group", { target_group: group.id });
    else if (action === "delete") result = await supabase.rpc("lumen_delete_group", { target_group: group.id });
    else {
      const status = action === "reject" ? "rejected" : action === "suspend" ? "suspended" : action === "activate" ? "active" : "terminated";
      result = await supabase.rpc("lumen_moderate_group", { target_group: group.id, next_status: status });
    }
    setBusy(false);
    if (result?.error) {
      setNotice(result.error.message);
      return;
    }
    if (selected?.id === group.id) setSelected(null);
    if (selectedAdminGroup?.id === group.id) setSelectedAdminGroup(null);
    setNotice(action === "delete" ? "Group permanently deleted." : "Group status updated.");
    void loadGroups();
  }

  async function updateReport(report: GroupReport, status: string) {
    const { error } = await supabase.rpc("lumen_update_group_report", { target_report: report.id, next_status: status });
    if (error) {
      setNotice(error.message);
      return;
    }
    void loadReports();
  }

  if (!user) {
    return <section className="lpg-shell"><div className="lpg-empty"><Users size={32} /><h2>Groups on Lumen Play</h2><p>Sign in to request, join and manage creator groups.</p></div></section>;
  }

  return (
    <section className="lpg-shell">
      <header className="lpg-header">
        <div><span className="lpg-kicker">LUMEN PLAY / COMMUNITY</span><h2>Groups <span>space.</span></h2><p>Create communities, bring people together and keep conversations moving.</p></div>
        <div className="lpg-header-actions">
          {isAdmin && <button className={adminView ? "lpg-secondary active" : "lpg-secondary"} onClick={() => { setAdminView(!adminView); setSelected(null); }}>{adminView ? "Member view" : "Admin panel"}</button>}
          <button className="lpg-primary" onClick={() => setShowRequest(!showRequest)}><Plus size={16} /> Create group</button>
        </div>
      </header>

      {notice && <div className="lpg-notice"><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Dismiss"><X size={15} /></button></div>}

      {showRequest && <form className="lpg-request" onSubmit={submitRequest}>
        <div className="lpg-panel-title"><div><b>Request a new group</b><small>Your request must be approved before the group becomes available.</small></div><button type="button" onClick={() => setShowRequest(false)} aria-label="Close"><X size={17} /></button></div>
        <label>Group name<input required minLength={3} maxLength={60} value={groupName} onChange={event => setGroupName(event.target.value)} placeholder="Give your group a name" /></label>
        <label>Purpose of the group<textarea required minLength={10} maxLength={1200} rows={3} value={purpose} onChange={event => setPurpose(event.target.value)} placeholder="What is this group for? Who should join?" /></label>
        <label>Group policies<textarea required minLength={10} maxLength={5000} rows={5} value={policies} onChange={event => setPolicies(event.target.value)} placeholder="Write the rules members must follow..." /></label>
        <label className="lpg-agreement"><input type="checkbox" checked={accepted} onChange={event => setAccepted(event.target.checked)} /> I agree to enforce these group policies and follow Lumen Play's community standards.</label>
        <button className="lpg-primary" disabled={busy || !accepted}>{busy ? "Submitting..." : "Submit for approval"}</button>
      </form>}

      {adminView && isAdmin ? (
        <div className="lpg-admin">
          <div className="lpg-stats">
            <div><small>Pending requests</small><b>{pendingGroups.length}</b></div>
            <div><small>Active groups</small><b>{activeGroups.length}</b></div>
            <div><small>Open reports</small><b>{reports.filter(report => report.status === "open").length}</b></div>
          </div>
          <div className="lpg-section-heading"><h3>Approved groups</h3><span>{activeGroups.length} active</span></div>
          <div className="lpg-admin-approved-list">
            {activeGroups.length ? activeGroups.map(group => <button className={selectedAdminGroup?.id === group.id ? "lpg-admin-approved-card selected" : "lpg-admin-approved-card"} key={group.id} onClick={() => setSelectedAdminGroup(group)}>
              <span className="lpg-group-icon"><Users size={20} /></span>
              <span><b>{group.name}</b><small>{group.purpose}</small><em className="lpg-status active">Approved · Active</em></span>
              <span className="lpg-group-arrow">›</span>
            </button>) : <p className="lpg-muted">No approved groups yet.</p>}
          </div>
          {selectedAdminGroup && <section className="lpg-admin-group-detail">
            <div className="lpg-panel-title"><div><b>{selectedAdminGroup.name}</b><small>Group management · Conversation content is not available in this panel.</small></div><button type="button" onClick={() => setSelectedAdminGroup(null)} aria-label="Close"><X size={17} /></button></div>
            <span className={"lpg-status " + selectedAdminGroup.status}>{selectedAdminGroup.status}</span>
            <p>{selectedAdminGroup.purpose}</p>
            <div className="lpg-admin-policy"><b>Group policies</b><p>{selectedAdminGroup.policies}</p></div>
            <div className="lpg-admin-actions">
              {selectedAdminGroup.status === "active" && <button onClick={() => void adminAction(selectedAdminGroup,"suspend")} disabled={busy}><ShieldAlert size={14} /> Hide temporarily</button>}
              {selectedAdminGroup.status === "suspended" && <button onClick={() => void adminAction(selectedAdminGroup,"activate")} disabled={busy}>Restore group</button>}
              {selectedAdminGroup.status !== "terminated" && <button onClick={() => void adminAction(selectedAdminGroup,"terminate")} disabled={busy}>Terminate group</button>}
              <button className="danger" onClick={() => { if (window.confirm("Permanently delete this group and its messages, members and reports?")) void adminAction(selectedAdminGroup,"delete"); }} disabled={busy}><Trash2 size={14} /> Delete permanently</button>
            </div>
          </section>}
          <div className="lpg-section-heading"><h3>All group requests and groups</h3><span>{groups.length} total</span></div>
          <input className="lpg-admin-search" value={adminSearch} onChange={event => setAdminSearch(event.target.value)} placeholder="Search groups by name, purpose or status..." />
          {groups.filter(group => (group.name + " " + group.purpose + " " + group.status).toLowerCase().includes(adminSearch.toLowerCase())).map(group => <article className="lpg-admin-group" key={group.id}>
            <div><b>{group.name}</b><span className={"lpg-status " + group.status}>{group.status}</span><p>{group.purpose}</p><small>Created {new Date(group.created_at).toLocaleString()}</small></div>
            <div className="lpg-admin-actions">
              {group.status === "pending" && <><button onClick={() => void adminAction(group,"approve")} disabled={busy}><Check size={14} /> Approve</button><button onClick={() => void adminAction(group,"reject")} disabled={busy}>Reject</button></>}
              {group.status === "active" && <button onClick={() => void adminAction(group,"suspend")} disabled={busy}><ShieldAlert size={14} /> Suspend</button>}
              {group.status === "suspended" && <button onClick={() => void adminAction(group,"activate")} disabled={busy}>Restore</button>}
              {group.status !== "terminated" && <button onClick={() => void adminAction(group,"terminate")} disabled={busy}>Terminate</button>}
              <button className="danger" onClick={() => { if (window.confirm("Permanently delete this group and its messages, members and reports?")) void adminAction(group,"delete"); }} disabled={busy}><Trash2 size={14} /> Delete permanently</button>
            </div>
          </article>)}
          <div className="lpg-section-heading"><h3>Policy reports</h3><span>{reports.length} reports</span></div>
          {reports.length ? reports.map(report => <article className="lpg-report" key={report.id}><div><b>{groups.find(group => group.id === report.group_id)?.name || "Deleted group"}</b><p>{report.reason}</p><small>{new Date(report.created_at).toLocaleString()} · {report.status}</small></div><div><button onClick={() => void updateReport(report,"reviewed")}>Reviewed</button><button onClick={() => void updateReport(report,"actioned")}>Actioned</button><button onClick={() => void updateReport(report,"dismissed")}>Dismiss</button></div></article>) : <p className="lpg-muted">No reports have been submitted.</p>}
        </div>
      ) : selected ? (
        <div className="lpg-chat">
          <div className="lpg-chat-head"><button onClick={() => setSelected(null)}><ArrowLeft size={16} /> Groups</button><div><b>{selected.name}</b><small>{members.length} members · {selected.purpose}</small></div><span className="lpg-active-dot" /></div>
          <div className="lpg-policy"><Shield size={15} /><span>{selected.policies}</span></div>
          <div className="lpg-member-strip"><b>Members</b>{members.map(member => <span key={member.user_id}>{member.profile?.display_name || member.profile?.username || "Member"}{member.role === "owner" ? " · Owner" : ""}</span>)}</div>
          {members.some(member => member.user_id === user.id && ["owner","admin"].includes(member.role)) && <form className="lpg-add-member" onSubmit={addMember}><input value={memberUsername} onChange={event => setMemberUsername(event.target.value)} placeholder="Add member by username" /><button disabled={busy}><Plus size={14} /> Add</button></form>}
          <div className="lpg-messages">
            {messages.map(item => <article className={"lpg-message " + (item.sender_id === user.id ? "mine" : "")} key={item.id}><p>{item.body}</p><small>{item.sender_id === user.id ? "You" : members.find(member => member.user_id === item.sender_id)?.profile?.display_name || "Member"} · {new Date(item.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}{item.pending ? " · Waiting for connection" : ""}</small><button onClick={() => setReportMessage(item)} aria-label="Report message"><CircleAlert size={13} /></button></article>)}
            {!messages.length && <div className="lpg-empty"><MessageCircle size={26} /><p>Start the conversation in {selected.name}.</p></div>}
          </div>
          <form className="lpg-send" onSubmit={sendMessage}><input value={draft} onChange={event => setDraft(event.target.value)} placeholder={navigator.onLine ? "Write a group message..." : "Offline — message will send when connected"} /><button disabled={!draft.trim()}><Send size={17} /></button></form>
          {reportMessage && <form className="lpg-report-form" onSubmit={submitReport}><div><b>Report a message</b><button type="button" onClick={() => setReportMessage(null)}><X size={15} /></button></div><textarea required minLength={5} maxLength={1200} value={reportReason} onChange={event => setReportReason(event.target.value)} placeholder="Explain which group policy may have been violated..." /><button className="lpg-primary">Send report to administrator</button></form>}
        </div>
      ) : (
        <div className="lpg-list">
          {memberVisibleGroups.map(group => <button className="lpg-group-card" key={group.id} onClick={() => { if (group.status === "active" && myGroupIds.has(group.id)) setSelected(group); else if (group.creator_id === user.id) setNotice("This group request is " + group.status + "."); }}>
            <span className="lpg-group-icon"><Users size={21} /></span><span className="lpg-group-copy"><b>{group.name}</b><small>{group.purpose}</small><em className={"lpg-status " + group.status}>{group.status}</em></span><span className="lpg-group-arrow">›</span>
          </button>)}
          {!memberVisibleGroups.length && <div className="lpg-empty"><Users size={30} /><h3>Your groups start here</h3><p>Request a group and, once approved, invite people to build your community.</p><button className="lpg-primary" onClick={() => setShowRequest(true)}><Plus size={15} /> Request a group</button></div>}
        </div>
      )}
      <footer className="lpg-footer"><Crown size={13} /> {profile?.display_name || profile?.username || "Lumen Play"} · {queue.length} message{queue.length === 1 ? "" : "s"} waiting to sync</footer>
    </section>
  );
}
