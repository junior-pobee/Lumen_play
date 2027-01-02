import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { FormEvent } from "react";
import { ArrowLeft, BadgeCheck, MoreVertical, Bell, Camera, CircleAlert, CameraOff, Check, CheckCheck, Copy, Eraser, FileText, ImagePlus, MessageCircle, Mic, MicOff, Paperclip, Phone, PhoneOff, Plus, Search, Send, ShieldCheck, SmilePlus, Square, Trash2, Users, Video, X } from "lucide-react";
import { supabase } from "./supabaseClient";
import ChatPushSetup from "./ChatPushSetup";
import { sendChatPushNotification } from "./chatPushNotifications";

type GroupRow = { id: string; name: string; admin_id: string; created_at: string; purpose?: string; policies?: string; disabled_at?: string | null };
type GroupMember = { id: string; group_id: string; user_id: string; added_by: string; is_active: boolean; role?: string; profile?: GroupProfile };
type GroupProfile = { id: string; username: string; display_name: string; avatar_path?: string | null };
type GroupMessage = { id: string; group_id: string; sender_id: string; body: string; created_at: string; attachment_path?: string | null; attachment_name?: string | null; attachment_mime_type?: string | null; attachment_size?: number | null; attachment_batch_id?: string | null; attachment_url?: string; sender?: GroupProfile; reply_to?: { message_id: string; sender_id: string; sender_name: string; body: string; attachment_name?: string | null; attachment_mime_type?: string | null } | null };
type GroupReaction = { id: string; message_id: string; group_id: string; user_id: string; emoji: string };
type GroupSticker = { id: string; storage_path: string; sticker_name: string; mime_type: string; caption?: string | null; url?: string };
type BuiltInSticker = { id: string; name: string; category: string; color: string; face: string; words: string; motion: string };
type GroupCallSignal = { type: "invite" | "join" | "offer" | "answer" | "ice" | "leave" | "end" | "decline"; callId: string; from: string; to?: string; mediaType?: "audio" | "video"; description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit; callerName?: string };
type GroupCallState = "idle" | "outgoing" | "incoming" | "connecting" | "active";
const BUILT_IN_STICKERS: BuiltInSticker[] = [
{id:"lumen-lol",name:"Can't stop laughing",category:"Funny",color:"#ffd166",face:"laugh",words:"HAHA!",motion:"bounce"},
{id:"lumen-done",name:"I'm finished",category:"Funny",color:"#cdb4db",face:"laugh",words:"I'M DONE",motion:"wobble"},
{id:"cat-lol",name:"Laughing cat",category:"Funny",color:"#ffb4a2",face:"laugh",words:"LOL",motion:"bounce"},
{id:"frog-help",name:"Crying laughing",category:"Funny",color:"#a7e8bd",face:"laugh",words:"HELP!",motion:"shake"},
{id:"lumen-angry",name:"Very angry",category:"Angry",color:"#ff6b6b",face:"angry",words:"REALLY?!",motion:"shake"},
{id:"robot-no",name:"Absolutely not",category:"Angry",color:"#91c8ff",face:"angry",words:"NOPE",motion:"wobble"},
{id:"lumen-sad",name:"So sad",category:"Sad",color:"#8ecae6",face:"sad",words:"WHY ME?",motion:"float"},
{id:"cat-cry",name:"Tiny tears",category:"Sad",color:"#cdb4db",face:"sad",words:"SOB",motion:"float"},
{id:"lumen-party",name:"Let's go",category:"Happy",color:"#80ed99",face:"happy",words:"LET'S GO!",motion:"dance"},
{id:"frog-win",name:"Big win",category:"Happy",color:"#b7efc5",face:"happy",words:"WOOHOO!",motion:"bounce"},
{id:"lumen-love",name:"Sending love",category:"Love",color:"#ffafcc",face:"love",words:"LOVE YOU",motion:"float"},
{id:"cat-heart",name:"Heart eyes",category:"Love",color:"#ffc8dd",face:"love",words:"AWWW",motion:"bounce"},
{id:"lumen-sleep",name:"I'm sleepy",category:"Sleepy",color:"#cdb4db",face:"sleep",words:"ZZZ...",motion:"float"},
{id:"robot-tired",name:"Low battery",category:"Sleepy",color:"#adb5bd",face:"sleep",words:"1% LEFT",motion:"wobble"},
{id:"lumen-shock",name:"No way",category:"Surprised",color:"#ffd6a5",face:"shock",words:"WHAT?!",motion:"bounce"},
{id:"frog-shock",name:"Shook",category:"Surprised",color:"#caffbf",face:"shock",words:"OMG",motion:"shake"},

{id:"cat-proud",name:"Proud of you",category:"Cute",color:"#ffcc80",face:"happy",words:"PROUD!",motion:"bounce"},
{id:"frog-blush",name:"So adorable",category:"Cute",color:"#b7efc5",face:"love",words:"AWWW",motion:"float"},
{id:"robot-wave",name:"Hello there",category:"Cute",color:"#9bd4ff",face:"happy",words:"HELLO!",motion:"dance"},
{id:"lumen-thanks",name:"Thank you",category:"Happy",color:"#ffe08a",face:"happy",words:"THANKS!",motion:"bounce"},
{id:"lumen-clap",name:"Well done",category:"Celebration",color:"#ffbf69",face:"happy",words:"BRAVO!",motion:"dance"},
{id:"frog-party",name:"Party time",category:"Celebration",color:"#a8e6cf",face:"happy",words:"YAY!",motion:"dance"},
{id:"robot-win",name:"Achievement unlocked",category:"Celebration",color:"#a0c4ff",face:"happy",words:"LEVEL UP",motion:"bounce"},
{id:"cat-wow",name:"That's amazing",category:"Surprised",color:"#ffc6a5",face:"shock",words:"WOW!",motion:"bounce"},
{id:"frog-tears",name:"I'm emotional",category:"Sad",color:"#9be7c4",face:"sad",words:"AWW NO",motion:"float"},
{id:"cat-sleep",name:"Good night",category:"Sleepy",color:"#ffc6ff",face:"sleep",words:"NIGHT!",motion:"float"},
{id:"robot-love",name:"Sending a hug",category:"Love",color:"#a9d6ff",face:"love",words:"HUGS!",motion:"bounce"},
{id:"lumen-heart",name:"Big heart",category:"Love",color:"#ff9fbd",face:"love",words:"XOXO",motion:"float"},
{id:"frog-angry",name:"Not amused",category:"Angry",color:"#8bd9a8",face:"angry",words:"HMPH!",motion:"shake"},
{id:"robot-shock",name:"Mind blown",category:"Surprised",color:"#9bc7ff",face:"shock",words:"WHOA!",motion:"shake"},
{id:"cat-food",name:"Yummy",category:"Food",color:"#ffbd8b",face:"happy",words:"YUMMY!",motion:"bounce"},
{id:"lumen-nature",name:"Feeling fresh",category:"Nature",color:"#9fe3a8",face:"happy",words:"FRESH!",motion:"float"}
];
function builtInStickerSvg(item: BuiltInSticker) {
 const eye = item.face === "sleep" ? '<path d="M73 95q12 8 24 0M133 95q12 8 24 0" stroke="#25253a" stroke-width="7" fill="none" stroke-linecap="round"/>' : item.face === "angry" ? '<path d="M68 80l31 12M131 92l31-12" stroke="#25253a" stroke-width="8" stroke-linecap="round"/><circle cx="84" cy="105" r="7" fill="#25253a"/><circle cx="146" cy="105" r="7" fill="#25253a"/>' : item.face === "love" ? '<path d="M84 93c-18-22-39 5 0 31 39-26 18-53 0-31M146 93c-18-22-39 5 0 31 39-26 18-53 0-31" fill="#ef476f"/>' : item.face === "sad" ? '<circle cx="84" cy="103" r="7" fill="#25253a"/><circle cx="146" cy="103" r="7" fill="#25253a"/><path d="M145 116q18 24 8 38q-18 6-15-13" fill="#56cfe1"/>' : item.face === "shock" ? '<circle cx="84" cy="99" r="12" fill="#25253a"/><circle cx="146" cy="99" r="12" fill="#25253a"/>' : '<path d="M75 94q10-17 20 0M135 94q10-17 20 0" stroke="#25253a" stroke-width="7" fill="none" stroke-linecap="round"/>';
 const mouth = item.face === "sad" ? '<path d="M94 151q18-22 42 0" stroke="#25253a" stroke-width="7" fill="none"/>' : item.face === "sleep" ? '<path d="M100 137h20" stroke="#25253a" stroke-width="7" stroke-linecap="round"/>' : item.face === "shock" ? '<ellipse cx="115" cy="145" rx="13" ry="19" fill="#25253a"/>' : item.face === "angry" ? '<path d="M91 148q24-18 48 0" stroke="#25253a" stroke-width="8" fill="none"/>' : '<path d="M88 132q27 37 54 0" stroke="#25253a" stroke-width="8" fill="none" stroke-linecap="round"/>';
 const shape = item.id.includes("cat") ? '<path d="M57 79L51 28 91 54Q115 43 139 54L179 28 173 79" fill="' + item.color + '" stroke="#34344a" stroke-width="7" stroke-linejoin="round"/><ellipse cx="115" cy="119" rx="72" ry="75" fill="' + item.color + '" stroke="#34344a" stroke-width="7"/>' : item.id.includes("frog") ? '<ellipse cx="115" cy="121" rx="76" ry="74" fill="' + item.color + '" stroke="#34344a" stroke-width="7"/><circle cx="76" cy="65" r="29" fill="' + item.color + '" stroke="#34344a" stroke-width="7"/><circle cx="154" cy="65" r="29" fill="' + item.color + '" stroke="#34344a" stroke-width="7"/>' : item.id.includes("robot") ? '<rect x="47" y="50" width="136" height="137" rx="35" fill="' + item.color + '" stroke="#34344a" stroke-width="7"/><path d="M115 50V30M103 29h24" stroke="#34344a" stroke-width="7"/>' : '<path d="M115 39C67 39 44 76 49 128c5 48 34 71 66 71s61-23 66-71c5-52-18-89-66-89Z" fill="' + item.color + '" stroke="#34344a" stroke-width="7"/>';
 const words = item.words.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 230 250"><style>.char{transform-origin:115px 120px;animation:' + item.motion + ' 1s ease-in-out infinite alternate}@keyframes bounce{to{transform:translateY(-12px) rotate(4deg)}}@keyframes wobble{to{transform:rotate(8deg)}}@keyframes shake{to{transform:translateX(7px) rotate(4deg)}}@keyframes float{to{transform:translateY(-8px)}}@keyframes dance{to{transform:rotate(-10deg) translateY(-8px)}}</style><g class="char">' + shape + eye + mouth + '</g><path d="M24 52l5 13 13 5-13 5-5 13-5-13-13-5 13-5zM196 43l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="#ffb703"/><rect x="22" y="207" width="186" height="32" rx="16" fill="#25253a"/><text x="115" y="229" text-anchor="middle" font-family="Arial" font-size="17" font-weight="900" fill="white">' + words + '</text></svg>';
}

async function builtInStickerPng(item: BuiltInSticker): Promise<Blob> {
  const svgBlob = new Blob([builtInStickerSvg(item)], { type: "image/svg+xml" });
  const objectUrl = URL.createObjectURL(svgBlob);
  try {
    const image = new Image();
    image.src = objectUrl;
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Built-in sticker could not be rendered."));
    });
    const canvas = document.createElement("canvas");
    canvas.width = 920;
    canvas.height = 1000;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Sticker image conversion is unavailable.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Built-in sticker could not be converted.")), "image/png"));
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

const quickEmojis = ["😀","😂","🥰","😍","😎","😭","😮","🙏","👏","🔥","❤️","💯","👍","🎉","✨","🤝","🤔","😅","🥳","💡","🌍","🚀","💪","🙌","🤍","💚"];
const REACTION_EMOJIS = ["😀","😃","😄","😁","😆","😅","😂","🤣","🥲","😊","😇","🙂","🙃","😉","😍","🥰","😘","😋","😛","😜","🤪","🤗","🤭","🤫","🤔","🫡","🤐","🤨","😐","😑","😶","😏","🙄","😬","😮‍💨","😔","😪","🤤","😴","😷","🤒","🤕","🤢","🤮","🥵","🥶","🥴","😵","🤯","🤠","🥳","😎","🤓","🧐","😕","🫤","😟","🙁","☹️","😮","😯","😲","😳","🥺","🥹","😦","😧","😨","😰","😥","😢","😭","😱","😖","😣","😞","😓","😩","😫","🥱","😤","😡","😠","🤬","😈","👿","💀","💩","🤡","👻","👽","🤖","🎃","😺","😸","😹","😻","😼","😽","🙀","😿","😾","🫶","🤲","👐","🙌","👏","🤝","👍","👎","👊","✊","🤞","✌️","🤟","🤘","👌","🤌","🤏","👈","👉","👆","👇","☝️","✋","🤚","🖐️","👋","🤙","💪","🦾","🙏","💃","🕺","🐶","🐱","🐭","🐹","🐰","🦊","🐻","🐼","🐨","🐯","🦁","🐮","🐷","🐸","🐵","🙈","🙉","🙊","🐔","🐧","🐦","🦆","🦅","🦉","🦇","🐺","🐴","🦄","🐝","🦋","🐌","🐞","🐢","🐍","🦎","🦖","🐙","🦑","🦐","🦀","🐠","🐟","🐬","🐳","🦈","🐊","🐘","🦒","🦘","🐄","🐎","🐖","🐑","🦙","🐐","🦌","🐕","🐈","🐓","🦃","🦚","🦜","🕊️","🐇","🦝","🦦","🦥","🐿️","🦔","🌵","🌲","🌴","🌱","🌿","🍀","🍃","🍂","🍁","🍄","🌷","🌹","🌺","🌸","🌼","🌻","🌞","🌝","🌙","⭐","🌟","✨","⚡","🔥","💥","🌈","☀️","🌤️","⛅","☁️","🌧️","⛈️","❄️","☃️","💧","💦","☔","🌊","🍏","🍎","🍊","🍋","🍌","🍉","🍇","🍓","🫐","🍒","🍑","🥭","🍍","🥝","🍅","🍆","🥑","🥦","🥒","🌶️","🌽","🥕","🧄","🧅","🥔","🍞","🧀","🥚","🍳","🥞","🥓","🍗","🍔","🍟","🍕","🌮","🌯","🥗","🍝","🍜","🍣","🍱","🍤","🍚","🍦","🍨","🍩","🍪","🎂","🍰","🍫","🍿","☕","🍵","🧃","🥤","🧋","🍺","🍻","🥂","🍷","🍹","⚽","🏀","🏈","⚾","🎾","🏐","🏉","🎱","🏓","🏸","🥊","🥋","🎽","🛹","🏋️","🤸","🏄","🏊","🚴","🏆","🥇","🥈","🥉","🎖️","🎫","🎭","🎨","🎬","🎤","🎧","🎼","🎹","🥁","🎷","🎺","🎸","🎻","🎲","🎯","🎮","🧩","🚗","🚕","🚌","🚑","🚒","🚲","🏍️","✈️","🚀","🛸","🚁","⛵","🚢","🌍","🌎","🌏","🗺️","🏰","🏠","🏡","🏢","🏥","🏦","🏨","🏫","⛪","🕌","🛕","💌","💘","💝","💖","💗","💓","💞","💕","💟","❣️","💔","❤️","🩷","🧡","💛","💚","💙","🩵","💜","🤎","🖤","🩶","🤍","💯","💢","💬","🗯️","💭","💤","👀","🧠","🫀","🫁","👂","👃","👄","💋","🧬","🦠","💡","🔦","📱","💻","📷","🎥","📚","💰","💳","🎁","🎈","🎉","🎊","🎀","🔔","🎵","🎶","✅","❌","❗","❓","♻️","☮️","♾️","🔴","🟠","🟡","🟢","🔵","🟣","⚫","⚪","🇬🇭","🇺🇸","🇬🇧","🇳🇬","🇿🇦","🇰🇪","🇨🇦","🇫🇷","🇩🇪","🇯🇵","🇨🇳","🇮🇳","🇧🇷","🇦🇺","🇪🇸","🇮🇹","🇪🇬","🇦🇪","🇸🇦","🇸🇬","🇰🇷","🇷🇺","🇹🇷","🇺🇦","🇵🇰","🇧🇩","🇵🇭","🇮🇩","🇲🇾","🇹🇭","🇻🇳","🇪🇹","🇺🇬","🇹🇿","🇷🇼","🇨🇮","🇸🇳","🇲🇦","🇹🇬","🇧🇯","🇬🇲","🇸🇱","🇱🇷","🇬🇳","🇧🇫","🇳🇪"];

function avatarUrl(path?: string | null) {
  if (!path) return "";
  const url = new URL(supabase.storage.from("creator-avatars").getPublicUrl(path).data.publicUrl);
  url.searchParams.set("lumen_chat_avatar", "1");
  return url.toString();
}

function isEmojiOnlyMessage(value: string) {
  const text = value.trim();
  if (!text || !/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}]/u.test(text)) return false;
  return text.replace(/[\p{Extended_Pictographic}\p{Emoji_Presentation}\u{1F1E6}-\u{1F1FF}\uFE0F\uFE0E\u200D\u{1F3FB}-\u{1F3FF}\u20E3\u{E0020}-\u{E007F}\s]/gu, "") === "";
}

function renderGroupMessageBody(value: string) {
  const parts = value.split(/(https?:\/\/[^\s<]+|www\.[^\s<]+)/gi);
  return parts.map((part, index) => {
    if (/^(https?:\/\/|www\.)/i.test(part)) {
      const href = /^https?:\/\//i.test(part) ? part : "https://" + part;
      return <a key={index} href={href} target="_blank" rel="noopener noreferrer">{part}</a>;
    }
    return part;
  });
}

function groupTime(value: string) {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

type GroupCacheRecord = { key: string; value: any; saved_at: number };

function openGroupChatCache(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Offline group chat storage is unavailable."));
      return;
    }
    const request = indexedDB.open("lumen-play-chat-cache-v1", 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("records")) request.result.createObjectStore("records", { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Offline group chat storage could not be opened."));
  });
}

async function readGroupChatCache<T>(key: string): Promise<T | null> {
  try {
    const db = await openGroupChatCache();
    return await new Promise((resolve, reject) => {
      const request = db.transaction("records", "readonly").objectStore("records").get(key);
      request.onsuccess = () => {
        db.close();
        resolve((request.result as GroupCacheRecord | undefined)?.value ?? null);
      };
      request.onerror = () => {
        db.close();
        reject(request.error);
      };
    });
  } catch {
    return null;
  }
}

async function writeGroupChatCache(key: string, value: any): Promise<void> {
  try {
    const db = await openGroupChatCache();
    await new Promise<void>((resolve, reject) => {
      const request = db.transaction("records", "readwrite").objectStore("records").put({ key, value, saved_at: Date.now() } satisfies GroupCacheRecord);
      request.onsuccess = () => {
        db.close();
        resolve();
      };
      request.onerror = () => {
        db.close();
        reject(request.error);
      };
    });
  } catch {
    return;
  }
}

export default function LumenUserGroupChat({ active = true, onClose, targetGroupId, onOpenProfile, onOpenPrivateChat, onReportMessage }: { active?: boolean; onClose: () => void; targetGroupId: string; onOpenProfile?: (profile: GroupProfile) => void; onOpenPrivateChat?: (profile: GroupProfile) => void; onReportMessage?: (message: GroupMessage) => void }) {
  const [user, setUser] = useState<any>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<GroupProfile | null>(null);
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<GroupRow | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const [openMediaBundle, setOpenMediaBundle] = useState<GroupMessage[] | null>(null);
  const [openMediaIndex, setOpenMediaIndex] = useState(0);
  const [reactions, setReactions] = useState<GroupReaction[]>([]);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<NonNullable<GroupMessage["reply_to"]> | null>(null);
  const replyTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [reportTarget, setReportTarget] = useState<GroupMessage | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [reportBusy, setReportBusy] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [memberResults, setMemberResults] = useState<GroupProfile[]>([]);
  const [memberSearchBusy, setMemberSearchBusy] = useState(false);
  const [addingMemberId, setAddingMemberId] = useState<string | null>(null);
  const [membersOpen, setMembersOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [stickersOpen, setStickersOpen] = useState(false);
  const [stickers, setStickers] = useState<GroupSticker[]>([]);
  const [stickerTab, setStickerTab] = useState<"built-in" | "mine">("built-in");
  const [builtInCategory, setBuiltInCategory] = useState("All");
  const [stickerSearch, setStickerSearch] = useState("");
  const [stickerEditorOpen, setStickerEditorOpen] = useState(false);
  const [stickerSourceFile, setStickerSourceFile] = useState<File | null>(null);
  const [stickerPreviewUrl, setStickerPreviewUrl] = useState("");
  const [stickerCaptionSize, setStickerCaptionSize] = useState(5.5);
  const [stickerTool, setStickerTool] = useState<"crop" | "text" | "emoji">("crop");
  const [stickerCaptionColor, setStickerCaptionColor] = useState("#ffffff");
  const [stickerCaptionFont, setStickerCaptionFont] = useState("system-ui");
  const [stickerCaptionX, setStickerCaptionX] = useState(50);
  const [stickerCaptionY, setStickerCaptionY] = useState(82);
  const [stickerCropRatio, setStickerCropRatio] = useState("square");
  const [stickerZoom, setStickerZoom] = useState(1);
  const [stickerOutputSize, setStickerOutputSize] = useState(100);
  const [stickerShape, setStickerShape] = useState("rounded");
  const [stickerName, setStickerName] = useState("");
  const [stickerCaption, setStickerCaption] = useState("");
  const [savingSticker, setSavingSticker] = useState(false);
  const [notification, setNotification] = useState("");
  const [groupNameDraft, setGroupNameDraft] = useState("");
  const [showRenameForm, setShowRenameForm] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadByGroup, setUnreadByGroup] = useState<Record<string, number>>({});
  const [reactionMenuMessageId, setReactionMenuMessageId] = useState<string | null>(null);
  const [stickerMessageMenuId, setStickerMessageMenuId] = useState<string | null>(null);
  const [emojiPickerMessageId, setEmojiPickerMessageId] = useState<string | null>(null);
  const [emojiSearch, setEmojiSearch] = useState("");
  const [recording, setRecording] = useState(false);
  const [groupCallState, setGroupCallState] = useState<GroupCallState>("idle");
  const [groupCallChannelReady, setGroupCallChannelReady] = useState(false);
  const [groupCallMedia, setGroupCallMedia] = useState<"audio" | "video">("audio");
  const [groupCallId, setGroupCallId] = useState("");
  const [groupCallCaller, setGroupCallCaller] = useState("");
  const [groupCallMessage, setGroupCallMessage] = useState("");
  const [groupCallMuted, setGroupCallMuted] = useState(false);
  const [groupCallCameraOff, setGroupCallCameraOff] = useState(false);
  const [groupCallRemoteStreams, setGroupCallRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [groupCallLocalStream, setGroupCallLocalStream] = useState<MediaStream | null>(null);
  const groupCallChannelRef = useRef<any>(null);
  const groupCallSessionRef = useRef<string>("");
  const groupCallMediaRef = useRef<"audio" | "video">("audio");
  const groupCallLocalStreamRef = useRef<MediaStream | null>(null);
  const groupCallPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const groupCallIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const groupCallStateRef = useRef<GroupCallState>("idle");
  const groupCallTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const longPressRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const messageEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const selectedGroupRef = useRef<GroupRow | null>(null);
  const onCloseRef = useRef(onClose);
  selectedGroupRef.current = selectedGroup;
  onCloseRef.current = onClose;
  groupCallStateRef.current = groupCallState;

  useEffect(() => {
    const handleGroupDeleted = (event: Event) => {
      const detail = (event as CustomEvent<{ groupId?: string }>).detail;
      if (!detail?.groupId || selectedGroupRef.current?.id !== detail.groupId) return;
      setSelectedGroup(null);
      setMembers([]);
      setMessages([]);
      setReactions([]);
      setMembersOpen(false);
      setNotice("This community group was deleted. Your other groups and private chats are still available.");
    };
    window.addEventListener("lumen-community-group-deleted", handleGroupDeleted);
    return () => window.removeEventListener("lumen-community-group-deleted", handleGroupDeleted);
  }, []);

  async function restorePendingGroupCall(groupId: string, callerId: string) {
    if (!user?.id || groupCallStateRef.current !== "idle") return;
    const { data: call } = await supabase.from("lumen_group_calls").select("id,group_id,caller_id,media_type,created_at").eq("group_id", groupId).eq("caller_id", callerId).eq("status", "ringing").order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!call || Date.now() - new Date(call.created_at).getTime() > 45000) return;
    const { data: group } = await supabase.from("lumen_groups").select("id,name,creator_id,created_at,status,purpose,policies").eq("id", groupId).maybeSingle();
    if (!group || group.status !== "active") return;
    setSelectedGroup({ id: group.id, name: group.name, admin_id: group.creator_id, created_at: group.created_at, purpose: group.purpose, policies: group.policies });
    setGroupCallId(call.id);
    groupCallSessionRef.current = call.id;
    setGroupCallCaller(callerId);
    setGroupCallMedia(call.media_type as "audio" | "video");
    groupCallMediaRef.current = call.media_type as "audio" | "video";
    setGroupCallState("incoming");
    groupCallStateRef.current = "incoming";
  }

  async function sendGroupCallSignal(signal: any) {
    const channel = groupCallChannelRef.current;
    if (!channel || !user?.id) throw new Error("Group call signalling is not connected.");
    const result = await channel.send({ type: "broadcast", event: "group-call", payload: { ...signal, from: user.id } });
    if (result !== "ok") throw new Error("Could not send the group call signal.");
  }

  async function createGroupCallPeer(remoteId: string, callId: string, mediaType: "audio" | "video") {
    const existing = groupCallPeersRef.current.get(remoteId);
    if (existing) return existing;
    const stream = groupCallLocalStreamRef.current;
    if (!stream) throw new Error("Your microphone or camera is not ready.");
    const peer = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
    groupCallPeersRef.current.set(remoteId, peer);
    stream.getTracks().forEach(track => peer.addTrack(track, stream));
    peer.onicecandidate = event => {
      if (event.candidate) void sendGroupCallSignal({ type: "ice", callId, to: remoteId, candidate: event.candidate.toJSON() }).catch(() => setGroupCallMessage("A call network signal could not be sent."));
    };
    peer.ontrack = event => {
      const remoteStream = event.streams[0] || new MediaStream([event.track]);
      setGroupCallRemoteStreams(current => ({ ...current, [remoteId]: remoteStream }));
    };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === "failed") setGroupCallMessage("A participant's connection failed. They can try rejoining.");
      if (peer.connectionState === "closed" || peer.connectionState === "disconnected") setGroupCallRemoteStreams(current => { const next = { ...current }; delete next[remoteId]; return next; });
    };
    return peer;
  }

  async function makeGroupCallOffer(remoteId: string, callId: string, mediaType: "audio" | "video") {
    const peer = await createGroupCallPeer(remoteId, callId, mediaType);
    if (peer.signalingState !== "stable") return;
    const offer = await peer.createOffer();
    await peer.setLocalDescription(offer);
    await sendGroupCallSignal({ type: "offer", callId, to: remoteId, mediaType, description: peer.localDescription?.toJSON() });
  }

  async function startGroupCall(mediaType: "audio" | "video") {
    if (!selectedGroup || !user?.id || groupCallStateRef.current !== "idle") return;
    if (!groupCallChannelRef.current || !groupCallChannelReady) { setGroupCallMessage("Group call service is reconnecting. Try again in a moment."); return; }
    setGroupCallMessage("");
    setGroupCallMedia(mediaType);
    groupCallMediaRef.current = mediaType;
    const callId = crypto.randomUUID();
    setGroupCallId(callId);
    groupCallSessionRef.current = callId;
    setGroupCallCaller(user.id);
    setGroupCallState("outgoing");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Calls need a secure browser connection and microphone or camera permission.");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: mediaType === "video" ? { width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 15, max: 15 } } : false });
      groupCallLocalStreamRef.current = stream;
      setGroupCallLocalStream(stream);
      const session = await supabase.from("lumen_group_calls").insert({ id: callId, group_id: selectedGroup.id, caller_id: user.id, media_type: mediaType, status: "ringing" }).select("id").single();
      if (session.error) throw session.error;
      const invitees = members.filter(member => member.user_id !== user.id);
      const participants = [{ call_id: callId, group_id: selectedGroup.id, user_id: user.id, status: "joined", joined_at: new Date().toISOString() }, ...invitees.map(member => ({ call_id: callId, group_id: selectedGroup.id, user_id: member.user_id, status: "invited" }))];
      const savedParticipants = await supabase.from("lumen_group_call_participants").insert(participants);
      if (savedParticipants.error) throw savedParticipants.error;
      if (invitees.length) {
        const notices = await supabase.from("lumen_group_notifications").insert(invitees.map(member => ({ group_id: selectedGroup.id, recipient_id: member.user_id, actor_id: user.id, notification_type: "group_call_invite" })));
        if (notices.error) throw notices.error;
      }
      if (!groupCallChannelRef.current) throw new Error("Open group chat is not connected to call signalling yet.");
      await sendGroupCallSignal({ type: "invite", callId, mediaType, callerName: profile?.display_name || "A group member" });
      groupCallTimeoutRef.current = setTimeout(() => { if (groupCallStateRef.current === "outgoing") void finishGroupCall(true); }, 45000);
    } catch (error) {
      setGroupCallMessage(error instanceof Error ? error.message : "Could not start the group call.");
      await finishGroupCall(false);
    }
  }

  async function acceptGroupCall() {
    if (!groupCallId || !selectedGroup || !user?.id) return;
    setGroupCallState("connecting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: groupCallMedia === "video" ? { width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 15, max: 15 } } : false });
      groupCallLocalStreamRef.current = stream;
      setGroupCallLocalStream(stream);
      const updated = await supabase.from("lumen_group_call_participants").update({ status: "joined", joined_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("call_id", groupCallId).eq("user_id", user.id);
      if (updated.error) throw updated.error;
      await supabase.from("lumen_group_notifications").update({ read_at: new Date().toISOString() }).eq("group_id", selectedGroup.id).eq("actor_id", groupCallCaller).eq("recipient_id", user.id).eq("notification_type", "group_call_invite").is("read_at", null);
      await sendGroupCallSignal({ type: "join", callId: groupCallId, mediaType: groupCallMedia });
      const { data: joined } = await supabase.from("lumen_group_call_participants").select("user_id").eq("call_id", groupCallId).eq("status", "joined");
      for (const person of joined || []) if (person.user_id !== user.id && user.id.localeCompare(person.user_id) < 0) await makeGroupCallOffer(person.user_id, groupCallId, groupCallMedia);
      setGroupCallState("active");
    } catch (error) {
      setGroupCallMessage(error instanceof Error ? error.message : "Could not join the group call.");
      await finishGroupCall(false);
    }
  }

  async function finishGroupCall(notify = true) {
    const callId = groupCallSessionRef.current;
    const groupId = selectedGroupRef.current?.id;
    const wasCaller = groupCallCaller === user?.id;
    if (groupCallTimeoutRef.current) { clearTimeout(groupCallTimeoutRef.current); groupCallTimeoutRef.current = null; }
    if (notify && callId) await sendGroupCallSignal({ type: "leave", callId }).catch(() => undefined);
    groupCallPeersRef.current.forEach(peer => peer.close());
    groupCallPeersRef.current.clear();
    groupCallIceRef.current.clear();
    groupCallLocalStreamRef.current?.getTracks().forEach(track => track.stop());
    groupCallLocalStreamRef.current = null;
    setGroupCallLocalStream(null);
    setGroupCallRemoteStreams({});
    if (callId && user?.id) await supabase.from("lumen_group_call_participants").update({ status: "left", updated_at: new Date().toISOString() }).eq("call_id", callId).eq("user_id", user.id).eq("status", "joined");
    if (callId && groupId && wasCaller) {
      const { data: pending } = await supabase.from("lumen_group_call_participants").select("user_id").eq("call_id", callId).eq("status", "invited");
      for (const item of pending || []) {
        await supabase.from("lumen_group_call_participants").update({ status: "missed", updated_at: new Date().toISOString() }).eq("call_id", callId).eq("user_id", item.user_id);
        await supabase.from("lumen_group_notifications").update({ notification_type: groupCallMediaRef.current === "video" ? "missed_group_video_call" : "missed_group_audio_call" }).eq("group_id", groupId).eq("actor_id", user.id).eq("recipient_id", item.user_id).eq("notification_type", "group_call_invite");
      }
      await supabase.from("lumen_group_calls").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", callId);
      if (notify) await sendGroupCallSignal({ type: "end", callId }).catch(() => undefined);
    }
    setGroupCallState("idle");
    groupCallStateRef.current = "idle";
    setGroupCallId("");
    groupCallSessionRef.current = "";
    setGroupCallCaller("");
    setGroupCallMessage("");
    setGroupCallMuted(false);
    setGroupCallCameraOff(false);
  }

  async function handleGroupCallSignal(signal: GroupCallSignal) {
    if (!user?.id || signal.from === user.id || (signal.to && signal.to !== user.id)) return;
    if (signal.type === "invite") {
      if (groupCallStateRef.current !== "idle") {
        await sendGroupCallSignal({ type: "decline", callId: signal.callId, to: signal.from }).catch(() => undefined);
        return;
      }
      setGroupCallId(signal.callId);
      groupCallSessionRef.current = signal.callId;
      setGroupCallCaller(signal.from);
      setGroupCallMedia(signal.mediaType || "audio");
      groupCallMediaRef.current = signal.mediaType || "audio";
      setGroupCallState("incoming");
      return;
    }
    if (signal.callId !== groupCallSessionRef.current) return;
    if (signal.type === "join" && groupCallStateRef.current !== "idle") {
      if (groupCallTimeoutRef.current) { clearTimeout(groupCallTimeoutRef.current); groupCallTimeoutRef.current = null; }
      if (groupCallCaller === user.id) setGroupCallState("active");
      if (user.id.localeCompare(signal.from) < 0) {
      await makeGroupCallOffer(signal.from, signal.callId, signal.mediaType || groupCallMediaRef.current).catch(error => setGroupCallMessage(error instanceof Error ? error.message : "Could not connect a participant."));
      }
    } else if (signal.type === "offer" && signal.description) {
      const peer = await createGroupCallPeer(signal.from, signal.callId, signal.mediaType || groupCallMediaRef.current);
      await peer.setRemoteDescription(signal.description);
      const waiting = groupCallIceRef.current.get(signal.from) || [];
      groupCallIceRef.current.delete(signal.from);
      for (const candidate of waiting) await peer.addIceCandidate(candidate);
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      await sendGroupCallSignal({ type: "answer", callId: signal.callId, to: signal.from, description: peer.localDescription?.toJSON() });
      setGroupCallState("active");
    } else if (signal.type === "answer" && signal.description) {
      const peer = groupCallPeersRef.current.get(signal.from);
      if (peer) { await peer.setRemoteDescription(signal.description); const waiting = groupCallIceRef.current.get(signal.from) || []; groupCallIceRef.current.delete(signal.from); for (const candidate of waiting) await peer.addIceCandidate(candidate); setGroupCallState("active"); }
    } else if (signal.type === "ice" && signal.candidate) {
      const peer = groupCallPeersRef.current.get(signal.from);
      if (peer?.remoteDescription) await peer.addIceCandidate(signal.candidate).catch(() => undefined);
      else groupCallIceRef.current.set(signal.from, [...(groupCallIceRef.current.get(signal.from) || []), signal.candidate]);
    } else if (signal.type === "leave") {
      groupCallPeersRef.current.get(signal.from)?.close();
      groupCallPeersRef.current.delete(signal.from);
      setGroupCallRemoteStreams(current => { const next = { ...current }; delete next[signal.from]; return next; });
    } else if (signal.type === "end") {
      await finishGroupCall(false);
    } else if (signal.type === "decline") {
      setGroupCallMessage("A member declined the group call.");
    }
  }

  const loadGroups = useCallback(async () => {
    if (!user?.id) {
      setGroups([]);
      setLoading(false);
      return;
    }
    const cacheKey = "lumen-groups:" + user.id;
    if (!navigator.onLine) {
      const cached = await readGroupChatCache<GroupRow[]>(cacheKey);
      const next = cached || [];
      setGroups(next);
      setSelectedGroup(current => {
        const target = targetGroupId ? next.find(group => group.id === targetGroupId) : null;
        return target || (current && next.some(group => group.id === current.id) ? next.find(group => group.id === current.id) || current : null);
      });
      setLoading(false);
      setNotice(cached ? "Offline mode: showing groups and messages saved on this device. Sending requires internet." : "No saved group chats are available offline yet.");
      return;
    }
    const { data, error } = await supabase.from("lumen_group_members").select("group_id,lumen_groups(id,name,creator_id,created_at,status,purpose,policies)").eq("user_id", user.id);
    if (error) {
      const cached = await readGroupChatCache<GroupRow[]>(cacheKey);
      if (cached) {
        setGroups(cached);
        setSelectedGroup(current => current);
        setNotice("Could not reach the server. Showing groups saved on this device.");
      } else setNotice(error.message);
      setLoading(false);
      return;
    }
    const next = (data || []).map((row: any) => Array.isArray(row.lumen_groups) ? row.lumen_groups[0] : row.lumen_groups).filter((group: any) => group && group.status === "active").map((group: any) => ({ id: group.id, name: group.name, admin_id: group.creator_id, created_at: group.created_at, purpose: group.purpose, policies: group.policies, disabled_at: null })) as GroupRow[];
    setGroups(next);
    void writeGroupChatCache(cacheKey, next);
    const currentGroup = selectedGroupRef.current;
    if (currentGroup && !next.some(group => group.id === currentGroup.id)) {
      setSelectedGroup(null);
      setMembers([]);
      setMessages([]);
      setReactions([]);
      setMembersOpen(false);
      onCloseRef.current();
    } else {
      setSelectedGroup(current => {
        const target = targetGroupId ? next.find(group => group.id === targetGroupId) : null;
        return target || (current && next.some(group => group.id === current.id) ? next.find(group => group.id === current.id) || current : null);
      });
    }
    setLoading(false);
  }, [user?.id, targetGroupId]);

  const loadMembers = useCallback(async (groupId: string) => {
    const { data, error } = await supabase.from("lumen_group_members").select("group_id,user_id,added_by,role,joined_at").eq("group_id", groupId).order("joined_at", { ascending: true });
    if (error) {
      setNotice(error.message);
      return;
    }
    const rows = data || [];
    const ids = rows.map((row: any) => row.user_id);
    const people = ids.length ? await supabase.from("profiles").select("id,username,display_name,avatar_path").in("id", ids) : { data: [] };
    const byId = new Map((people.data || []).map((person: any) => [person.id, person]));
    setMembers(rows.map((row: any) => ({ ...row, id: row.user_id, is_active: true, profile: byId.get(row.user_id) as GroupProfile | undefined })));
  }, []);

  const loadMessages = useCallback(async (groupId: string) => {
    const cacheKey = "lumen-group-messages:" + user?.id + ":" + groupId;
    if (!navigator.onLine) {
      const cached = await readGroupChatCache<GroupMessage[]>(cacheKey);
      if (cached) {
        setMessages(cached);
        setNotice("Offline mode: showing group messages saved on this device. Sending requires internet.");
      } else {
        setMessages([]);
        setNotice("No saved messages are available for this group offline yet.");
      }
      return;
    }
    const { data, error } = await supabase.from("lumen_group_messages").select("id,group_id,sender_id,body,created_at,attachment_path,attachment_name,attachment_mime_type,attachment_size,attachment_batch_id,reply_to").eq("group_id", groupId).order("created_at", { ascending: true }).limit(150);
    if (error) {
      const cached = await readGroupChatCache<GroupMessage[]>(cacheKey);
      if (cached) {
        setMessages(cached.map(message => ({ ...message, attachment_url: "" })));
        setNotice("Could not refresh this group. Showing messages saved on this device.");
      } else setNotice(error.message);
      return;
    }
    const rows = data || [];
    const hiddenResult = user?.id ? await supabase.from("lumen_group_message_hides").select("message_id").eq("user_id", user.id).in("message_id", rows.map((row: any) => row.id)) : { data: [] as any[] };
    const hiddenIds = new Set((hiddenResult.data || []).map((row: any) => row.message_id));
    const visibleRows = rows.filter((row: any) => !hiddenIds.has(row.id));
    const ids = Array.from(new Set(visibleRows.map((row: any) => row.sender_id)));
    const [people, attachmentResult] = await Promise.all([
      ids.length ? supabase.from("profiles").select("id,username,display_name,avatar_path").in("id", ids) : Promise.resolve({ data: [] as any[] }),
      visibleRows.some((row: any) => row.attachment_path) ? supabase.storage.from("chat-attachments").createSignedUrls(visibleRows.filter((row: any) => row.attachment_path).map((row: any) => row.attachment_path), 3600) : Promise.resolve({ data: [] as any[], error: null })
    ]);
    const byId = new Map((people.data || []).map((person: any) => [person.id, person]));
    let attachmentIndex = 0;
    const resolved = visibleRows.map((row: any) => {
      const signed = row.attachment_path ? attachmentResult.data?.[attachmentIndex++]?.signedUrl || "" : "";
      return { ...row, sender: byId.get(row.sender_id), attachment_url: signed } as GroupMessage;
    });
    setMessages(resolved);
    void writeGroupChatCache(cacheKey, resolved);
    const messageIds = resolved.map(row => row.id);
    if (messageIds.length) {
      const reactionResult = await supabase.from("lumen_group_reactions").select("id,message_id,group_id,user_id,emoji").in("message_id", messageIds);
      if (!reactionResult.error) setReactions(reactionResult.data || []);
    } else {
      setReactions([]);
    }
  }, [user?.id]);

  const refreshGroupUnread = useCallback(async () => {
    if (!user?.id) { setUnreadByGroup({}); return; }
    const { data, error } = await supabase.from("lumen_group_notifications").select("group_id").eq("recipient_id", user.id).eq("notification_type", "group_message").is("read_at", null).limit(500);
    if (error) return;
    const counts: Record<string, number> = {};
    (data || []).forEach((row: any) => { counts[row.group_id] = (counts[row.group_id] || 0) + 1; });
    setUnreadByGroup(counts);
  }, [user?.id]);

  const markGroupRead = useCallback(async (groupId: string) => {
    if (!user?.id) return;
    await supabase.from("lumen_group_notifications").update({ read_at: new Date().toISOString() }).eq("recipient_id", user.id).eq("group_id", groupId).eq("notification_type", "group_message").is("read_at", null);
    await refreshGroupUnread();
  }, [user?.id, refreshGroupUnread]);

  const loadProfileAndSession = useCallback(async () => {
    try {
      const { data } = await supabase.auth.getSession();
      const current = data.session?.user || null;
      setUser(current);
      setAuthReady(true);
      if (current?.id) {
        if (!navigator.onLine) {
          const cachedProfile = await readGroupChatCache<GroupProfile>("profile:" + current.id);
          if (cachedProfile) setProfile(cachedProfile);
          return;
        }
        const result = await supabase.from("profiles").select("id,username,display_name,avatar_path").eq("id", current.id).maybeSingle();
        if (result.data) {
          setProfile(result.data);
          void writeGroupChatCache("profile:" + current.id, result.data);
        } else {
          const cachedProfile = await readGroupChatCache<GroupProfile>("profile:" + current.id);
          if (cachedProfile) setProfile(cachedProfile);
        }
      }
    } catch {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    void loadProfileAndSession();
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.user) setUser(session.user);
      else if (event === "SIGNED_OUT" || event === "INITIAL_SESSION") setUser(null);
      if (event === "INITIAL_SESSION") setAuthReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, [loadProfileAndSession]);

  useEffect(() => {
    if (!user?.id || !active) return;
    const loadPendingGroupNotices = async () => {
      const { data } = await supabase.from("lumen_group_notifications").select("id,group_id,actor_id,notification_type,created_at").eq("recipient_id", user.id).is("read_at", null).order("created_at", { ascending: false }).limit(20);
      const visibleNotices = (data || []).filter(item => item.notification_type !== "group_message");
      await refreshGroupUnread();
      if (!visibleNotices.length) return;
      const latest = visibleNotices[0];
      const [actor, group] = await Promise.all([
        supabase.from("profiles").select("display_name").eq("id", latest.actor_id).maybeSingle(),
        supabase.from("lumen_groups").select("name").eq("id", latest.group_id).maybeSingle()
      ]);
      if (latest.notification_type === "group_call_invite") void restorePendingGroupCall(latest.group_id, latest.actor_id);
      setNotification(latest.notification_type === "added_to_group" ? (actor.data?.display_name || "A creator") + " added you to " + (group.data?.name || "a group") : latest.notification_type === "missed_group_audio_call" ? "Missed group audio call in " + (group.data?.name || "your group") : latest.notification_type === "missed_group_video_call" ? "Missed group video call in " + (group.data?.name || "your group") : latest.notification_type === "group_call_invite" ? "Incoming group call in " + (group.data?.name || "your group") : "New activity in " + (group.data?.name || "your creator group"));
      setUnreadCount(visibleNotices.length);
      await supabase.from("lumen_group_notifications").update({ read_at: new Date().toISOString() }).in("id", visibleNotices.map(item => item.id));
    };
    void loadPendingGroupNotices();
  }, [user?.id, active, refreshGroupUnread]);

  useEffect(() => {
    if (!user?.id || !active) return;
    void refreshGroupUnread();
    void loadGroups();
    const channel = supabase.channel("creator-groups-user-" + user.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "lumen_group_members", filter: "user_id=eq." + user.id }, () => { void loadGroups(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "lumen_groups" }, () => { void loadGroups(); })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "lumen_group_notifications", filter: "recipient_id=eq." + user.id }, async payload => {
        const row = payload.new as any;
        if (row.notification_type === "group_message") {
          if (selectedGroupRef.current?.id === row.group_id && document.visibilityState === "visible") void markGroupRead(row.group_id);
          else void refreshGroupUnread();
          return;
        }
        const [actor, group] = await Promise.all([
          supabase.from("profiles").select("display_name").eq("id", row.actor_id).maybeSingle(),
          supabase.from("lumen_groups").select("name").eq("id", row.group_id).maybeSingle()
        ]);
        if (row.notification_type === "group_call_invite") void restorePendingGroupCall(row.group_id, row.actor_id);
        setNotification(row.notification_type === "added_to_group" ? (actor.data?.display_name || "A creator") + " added you to " + (group.data?.name || "a group") : row.notification_type === "missed_group_audio_call" ? "Missed group audio call in " + (group.data?.name || "your group") : row.notification_type === "missed_group_video_call" ? "Missed group video call in " + (group.data?.name || "your group") : row.notification_type === "group_call_invite" ? "Incoming group call in " + (group.data?.name || "your group") : "New activity in " + (group.data?.name || "your creator group"));
        setUnreadCount(value => value + 1);
        void loadGroups();
      })
      .subscribe();
    const recover = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        supabase.realtime.connect();
        void loadGroups();
        void refreshGroupUnread();
        if (selectedGroupRef.current) {
          const groupId = selectedGroupRef.current.id;
          void loadMessages(groupId).then(() => markGroupRead(groupId));
        }
      }
    };
    document.addEventListener("visibilitychange", recover);
    window.addEventListener("online", recover);
    window.addEventListener("focus", recover);
    window.addEventListener("pageshow", recover);
    return () => {
      document.removeEventListener("visibilitychange", recover);
      window.removeEventListener("online", recover);
      window.removeEventListener("focus", recover);
      window.removeEventListener("pageshow", recover);
      void supabase.removeChannel(channel);
    };
  }, [user?.id, active, loadGroups, loadMessages, refreshGroupUnread, markGroupRead]);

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
    const channel = supabase.channel("lumen-group-call:" + selectedGroup.id, { config: { private: true, broadcast: { ack: false, self: false } } })
      .on("broadcast", { event: "group-call" }, payload => { void handleGroupCallSignal(payload.payload as GroupCallSignal).catch(error => setGroupCallMessage(error instanceof Error ? error.message : "Group call signalling failed.")); })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "lumen_group_messages", filter: "group_id=eq." + selectedGroup.id }, async payload => {
        const row = payload.new as any;
        if (row.sender_id === user?.id) return;
        const [senderResult, signedResult] = await Promise.all([
          supabase.from("profiles").select("id,username,display_name,avatar_path").eq("id", row.sender_id).maybeSingle(),
          row.attachment_path ? supabase.storage.from("chat-attachments").createSignedUrl(row.attachment_path, 3600) : Promise.resolve({ data: null })
        ]);
        const incoming = { ...row, sender: senderResult.data || undefined, attachment_url: signedResult.data?.signedUrl || "" } as GroupMessage;
        setMessages(current => {
          const next = current.some(item => item.id === incoming.id) ? current : [...current, incoming];
          void writeGroupChatCache("lumen-group-messages:" + user?.id + ":" + incoming.group_id, next.map(message => ({ ...message, attachment_url: "" })));
          return next;
        });
        if (selectedGroupRef.current?.id === incoming.group_id && document.visibilityState === "visible") void markGroupRead(incoming.group_id);
      })
      .on("broadcast", { event: "group-message-deleted" }, payload => {
        const deleted = payload.payload as { group_id?: string; message_id?: string };
        if (deleted.group_id !== selectedGroup.id || !deleted.message_id) return;
        setMessages(current => {
          const next = current.filter(item => item.id !== deleted.message_id);
          void writeGroupChatCache("lumen-group-messages:" + user?.id + ":" + selectedGroup.id, next.map(message => ({ ...message, attachment_url: "" })));
          return next;
        });
        setReactions(current => current.filter(item => item.message_id !== deleted.message_id));
      })
      .on("broadcast", { event: "group-reaction-removed" }, payload => {
        const removed = payload.payload as { group_id?: string; reaction_id?: string };
        if (removed.group_id !== selectedGroup.id || !removed.reaction_id) return;
        setReactions(current => current.filter(item => item.id !== removed.reaction_id));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "lumen_group_members", filter: "group_id=eq." + selectedGroup.id }, () => { void loadMembers(selectedGroup.id); void loadGroups(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "lumen_group_reactions", filter: "group_id=eq." + selectedGroup.id }, payload => {
        const changed = (payload.eventType === "DELETE" ? payload.old : payload.new) as GroupReaction;
        if (!changed?.id) return;
        setReactions(current => {
          if (payload.eventType === "DELETE") return current.filter(item => item.id !== changed.id);
          return [...current.filter(item => item.id !== changed.id && !(item.message_id === changed.message_id && item.user_id === changed.user_id)), payload.new as GroupReaction];
        });
      })
      .subscribe((status: string, error?: Error) => {
        const connected = status === "SUBSCRIBED";
        setGroupCallChannelReady(connected);
        if (!connected && (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED")) {
          setNotice(error?.message || "Live group messaging connection interrupted. Reconnecting…");
        }
      });
    groupCallChannelRef.current = channel;
    setGroupCallChannelReady(false);
    return () => { if (groupCallChannelRef.current === channel) groupCallChannelRef.current = null; setGroupCallChannelReady(false); void supabase.removeChannel(channel); };
  }, [selectedGroup?.id, active, user?.id, loadMembers, loadMessages, loadGroups, markGroupRead]);

  useEffect(() => () => {
    cancelMessageLongPress();
    recordingStreamRef.current?.getTracks().forEach(track => track.stop());
    if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
  }, []);

  useEffect(() => {
    if (!active || !selectedGroup?.id) return;
    let secondFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        const container = messageEndRef.current?.closest(".chat-messages") as HTMLElement | null;
        if (!container) return;
        container.scrollTop = container.scrollHeight;
      });
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      if (secondFrame) cancelAnimationFrame(secondFrame);
    };
  }, [active, messages, selectedGroup?.id]);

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

  const isAdmin = Boolean(selectedGroup && members.some(member => member.user_id === user?.id && ["owner","admin"].includes((member as any).role)));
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
    if (!selectedGroup || !user?.id || addingMemberId) return;
    const groupId = selectedGroup.id;
    setAddingMemberId(person.id);
    setNotice("");
    try {
      const existing = await supabase.from("lumen_group_members").select("user_id").eq("group_id", groupId).eq("user_id", person.id).maybeSingle();
      if (existing.error) throw existing.error;
      if (existing.data) {
        setNotice("This creator is already in the group.");
        setMemberResults(current => current.filter(item => item.id !== person.id));
        return;
      }
      const inserted = await supabase.from("lumen_group_members").insert({ group_id: groupId, user_id: person.id, added_by: user.id, role: "member" });
      if (inserted.error) throw inserted.error;
      const { error: notificationError } = await supabase.from("lumen_group_notifications").insert({ group_id: groupId, recipient_id: person.id, actor_id: user.id, notification_type: "added_to_group" });
      setNotice(notificationError ? "Creator added, but the notification could not be delivered." : "Creator added to the group.");
      setMemberResults(current => current.filter(item => item.id !== person.id));
      await loadMembers(groupId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not add this creator to the group.");
    } finally {
      setAddingMemberId(null);
    }
  }

  async function removeGroupMember(member: GroupMember) {
    if (!selectedGroup || !isAdmin || member.user_id === user?.id) return;
    const { error } = await supabase.from("lumen_group_members").delete().eq("group_id", selectedGroup.id).eq("user_id", member.user_id);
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
    const { error } = await supabase.from("lumen_groups").update({ name: groupNameDraft.trim(), updated_at: new Date().toISOString() }).eq("id", selectedGroup.id);
    if (error) setNotice(error.message);
    else {
      const updated = { ...selectedGroup, name: groupNameDraft.trim() };
      setSelectedGroup(updated);
      setGroups(current => current.map(group => group.id === updated.id ? updated : group));
      setNotice("Group name updated.");
      setShowRenameForm(false);
    }
    setRenaming(false);
  }

  async function submitMessageReport(event: FormEvent) {
    event.preventDefault();
    if (!selectedGroup || !user?.id || !reportTarget || reportTarget.sender_id === user.id || reportBusy) return;
    const reason = reportReason.trim();
    if (reason.length < 5) {
      setNotice("Please provide at least 5 characters explaining the report.");
      return;
    }
    if (!navigator.onLine) {
      setNotice("Connect to the internet to submit a report.");
      return;
    }
    setReportBusy(true);
    try {
      const { error } = await supabase.from("lumen_group_reports").insert({ group_id: selectedGroup.id, reporter_id: user.id, message_id: reportTarget.id, reason });
      if (error) throw error;
      setReportTarget(null);
      setReportReason("");
      setNotice("Your report has been sent to the Lumen Play administrator.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Your report could not be submitted. Please try again.");
    } finally {
      setReportBusy(false);
    }
  }

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    const selected = files.length ? files : file ? [file] : [];
    if (!selectedGroup || !user?.id || sending || (!draft.trim() && !selected.length)) return;
    if (!navigator.onLine) {
      setNotice("Connect to the internet to send group messages.");
      return;
    }
    setSending(true);
    const batchId = selected.length > 1 ? crypto.randomUUID() : null;
    const uploadedPaths: string[] = [];
    const inserted: any[] = [];
    try {
      for (let index = 0; index < Math.max(1, selected.length); index++) {
        const currentFile = selected[index];
        let attachment: Record<string, any> = {};
        if (currentFile) {
          const safeName = currentFile.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120) || "attachment";
          const path = selectedGroup.id + "/" + user.id + "/" + crypto.randomUUID() + "-" + safeName;
          const { error: uploadError } = await supabase.storage.from("chat-attachments").upload(path, currentFile, { cacheControl: "3600", upsert: false, contentType: currentFile.type || "application/octet-stream" });
          if (uploadError) throw uploadError;
          uploadedPaths.push(path);
          attachment = { attachment_path: path, attachment_name: currentFile.name, attachment_mime_type: currentFile.type || "application/octet-stream", attachment_size: currentFile.size, attachment_batch_id: batchId };
        }
        const { data, error } = await supabase.from("lumen_group_messages").insert({ group_id: selectedGroup.id, sender_id: user.id, body: index === 0 ? draft.trim() : "", reply_to: index === 0 ? replyTo : null, ...attachment }).select("id,group_id,sender_id,body,created_at,attachment_path,attachment_name,attachment_mime_type,attachment_size,attachment_batch_id,reply_to").single();
        if (error) throw error;
        if (data) inserted.push(data);
      }
      if (inserted[0]?.id) void sendChatPushNotification("group", inserted[0].id);
      const sender = profile || { id: user.id, username: "", display_name: "You" };
      const resolved = await Promise.all(inserted.map(async item => {
        const signed = item.attachment_path ? await supabase.storage.from("chat-attachments").createSignedUrl(item.attachment_path, 3600) : { data: null };
        return { ...item, sender, attachment_url: signed.data?.signedUrl || "" } as GroupMessage;
      }));
      setMessages(current => {
        const next = [...current, ...resolved];
        void writeGroupChatCache("lumen-group-messages:" + user.id + ":" + selectedGroup.id, next.map(message => ({ ...message, attachment_url: "" })));
        return next;
      });
      setDraft("");
      setReplyTo(null);
      setFile(null);
      setFiles([]);
      setEmojiOpen(false);
      setStickersOpen(false);
    } catch (error) {
      if (uploadedPaths.length) await supabase.storage.from("chat-attachments").remove(uploadedPaths);
      setNotice(error instanceof Error ? error.message : "Could not send the selected media.");
    } finally {
      setSending(false);
    }
  }

  async function saveGroupStickerFile(file: File, caption: string, name: string, captionOptions = { size: 5.5, x: 50, y: 82, ratio: "square", zoom: 1, outputSize: 100, shape: "rounded", color: "#ffffff", font: "system-ui" }) {
    if (!user?.id) return;
    if (!(file.type.startsWith("image/") || ["video/mp4","video/webm"].includes(file.type))) throw new Error("Import an image, GIF, WebP sticker, or short MP4/WebM video.");
    if (file.size > 10 * 1024 * 1024) throw new Error("Stickers must be 10 MB or smaller.");
    if (file.type.startsWith("video/")) {
      const probe = document.createElement("video");
      probe.preload = "metadata";
      const probeUrl = URL.createObjectURL(file);
      await new Promise<void>((resolve, reject) => { probe.onloadedmetadata = () => { URL.revokeObjectURL(probeUrl); if (probe.duration > 5.1) reject(new Error("Video stickers must be 5 seconds or shorter.")); else resolve(); }; probe.onerror = () => { URL.revokeObjectURL(probeUrl); reject(new Error("Video sticker could not be opened.")); }; probe.src = probeUrl; });
    }
    let finalFile = file;
    if (file.type.startsWith("image/") && file.type !== "image/gif") {
      const imageUrl = URL.createObjectURL(file);
      const image = new Image();
      await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error("Image could not be opened.")); image.src = imageUrl; });
      const ratioMap: Record<string, number> = { square: 1, portrait: 4 / 5, landscape: 5 / 4, story: 9 / 16, original: image.naturalWidth / image.naturalHeight };
      const ratio = ratioMap[captionOptions.ratio] || 1;
      const maxSide = Math.max(256, Math.min(1200, Math.round(900 * captionOptions.outputSize / 100)));
      const width = ratio >= 1 ? maxSide : Math.round(maxSide * ratio);
      const height = ratio >= 1 ? Math.round(maxSide / ratio) : maxSide;
      const canvas = document.createElement("canvas");
      canvas.width = width; canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) { URL.revokeObjectURL(imageUrl); throw new Error("Image editing is unavailable."); }
      context.save();
      if (captionOptions.shape === "circle") { context.beginPath(); context.ellipse(width / 2, height / 2, width / 2, height / 2, 0, 0, Math.PI * 2); context.clip(); }
      else if (captionOptions.shape === "diamond") { context.beginPath(); context.moveTo(width / 2, 0); context.lineTo(width, height / 2); context.lineTo(width / 2, height); context.lineTo(0, height / 2); context.closePath(); context.clip(); }
      else if (captionOptions.shape === "rounded") { const radius = Math.min(width, height) * .12; context.beginPath(); context.roundRect(0, 0, width, height, radius); context.clip(); }
      const sourceRatio = image.naturalWidth / image.naturalHeight;
      let cropWidth = image.naturalWidth, cropHeight = image.naturalHeight;
      if (sourceRatio > ratio) cropWidth = image.naturalHeight * ratio; else cropHeight = image.naturalWidth / ratio;
      cropWidth /= Math.max(1, captionOptions.zoom); cropHeight /= Math.max(1, captionOptions.zoom);
      const sx = (image.naturalWidth - cropWidth) / 2, sy = (image.naturalHeight - cropHeight) / 2;
      context.drawImage(image, sx, sy, cropWidth, cropHeight, 0, 0, width, height);
      context.restore();
      if (caption.trim()) {
        const fontSize = Math.max(12, Math.round(width * captionOptions.size / 100));
        context.font = "bold " + fontSize + "px " + captionOptions.font;
        context.textAlign = "center"; context.textBaseline = "middle"; context.lineWidth = Math.max(2, fontSize * .13); context.lineJoin = "round"; context.strokeStyle = "#111827"; context.fillStyle = captionOptions.color;
        const words = caption.trim().split(/\\s+/); const lines: string[] = []; let line = "";
        words.forEach(word => { const next = line ? line + " " + word : word; if (context.measureText(next).width > width * .88 && line) { lines.push(line); line = word; } else line = next; });
        if (line) lines.push(line);
        const visibleLines = lines.slice(0, 4);
        const lineHeight = fontSize * 1.18;
        const centerY = height * captionOptions.y / 100;
        visibleLines.forEach((text, index) => { const y = centerY + (index - (visibleLines.length - 1) / 2) * lineHeight; context.strokeText(text, width * captionOptions.x / 100, y); context.fillText(text, width * captionOptions.x / 100, y); });
      }
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("Sticker edit failed.")), "image/png"));
      finalFile = new File([blob], "sticker.png", { type: "image/png" });
      URL.revokeObjectURL(imageUrl);
    }
    const ext = finalFile.name.split(".").pop()?.replace(/[^a-z0-9]/gi, "") || "png";
    const path = user.id + "/" + crypto.randomUUID() + "." + ext;
    const { error: uploadError } = await supabase.storage.from("lumen-stickers").upload(path, finalFile, { cacheControl: "3600", upsert: false, contentType: finalFile.type });
    if (uploadError) throw uploadError;
    const { error } = await supabase.from("user_stickers").insert({ user_id: user.id, storage_path: path, sticker_name: name.trim() || "My sticker", mime_type: finalFile.type, media_type: finalFile.type.startsWith("video/") ? "video" : "image", file_size: finalFile.size, caption: caption.trim(), source_user_id: null, source_message_id: null });
    if (error) { await supabase.storage.from("lumen-stickers").remove([path]); throw error; }
    const { data: savedRows, error: savedError } = await supabase.from("user_stickers").select("id,storage_path,sticker_name,mime_type,caption").eq("user_id", user.id).order("created_at", { ascending: false });
    if (savedError) throw savedError;
    const saved = savedRows || [];
    const signed = saved.length ? await supabase.storage.from("lumen-stickers").createSignedUrls(saved.map(row => row.storage_path), 3600) : { data: [] as any[] };
    setStickers(saved.map((row, index) => ({ ...row, url: signed.data?.[index]?.signedUrl || "" })));
  }
  function importStickerFile(file?: File | null) {
    if (!file) return;
    const extension = file.name.split(".").pop()?.toLowerCase() || "";
    const mimeByExtension: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", avif: "image/avif", bmp: "image/bmp", mp4: "video/mp4", webm: "video/webm" };
    const type = file.type || mimeByExtension[extension] || "";
    if (!(type.startsWith("image/") || ["video/mp4", "video/webm"].includes(type))) {
      setNotice("Choose an image, GIF, WebP sticker, or MP4/WebM video.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setNotice("Stickers must be 10 MB or smaller.");
      return;
    }
    const normalized = file.type ? file : new File([file], file.name, { type });
    setStickerSourceFile(normalized);
    setStickerPreviewUrl(URL.createObjectURL(normalized));
    setNotice("");
  }
  async function createGroupSticker() {
    if (!stickerSourceFile || savingSticker) return;
    setSavingSticker(true);
    try {
      await saveGroupStickerFile(stickerSourceFile, stickerCaption, stickerName, { size: stickerCaptionSize, x: stickerCaptionX, y: stickerCaptionY, ratio: stickerCropRatio, zoom: stickerZoom, outputSize: stickerOutputSize, shape: stickerShape, color: stickerCaptionColor, font: stickerCaptionFont });
      setStickerEditorOpen(false);
      setStickersOpen(true);
      setStickerSourceFile(null);
      setStickerPreviewUrl("");
      setStickerCaption("");
      setStickerName("");
      setStickerCaptionSize(5.5);
      setStickerCaptionX(50);
      setStickerCaptionY(82);
      setStickerCropRatio("square");
      setStickerZoom(1);
      setStickerOutputSize(100);
      setStickerShape("rounded");
      setStickerTab("mine");
      setNotice("Sticker saved to your account.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save sticker.");
    } finally {
      setSavingSticker(false);
    }
  }

  async function deleteGroupSavedSticker(sticker: GroupSticker) {
    if (!user?.id || !sticker?.id || !sticker?.storage_path) return;
    if (!window.confirm("Permanently delete this sticker from your sticker pack?")) return;
    const { error: rowError } = await supabase.from("user_stickers").delete().eq("id", sticker.id).eq("user_id", user.id);
    if (rowError) { setNotice(rowError.message); return; }
    const { error: fileError } = await supabase.storage.from("lumen-stickers").remove([sticker.storage_path]);
    setStickers(current => current.filter(item => item.id !== sticker.id));
    if (fileError) setNotice("Sticker removed from your pack, but its stored file could not be cleared: " + fileError.message);
    else setNotice("Sticker permanently deleted from your pack.");
  }

  async function saveReceivedGroupSticker(message: GroupMessage) {
    if (!message.attachment_url || !message.attachment_mime_type || !message.attachment_name?.startsWith("sticker:")) return;
    try {
      const response = await fetch(message.attachment_url);
      if (!response.ok) throw new Error("Sticker unavailable.");
      const blob = await response.blob();
      await saveGroupStickerFile(new File([blob], "saved-sticker", { type: message.attachment_mime_type }), message.body || "", message.attachment_name.replace(/^sticker:/, ""));
      setReactionMenuMessageId(null);
      setNotice("Sticker added to your sticker pack.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not add sticker to your pack.");
    }
  }

  async function sendSticker(sticker: GroupSticker) {
    if (!selectedGroup || !user?.id || sending) return;
    if (!navigator.onLine) { setNotice("Connect to the internet to send group messages."); return; }
    setSending(true);
    try {
      const { data: blob, error: downloadError } = await supabase.storage.from("lumen-stickers").download(sticker.storage_path);
      if (downloadError || !blob) throw downloadError || new Error("Sticker unavailable.");
      const extension = sticker.storage_path.split(".").pop() || "png";
      const path = selectedGroup.id + "/" + user.id + "/" + crypto.randomUUID() + "." + extension;
      const { error: uploadError } = await supabase.storage.from("chat-attachments").upload(path, blob, { cacheControl: "3600", upsert: false, contentType: sticker.mime_type });
      if (uploadError) throw uploadError;
      const { data, error } = await supabase.from("lumen_group_messages").insert({ group_id: selectedGroup.id, sender_id: user.id, body: sticker.caption || "", attachment_path: path, attachment_name: "sticker:" + sticker.sticker_name, attachment_mime_type: sticker.mime_type, attachment_size: blob.size, reply_to: replyTo }).select("id,group_id,sender_id,body,created_at,attachment_path,attachment_name,attachment_mime_type,attachment_size,reply_to").single();
      if (error) throw error;
      void sendChatPushNotification("group", data.id);
      const signed = await supabase.storage.from("chat-attachments").createSignedUrl(path, 3600);
      setMessages(current => {
        const next = [...current, { ...data, sender: profile || undefined, attachment_url: signed.data?.signedUrl || "" } as GroupMessage];
        void writeGroupChatCache("lumen-group-messages:" + user.id + ":" + selectedGroup.id, next.map(message => ({ ...message, attachment_url: "" })));
        return next;
      });
      setStickersOpen(false);
      setReplyTo(null);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Sticker could not be sent.");
    }
    setSending(false);
  }

  async function sendBuiltInSticker(sticker: BuiltInSticker) {
    if (!selectedGroup || !user?.id || sending) return;
    if (!navigator.onLine) { setNotice("Connect to the internet to send group messages."); return; }
    setSending(true);
    try {
      const blob = await builtInStickerPng(sticker);
      const path = selectedGroup.id + "/" + user.id + "/" + crypto.randomUUID() + ".png";
      const { error: uploadError } = await supabase.storage.from("chat-attachments").upload(path, blob, { cacheControl: "31536000", upsert: false, contentType: "image/png" });
      if (uploadError) throw uploadError;
      const { data, error } = await supabase.from("lumen_group_messages").insert({ group_id: selectedGroup.id, sender_id: user.id, body: "", attachment_path: path, attachment_name: "sticker:" + sticker.name, attachment_mime_type: "image/png", attachment_size: blob.size, reply_to: replyTo }).select("id,group_id,sender_id,body,created_at,attachment_path,attachment_name,attachment_mime_type,attachment_size,reply_to").single();
      if (error) { await supabase.storage.from("chat-attachments").remove([path]); throw error; }
      void sendChatPushNotification("group", data.id);
      const signed = await supabase.storage.from("chat-attachments").createSignedUrl(path, 3600);
      setMessages(current => {
        const next = [...current, { ...data, sender: profile || undefined, attachment_url: signed.data?.signedUrl || "" } as GroupMessage];
        void writeGroupChatCache("lumen-group-messages:" + user.id + ":" + selectedGroup.id, next.map(message => ({ ...message, attachment_url: "" })));
        return next;
      });
      setStickersOpen(false);
      setReplyTo(null);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not send built-in sticker.");
    } finally {
      setSending(false);
    }
  }

  function beginMessageLongPress(message: GroupMessage) {
    if (longPressRef.current) clearTimeout(longPressRef.current);
    longPressRef.current = setTimeout(() => {
      if (message.attachment_name?.startsWith("sticker:")) {
        setStickerMessageMenuId(message.id);
        setReactionMenuMessageId(null);
        setEmojiPickerMessageId(null);
      } else {
        setReactionMenuMessageId(message.id);
        setEmojiPickerMessageId(null);
      }
    }, 520);
  }

  function cancelMessageLongPress() {
    if (longPressRef.current) clearTimeout(longPressRef.current);
    longPressRef.current = null;
  }

  async function clearGroupWorkspace() {
    if (!user?.id || !selectedGroup) return;
    if (!window.confirm("Clear this group conversation from your workspace? Other members will still see their messages.")) return;
    setSending(true);
    const ids: string[] = [];
    let start = 0;
    while (true) {
      const { data, error } = await supabase.from("lumen_group_messages").select("id").eq("group_id", selectedGroup.id).order("created_at", { ascending: true }).range(start, start + 499);
      if (error) {
        setNotice(error.message);
        setSending(false);
        return;
      }
      const page = data || [];
      ids.push(...page.map((row: any) => row.id));
      if (page.length < 500) break;
      start += 500;
    }
    for (let index = 0; index < ids.length; index += 200) {
      const rows = ids.slice(index, index + 200).map(message_id => ({ message_id, user_id: user.id }));
      const { error } = await supabase.from("lumen_group_message_hides").upsert(rows, { onConflict: "message_id,user_id", ignoreDuplicates: true });
      if (error) {
        setNotice(error.message);
        setSending(false);
        return;
      }
    }
    setMessages([]);
    setReactions([]);
    setReactionMenuMessageId(null);
    setEmojiPickerMessageId(null);
    setNotice("This group workspace is cleared for you. Other members' conversations are unchanged.");
    setSending(false);
  }

  async function deleteGroupMessage(message: GroupMessage, forEveryone: boolean) {
    if (!user?.id || !selectedGroup) return;
    if (forEveryone && message.sender_id !== user.id) return;
    if (forEveryone) {
      const { error } = await supabase.from("lumen_group_messages").delete().eq("id", message.id).eq("sender_id", user.id);
      if (error) { setNotice(error.message); return; }
      if (groupCallChannelRef.current) {
        const broadcastStatus = await groupCallChannelRef.current.send({
          type: "broadcast",
          event: "group-message-deleted",
          payload: { group_id: selectedGroup.id, message_id: message.id }
        });
        if (broadcastStatus !== "ok") setNotice("Message deleted, but the live update could not be delivered to every member.");
      }
      if (message.attachment_path) await supabase.storage.from("chat-attachments").remove([message.attachment_path]);
    } else {
      const { error } = await supabase.from("lumen_group_message_hides").insert({ message_id: message.id, user_id: user.id });
      if (error && error.code !== "23505") { setNotice(error.message); return; }
    }
    setMessages(current => {
      const next = current.filter(item => item.id !== message.id);
      if (user?.id && selectedGroup?.id) void writeGroupChatCache("lumen-group-messages:" + user.id + ":" + selectedGroup.id, next.map(item => ({ ...item, attachment_url: "" })));
      return next;
    });
    setReactions(current => current.filter(item => item.message_id !== message.id));
    setReactionMenuMessageId(null);
    setEmojiPickerMessageId(null);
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
      const { error } = await supabase.from("lumen_group_reactions").delete().eq("id", current.id);
      if (error) setNotice(error.message);
      else {
        setReactions(rows => rows.filter(item => item.id !== current.id));
        const channel = groupCallChannelRef.current;
        if (channel && groupCallChannelReady) {
          void channel.send({ type: "broadcast", event: "group-reaction-removed", payload: { group_id: selectedGroup.id, reaction_id: current.id } });
        }
      }
      setReactionMenuMessageId(null);
      setEmojiPickerMessageId(null);
      setStickerMessageMenuId(null);
      return;
    }
    const { data, error } = await supabase.from("lumen_group_reactions").upsert({ message_id: message.id, group_id: selectedGroup.id, user_id: user.id, emoji }, { onConflict: "message_id,user_id" }).select("id,message_id,group_id,user_id,emoji").single();
    if (error) setNotice(error.message);
    else if (data) setReactions(rows => [...rows.filter(item => item.message_id !== message.id || item.user_id !== user.id), data as GroupReaction]);
    setReactionMenuMessageId(null);
    setEmojiPickerMessageId(null);
    setStickerMessageMenuId(null);
  }

  if (!authReady) return <section className="chat-platform chat-group-platform"><div className="chat-auth-card"><span>Restoring your account…</span></div></section>;

  return (
    <section className={"chat-platform chat-group-platform" + (selectedGroup ? " chat-platform-fullscreen" : "")} onPointerDownCapture={event => { if (!reactionMenuMessageId && !emojiPickerMessageId && !stickerMessageMenuId) return; const target = event.target as HTMLElement; if (target.closest(".chat-reaction-toolbar, .chat-emoji-picker, .chat-sticker-context")) return; setReactionMenuMessageId(null); setEmojiPickerMessageId(null); setStickerMessageMenuId(null); }}>
      <div className="chat-heading">
        <div><div className="eyebrow"><span className="eyebrow-mark" /> LUMEN PLAY / COMMUNITY GROUPS</div><h1>Community <span>groups.</span></h1><p>Your communities, connected in real time.</p></div>
        <div className="chat-heading-actions"><ChatPushSetup /><button type="button" className="chat-notification-button" onClick={() => { setUnreadCount(0); setNotification(""); }} aria-label="Dismiss group notifications"><Bell size={17} />{unreadCount > 0 && <small>{unreadCount}</small>}</button><button type="button" className="outline-action" onClick={onClose}><ArrowLeft size={15} /> Private chats</button></div>
      </div>
      {notification && <div className="creator-message"><span><BadgeCheck size={14} /> {notification}</span><button onClick={() => setNotification("")}><X size={14} /></button></div>}
      {notice && <div className="creator-message"><span>{notice}</span><button onClick={() => setNotice("")}><X size={14} /></button></div>}
      <div className="chat-layout chat-group-layout">
        <aside className="chat-sidebar">
          <div className="chat-list-heading"><b>Your groups</b><small>{groups.length} groups</small></div>
          <div className="chat-conversation-list">
            {loading ? <div className="chat-empty-small">Loading your groups…</div> : groups.length ? groups.map(group => <button type="button" key={group.id} className={"chat-conversation-row " + (selectedGroup?.id === group.id ? "active" : "")} onClick={() => { setSelectedGroup(group); setMembersOpen(false); setMemberResults([]); void markGroupRead(group.id); }}><span className="chat-avatar"><Users size={18} /></span><span className="chat-conversation-copy"><b>{group.name}</b><small>Community group</small><small className="chat-preview">Open group conversation</small></span><span className="chat-group-row-trailing">{unreadByGroup[group.id] > 0 && <small className="chat-group-unread-badge">{unreadByGroup[group.id] > 99 ? "99+" : unreadByGroup[group.id]}</small>}<MessageCircle size={16} /></span></button>) : <div className="chat-empty-small">You have not joined a community group yet.</div>}
          </div>
          <div className="chat-data-note"><ShieldCheck size={15} /><span>Messages sync live while connected and catch up when you reconnect.</span></div>
        </aside>
        <main className={"chat-panel " + (selectedGroup ? "chat-panel-active" : "")}>
          {!selectedGroup ? <div className="chat-welcome"><div className="chat-welcome-icon"><Users size={30} /></div><h2>Your community groups.</h2><p>Your approved community groups will appear here. Open a group to start chatting with its members.</p></div> : <>
            <header className="chat-thread-header chat-community-thread-header">
              <div className="chat-thread-person"><span className="chat-avatar"><Users size={18} /></span><span><b>{selectedGroup.name}</b><small>{members.length} active members{selectedGroup.purpose ? " · " + selectedGroup.purpose : ""}</small></span></div>
              <div className="chat-thread-actions"><button type="button" onClick={() => void startGroupCall("audio")} disabled={groupCallState !== "idle" || !groupCallChannelReady} title="Start group audio call"><Phone size={16} /></button><button type="button" onClick={() => void startGroupCall("video")} disabled={groupCallState !== "idle" || !groupCallChannelReady} title="Start group video call"><Video size={16} /></button><button type="button" onClick={() => { setSelectedGroup(null); setMembersOpen(false); setEmojiOpen(false); setStickersOpen(false); setReactionMenuMessageId(null); setEmojiPickerMessageId(null); }} title="Close group and return to groups"><ArrowLeft size={17} /></button><button type="button" onClick={() => setMembersOpen(value => !value)} title="View members and add creators"><Users size={16} /></button><button type="button" onClick={() => { setEmojiOpen(value => !value); setStickersOpen(false); }} title="Emoji"><SmilePlus size={16} /></button><button type="button" onClick={() => void clearGroupWorkspace()} disabled={sending} title="Clear workspace"><Eraser size={16} /></button>{isAdmin && <button type="button" onClick={() => { setGroupNameDraft(selectedGroup.name); setShowRenameForm(value => !value); }} title="Group options" aria-label="Group options"><MoreVertical size={18} /></button>}</div>
            </header>
            {selectedGroup.policies && <div className="chat-data-note"><ShieldCheck size={15}/><span>{selectedGroup.policies}</span></div>}
            {isAdmin && showRenameForm && <form className="chat-group-rename chat-group-rename-panel" onSubmit={renameGroup}><input value={groupNameDraft} onChange={event => setGroupNameDraft(event.target.value)} maxLength={80} aria-label="Group name" /><button type="submit" disabled={renaming || !groupNameDraft.trim()}>{renaming ? "Saving…" : "Save name"}</button><button type="button" onClick={() => setShowRenameForm(false)}>Cancel</button></form>}
            {membersOpen && <section className="chat-group-members"><div className="chat-group-members-head"><b>Group members</b><button type="button" onClick={() => setMembersOpen(false)}><X size={15} /></button></div>{members.map(member => <div className="chat-group-member" key={member.id}><button type="button" className="chat-group-member-avatar" onClick={() => member.profile && onOpenProfile?.(member.profile)} aria-label={"Open " + (member.profile?.display_name || "creator") + " profile"}>{member.profile?.avatar_path ? <img src={avatarUrl(member.profile.avatar_path)} alt="" /> : <Users size={15} />}</button><button type="button" className="chat-group-member-profile-link" onClick={() => member.profile && onOpenPrivateChat?.(member.profile)}><b>{member.profile?.display_name || "Creator"}</b><small>@{member.profile?.username || "creator"}{member.user_id === selectedGroup.admin_id ? " · Admin" : ""}</small></button>{isAdmin && member.user_id !== user?.id && <button type="button" onClick={() => void removeGroupMember(member)} title="Remove member"><Trash2 size={14} /></button>}</div>)}<form className="chat-group-member-search" onSubmit={searchGroupMembers}><input value={memberSearch} onChange={event => setMemberSearch(event.target.value)} placeholder="Find creators to add" /><button type="submit" disabled={memberSearchBusy || !memberSearch.trim()}><Search size={15} /></button></form>{memberSearchBusy && <small>Searching creators…</small>}{memberResults.map(person => <button type="button" className="chat-group-add-result" key={person.id} disabled={addingMemberId !== null} onClick={() => void addGroupMember(person)}><span><b>{person.display_name}</b><small>@{person.username}</small></span>{addingMemberId === person.id ? <small>Adding…</small> : <Plus size={16} />}</button>)}</section>}
            {groupCallState !== "idle" && <section className="chat-group-call-panel">
               <header><b>{groupCallState === "incoming" ? "Incoming group " + groupCallMedia + " call" : groupCallState === "outgoing" ? "Calling group…" : groupCallState === "connecting" ? "Connecting group call…" : "Group " + groupCallMedia + " call"}</b><span>{Object.keys(groupCallRemoteStreams).length + (groupCallLocalStream ? 1 : 0)} connected</span></header>
               {groupCallMessage && <p>{groupCallMessage}</p>}
               <div className="chat-group-call-video-grid">
                 {groupCallLocalStream && groupCallMedia === "video" && <video className="local" autoPlay muted playsInline ref={element => { if (element && element.srcObject !== groupCallLocalStream) element.srcObject = groupCallLocalStream; }} />}
                 {Object.entries(groupCallRemoteStreams).map(([participantId, stream]) => groupCallMedia === "video" ? <video key={participantId} autoPlay playsInline ref={element => { if (element && element.srcObject !== stream) element.srcObject = stream; }} /> : <audio key={participantId} autoPlay ref={element => { if (element && element.srcObject !== stream) element.srcObject = stream; }} />)}
                 {groupCallLocalStream && groupCallMedia === "audio" && <div className="chat-group-call-audio-avatar"><Users size={30}/><span>You are connected</span></div>}
                 {Object.keys(groupCallRemoteStreams).length === 0 && groupCallState !== "incoming" && <div className="chat-group-call-audio-avatar"><Users size={30}/><span>Waiting for members to join…</span></div>}
               </div>
               {groupCallState === "incoming" ? <div className="chat-group-call-controls"><button type="button" className="accept" disabled={!groupCallChannelReady} onClick={() => void acceptGroupCall()}><Phone size={16}/> Join call</button><button type="button" className="decline" onClick={() => { void sendGroupCallSignal({ type: "decline", callId: groupCallId, to: groupCallCaller }).catch(() => undefined); void supabase.from("lumen_group_call_participants").update({ status: "declined", updated_at: new Date().toISOString() }).eq("call_id", groupCallId).eq("user_id", user?.id); void supabase.from("lumen_group_notifications").update({ read_at: new Date().toISOString() }).eq("group_id", selectedGroup.id).eq("recipient_id", user?.id).eq("notification_type", "group_call_invite").is("read_at", null); void finishGroupCall(false); }}><PhoneOff size={16}/> Decline</button></div> : <div className="chat-group-call-controls"><button type="button" onClick={() => { const next = !groupCallMuted; groupCallLocalStreamRef.current?.getAudioTracks().forEach(track => track.enabled = !next); setGroupCallMuted(next); }} title={groupCallMuted ? "Unmute microphone" : "Mute microphone"}>{groupCallMuted ? <MicOff size={16}/> : <Mic size={16}/>}</button>{groupCallMedia === "video" && <button type="button" onClick={() => { const next = !groupCallCameraOff; groupCallLocalStreamRef.current?.getVideoTracks().forEach(track => track.enabled = !next); setGroupCallCameraOff(next); }} title={groupCallCameraOff ? "Turn camera on" : "Turn camera off"}>{groupCallCameraOff ? <CameraOff size={16}/> : <Camera size={16}/>}</button>}<button type="button" className="decline" onClick={() => void finishGroupCall(true)}><PhoneOff size={16}/> Leave call</button></div>}
             </section>}
             <div className="chat-messages chat-group-messages">
              {messages.length ? messages.filter((message, index) => !message.attachment_batch_id || messages.findIndex(item => item.attachment_batch_id === message.attachment_batch_id) === index).map(message => {
                const own = message.sender_id === user?.id;
                const batchItems = message.attachment_batch_id ? messages.filter(item => item.attachment_batch_id === message.attachment_batch_id).sort((a, b) => a.created_at.localeCompare(b.created_at)) : [message];
                const messageReactions = reactions.filter(item => item.message_id === message.id);
                return <article id={"group-chat-message-" + message.id} key={message.id} onContextMenu={event => { event.preventDefault(); if (message.attachment_name?.startsWith("sticker:")) { setStickerMessageMenuId(message.id); setReactionMenuMessageId(null); setEmojiPickerMessageId(null); } else { setReactionMenuMessageId(message.id); setEmojiPickerMessageId(null); } }} onTouchStart={event => { replyTouchStartRef.current = { x: event.changedTouches[0]?.clientX || 0, y: event.changedTouches[0]?.clientY || 0 }; beginMessageLongPress(message); }} onTouchEnd={event => { cancelMessageLongPress(); const start = replyTouchStartRef.current; replyTouchStartRef.current = null; const touch = event.changedTouches[0]; if (start && touch && touch.clientX - start.x > 58 && Math.abs(touch.clientY - start.y) < 55) { setReplyTo({ message_id: message.id, sender_id: message.sender_id, sender_name: own ? "You" : message.sender?.display_name || "Group member", body: message.body || "", attachment_name: message.attachment_name, attachment_mime_type: message.attachment_mime_type }); setReactionMenuMessageId(null); setEmojiPickerMessageId(null); } }} onTouchMove={cancelMessageLongPress} onTouchCancel={cancelMessageLongPress} className={"chat-message " + (own ? "mine" : "theirs") + (message.body && !message.attachment_url && !message.attachment_name && isEmojiOnlyMessage(message.body) ? " chat-emoji-only-message" : "") + (reactionMenuMessageId === message.id || emojiPickerMessageId === message.id || stickerMessageMenuId === message.id ? " chat-message-menu-open" : "")}>
                  <small className="chat-group-sender"><button type="button" className="chat-group-sender-avatar" onClick={() => { const senderProfile = own ? profile : message.sender; if (senderProfile) onOpenProfile?.(senderProfile); }} aria-label={"View " + (own ? "your" : message.sender?.display_name || "creator") + " profile"}>{(own ? profile?.avatar_path : message.sender?.avatar_path) ? <img src={avatarUrl((own ? profile?.avatar_path : message.sender?.avatar_path)!)} alt="" /> : <Users size={11}/>}</button><button type="button" className="chat-group-sender-name" onClick={() => { const senderProfile = own ? profile : message.sender; if (senderProfile) onOpenProfile?.(senderProfile); }}>{own ? "You" : message.sender?.display_name || "Creator"}</button></small>
                  <div className="chat-message-bubble">{message.reply_to && <button type="button" className="chat-reply-quote" onClick={() => document.getElementById("group-chat-message-" + message.reply_to?.message_id)?.scrollIntoView({ behavior: "smooth", block: "center" })}><b>{message.reply_to.sender_name}</b><span>{message.reply_to.body || (message.reply_to.attachment_name?.startsWith("sticker:") ? "Sticker" : message.reply_to.attachment_mime_type?.startsWith("audio/") ? "Voice message" : message.reply_to.attachment_mime_type?.startsWith("image/") ? "Photo" : message.reply_to.attachment_mime_type?.startsWith("video/") ? "Video" : message.reply_to.attachment_name || "Attachment")}</span></button>}{message.body && !message.attachment_name?.startsWith("sticker:") && <p>{renderGroupMessageBody(message.body)}</p>}{message.attachment_batch_id && batchItems.length > 1 ? (
                    <button
                      type="button"
                      className="chat-media-bundle"
                      onClick={() => batchItems.forEach(item => item.attachment_url && window.open(item.attachment_url, "_blank", "noopener,noreferrer"))}
                      aria-label={"Open " + batchItems.length + " attached items"}
                    >
                      {batchItems.slice(0, 4).map((item, index) => (
                        <span key={item.id} className="chat-media-bundle-item">
                          {item.attachment_mime_type?.startsWith("image/") && item.attachment_url ? (
                            <img src={item.attachment_url} alt={item.attachment_name || "Photo"} loading="lazy" />
                          ) : item.attachment_mime_type?.startsWith("video/") && item.attachment_url ? (
                            <video src={item.attachment_url} muted playsInline preload="metadata" />
                          ) : (
                            <span>{item.attachment_name || "File"}</span>
                          )}
                          {index === 3 && batchItems.length > 4 ? <strong>+{batchItems.length - 4}</strong> : null}
                        </span>
                      ))}
                    </button>
                  ) : (
                    <div className="chat-bundle-single-media">
                      {message.attachment_url && message.attachment_mime_type?.startsWith("image/") ? (
                        <a className={message.attachment_name?.startsWith("sticker:") ? "chat-sticker-message" : "chat-attachment-preview"} href={message.attachment_url} target="_blank" rel="noopener noreferrer">
                          <img src={message.attachment_url} alt={message.attachment_name || "Group attachment"} loading="lazy" />
                        </a>
                      ) : null}
                      {message.attachment_url && message.attachment_mime_type?.startsWith("video/") ? (
                        <video className="chat-attachment-video" controls playsInline preload="metadata" src={message.attachment_url} />
                      ) : null}
                      {message.attachment_url && message.attachment_mime_type?.startsWith("audio/") ? (
                        <audio className="chat-attachment-audio" controls preload="none" src={message.attachment_url} />
                      ) : null}
                      {message.attachment_url && !message.attachment_mime_type?.startsWith("image/") && !message.attachment_mime_type?.startsWith("video/") && !message.attachment_mime_type?.startsWith("audio/") ? (
                        <a className="chat-attachment-file" href={message.attachment_url} target="_blank" rel="noopener noreferrer"><FileText size={15} /> {message.attachment_name || "Download file"}</a>
                      ) : null}
                    </div>
                  )}<footer><time>{groupTime(message.created_at)}</time>{own && <CheckCheck size={12} />}</footer></div>
                  {messageReactions.length > 0 && <div className="chat-message-reactions">{Array.from(new Set(messageReactions.map(item => item.emoji))).map(emoji => <button type="button" key={emoji} className={messageReactions.some(item => item.emoji === emoji && item.user_id === user?.id) ? "active" : ""} onClick={() => void setReaction(message, emoji)} title={messageReactions.filter(item => item.emoji === emoji).length + " reactions"}>{emoji}<small>{messageReactions.filter(item => item.emoji === emoji).length}</small></button>)}</div>}
                  {stickerMessageMenuId === message.id && <div className="chat-sticker-context-backdrop" onClick={() => setStickerMessageMenuId(null)}><div className="chat-sticker-context" onClick={event => event.stopPropagation()}><div className="chat-sticker-context-title"><b>React to sticker</b><span>Choose a quick reaction</span></div><div className="chat-sticker-context-reactions">{["👍","❤️","😂","😮","😢","🔥"].map(emoji => <button type="button" key={emoji} onClick={() => void setReaction(message, emoji)}>{emoji}</button>)}<button type="button" className="chat-sticker-context-more" onClick={() => { setStickerMessageMenuId(null); setReactionMenuMessageId(message.id); setEmojiPickerMessageId(message.id); setEmojiSearch(""); }}><Plus size={17}/> More</button></div><button type="button" onClick={() => { setReplyTo({ message_id: message.id, sender_id: message.sender_id, sender_name: own ? "You" : message.sender?.display_name || "Group member", body: message.body || "", attachment_name: message.attachment_name, attachment_mime_type: message.attachment_mime_type }); setStickerMessageMenuId(null); }}><MessageCircle size={16}/> Reply</button><button type="button" onClick={() => void saveReceivedGroupSticker(message)}><Check size={16}/> Add to my sticker pack</button><button type="button" onClick={() => setStickerMessageMenuId(null)}><X size={16}/> Cancel</button></div></div>}{reactionMenuMessageId === message.id && <div className="chat-reaction-toolbar" onClick={event => event.stopPropagation()}>{["👍","❤️","😂","😮","😢","🙏","👏"].map(emoji => <button type="button" key={emoji} onClick={() => void setReaction(message, emoji)}>{emoji}</button>)}<button type="button" className="chat-reaction-more" onClick={() => { setEmojiPickerMessageId(message.id); setEmojiSearch(""); }} aria-label="More emojis"><Plus size={18}/></button>{message.attachment_name?.startsWith("sticker:") && <button type="button" className="chat-reaction-save" onClick={() => void saveReceivedGroupSticker(message)} title="Add to my sticker pack"><Check size={14}/><small>Add sticker</small></button>}{message.body && !message.attachment_name?.startsWith("sticker:") && <button type="button" className="chat-reaction-copy" onClick={() => void copyGroupMessage(message)} title="Copy message text"><span><Copy size={14}/></span><small>Copy</small></button>}{!own && <button type="button" className="chat-reaction-copy" onClick={() => { setReportTarget(message); setReportReason(""); setReactionMenuMessageId(null); setEmojiPickerMessageId(null); }} title="Report message"><CircleAlert size={14}/><small>Report</small></button>}<button type="button" className="chat-reaction-close" onClick={() => setReactionMenuMessageId(null)} aria-label="Close reactions"><X size={14}/></button>{emojiPickerMessageId === message.id && <div className="chat-emoji-picker" onClick={event => event.stopPropagation()}><div className="chat-emoji-picker-head"><b>All emojis</b><button type="button" onClick={() => setEmojiPickerMessageId(null)}><X size={15}/></button></div><input value={emojiSearch} onChange={event => setEmojiSearch(event.target.value)} placeholder="Search emojis or paste one" /><div className="chat-emoji-grid">{REACTION_EMOJIS.filter((emoji, index, list) => list.indexOf(emoji) === index && (!emojiSearch || emoji.includes(emojiSearch))).map(emoji => <button type="button" key={emoji} onClick={() => void setReaction(message, emoji)}>{emoji}</button>)}</div></div>}</div>}
                  <div className="chat-message-actions"><button type="button" onClick={() => void deleteGroupMessage(message, false)} title="Delete for me"><Trash2 size={12} /> For me</button>{own && <button type="button" onClick={() => void deleteGroupMessage(message, true)} title="Delete for everyone"><X size={12} /> For everyone</button>}</div>
                </article>;
              }) : <div className="chat-thread-empty">Start the conversation with your group.</div>}
              <div ref={messageEndRef} />
            </div>
            <form className={"chat-composer chat-group-composer" + (replyTo ? " has-reply" : "")} onSubmit={sendMessage}>
              {replyTo && <div className="chat-reply-composer"><div><b>Replying to {replyTo.sender_name}</b><span>{replyTo.body || (replyTo.attachment_name?.startsWith("sticker:") ? "Sticker" : replyTo.attachment_mime_type?.startsWith("audio/") ? "Voice message" : replyTo.attachment_mime_type?.startsWith("image/") ? "Photo" : replyTo.attachment_mime_type?.startsWith("video/") ? "Video" : replyTo.attachment_name || "Attachment")}</span></div><button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply"><X size={15}/></button></div>}
              <div className="chat-composer-controls">
                <button type="button" className="chat-sticker-button" onClick={() => { setStickersOpen(value => !value); setEmojiOpen(false); }} title="Stickers" aria-label="Open stickers"><SmilePlus size={18} /></button>
                <label className="chat-attachment-button" title="Attach image, video or file"><Paperclip size={17} /><input ref={fileInputRef} type="file" multiple accept="image/*,video/*" onChange={event => { const picked = Array.from(event.target.files || []); setFiles(picked); setFile(picked[0] || null); event.currentTarget.value = ""; }} /></label>
                <textarea value={draft} onChange={event => setDraft(event.target.value)} rows={1} maxLength={4000} placeholder={recording ? "Recording voice message..." : "Write a message..."} disabled={recording} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} />
                <button type="button" className={"chat-record-button" + (recording ? " recording" : "")} onClick={recording ? stopVoiceRecording : () => void startVoiceRecording()} title={recording ? "Stop voice recording" : "Record voice note"} disabled={sending || (!!file && !recording)}>{recording ? <Square size={15} /> : <Mic size={17} />}</button>
                <button type="submit" disabled={sending || recording || (!draft.trim() && !file)} aria-label="Send message">{sending ? <Check size={16} /> : <Send size={16} />}</button>
              </div>
            </form>
            {(files.length ? files : file ? [file] : []).length > 0 && <div className="chat-selected-attachments chat-group-selected-attachments">{(files.length ? files : file ? [file] : []).map((item, index) => <div className="chat-selected-attachment" key={index}><span><Paperclip size={13} /> {item.name}</span><button type="button" onClick={() => { const next = (files.length ? files : file ? [file] : []).filter((_, itemIndex) => itemIndex !== index); setFiles(next); setFile(next[0] || null); }}><X size={13} /></button></div>)}</div>}
            {emojiOpen && <div className="chat-group-emoji-picker">{quickEmojis.map(emoji => <button type="button" key={emoji} onClick={() => setDraft(value => value + emoji)}>{emoji}</button>)}</div>}
            {stickersOpen && <section className="chat-sticker-picker"><div className="chat-sticker-picker-head"><b>Stickers</b><button type="button" onClick={() => { setStickerEditorOpen(true); setStickersOpen(false); }}><ImagePlus size={14}/> Create</button><button type="button" onClick={() => setStickersOpen(false)} aria-label="Close stickers"><X size={15}/></button></div><div className="chat-sticker-tabs"><button type="button" className={stickerTab === "built-in" ? "active" : ""} onClick={() => setStickerTab("built-in")}>Built-in</button><button type="button" className={stickerTab === "mine" ? "active" : ""} onClick={() => setStickerTab("mine")}>My stickers</button><button type="button" className="chat-sticker-create-tab" onClick={() => { setStickerEditorOpen(true); setStickersOpen(false); }}><ImagePlus size={14}/> Create</button></div><input className="chat-sticker-search" value={stickerSearch} onChange={event => setStickerSearch(event.target.value)} placeholder="Search stickers"/>{stickerTab === "built-in" ? <><div className="chat-sticker-categories">{["All","Funny","Cute","Happy","Celebration","Love","Sad","Angry","Surprised","Sleepy","Food","Nature"].map(category => <button type="button" key={category} className={builtInCategory === category ? "active" : ""} onClick={() => setBuiltInCategory(category)}>{category}</button>)}</div><div className="chat-sticker-grid">{BUILT_IN_STICKERS.filter(item => (builtInCategory === "All" || item.category === builtInCategory) && (item.name + " " + item.words).toLowerCase().includes(stickerSearch.toLowerCase())).map(item => <button type="button" key={item.id} onClick={() => void sendBuiltInSticker(item)} title={item.name} disabled={sending}><img src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(builtInStickerSvg(item))} alt={item.name}/></button>)}</div></> : <div className="chat-group-sticker-grid">{stickers.filter(item => item.sticker_name.toLowerCase().includes(stickerSearch.toLowerCase())).map(item => <div className="chat-sticker-pack-item" key={item.id}><button type="button" className="chat-sticker-choice" onClick={() => void sendSticker(item)} title={item.sticker_name}>{item.mime_type.startsWith("video/") ? <video src={item.url} muted autoPlay loop playsInline /> : <img src={item.url} alt={item.sticker_name} loading="lazy"/>}</button><button type="button" className="chat-sticker-delete" onClick={() => void deleteGroupSavedSticker(item)} title="Permanently delete sticker" aria-label={"Delete " + item.sticker_name}><Trash2 size={13}/></button></div>)}{!stickers.length && <span>Your sticker collection is empty.</span>}</div>}</section>}{stickerEditorOpen && <div className="chat-sticker-editor-backdrop"><section className="chat-sticker-editor chat-sticker-editor-whatsapp" onPaste={event => { const item = Array.from(event.clipboardData.items).find(entry => entry.type.startsWith("image/")); if (item) { const file = item.getAsFile(); if (file) { event.preventDefault(); importStickerFile(file); } } }} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); importStickerFile(event.dataTransfer.files?.[0]); }}>
<header className="chat-sticker-editor-topbar"><div><b>Create sticker</b><small>Make it yours</small></div><button type="button" aria-label="Close sticker editor" onClick={() => { setStickerEditorOpen(false); setStickerSourceFile(null); setStickerPreviewUrl(""); }}><X size={19}/></button></header>
<label className="chat-sticker-import chat-sticker-import-whatsapp"><ImagePlus size={19}/> Choose photo or video<input type="file" accept="image/*,video/mp4,video/webm" onChange={event => { importStickerFile(event.target.files?.[0]); event.currentTarget.value = ""; }}/></label>
{stickerSourceFile && stickerPreviewUrl ? <><div className="chat-sticker-editor-canvas"><div className={"chat-sticker-preview-stage shape-" + stickerShape} style={{ aspectRatio: stickerCropRatio === "portrait" ? "4 / 5" : stickerCropRatio === "landscape" ? "5 / 4" : stickerCropRatio === "story" ? "9 / 16" : stickerCropRatio === "original" ? "auto" : "1 / 1" }} onPointerDown={event => { if (!stickerCaption.trim()) return; event.currentTarget.setPointerCapture(event.pointerId); const rect = event.currentTarget.getBoundingClientRect(); setStickerCaptionX(Math.max(5, Math.min(95, ((event.clientX - rect.left) / rect.width) * 100))); setStickerCaptionY(Math.max(5, Math.min(95, ((event.clientY - rect.top) / rect.height) * 100))); }} onPointerMove={event => { if (!event.currentTarget.hasPointerCapture(event.pointerId) || !stickerCaption.trim()) return; const rect = event.currentTarget.getBoundingClientRect(); setStickerCaptionX(Math.max(5, Math.min(95, ((event.clientX - rect.left) / rect.width) * 100))); setStickerCaptionY(Math.max(5, Math.min(95, ((event.clientY - rect.top) / rect.height) * 100))); }} onPointerUp={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}>{stickerSourceFile.type.startsWith("video/") ? <video src={stickerPreviewUrl} muted autoPlay loop playsInline/> : <img src={stickerPreviewUrl} alt="Sticker preview" style={{ objectFit:"cover", transform:"scale(" + stickerZoom + ")" }}/>}{stickerCaption.trim() && <span className="chat-sticker-caption-preview" style={{left:stickerCaptionX+"%",top:stickerCaptionY+"%",fontSize:(stickerCaptionSize*3.2)+"px",color:stickerCaptionColor,fontFamily:stickerCaptionFont}}>{stickerCaption}</span>}</div></div>
<div className="chat-sticker-tool-tabs"><button type="button" className={stickerTool==="crop"?"active":""} onClick={()=>setStickerTool("crop")}>Crop</button><button type="button" className={stickerTool==="text"?"active":""} onClick={()=>setStickerTool("text")}>Text</button><button type="button" className={stickerTool==="emoji"?"active":""} onClick={()=>setStickerTool("emoji")}>Emoji</button></div>
{stickerTool==="crop" && <div className="chat-sticker-transform-controls"><label>Shape<select value={stickerShape} onChange={event=>setStickerShape(event.target.value)}><option value="rounded">Rounded</option><option value="square">Square</option><option value="circle">Circle</option><option value="diamond">Diamond</option></select></label><label>Crop ratio<select value={stickerCropRatio} onChange={event=>setStickerCropRatio(event.target.value)}><option value="square">Square</option><option value="portrait">Portrait</option><option value="landscape">Landscape</option><option value="story">Tall / Story</option><option value="original">Original</option></select></label><label>Zoom<input type="range" min="1" max="3" step="0.05" value={stickerZoom} onChange={event=>setStickerZoom(Number(event.target.value))}/></label><label>Quality<input type="range" min="50" max="100" step="10" value={stickerOutputSize} onChange={event=>setStickerOutputSize(Number(event.target.value))}/></label><button type="button" onClick={()=>{setStickerCropRatio("square");setStickerZoom(1);setStickerOutputSize(100);setStickerShape("rounded");}}>Reset</button></div>}
{stickerTool==="text" && <div className="chat-sticker-text-tools"><textarea value={stickerCaption} onChange={event=>setStickerCaption(event.target.value)} maxLength={120} placeholder="Add text to your sticker"/><div className="chat-sticker-text-options"><label>Font<select value={stickerCaptionFont} onChange={event=>setStickerCaptionFont(event.target.value)}><option value="system-ui">Classic</option><option value="Arial">Arial</option><option value="Georgia">Serif</option><option value="Impact">Impact</option><option value="monospace">Mono</option></select></label><label>Text colour<input type="color" value={stickerCaptionColor} onChange={event=>setStickerCaptionColor(event.target.value)}/></label><label>Size<input type="range" min="2" max="35" step="0.5" value={stickerCaptionSize} onChange={event=>setStickerCaptionSize(Number(event.target.value))}/></label></div><div className="chat-sticker-caption-controls"><label>Horizontal position<input type="range" min="5" max="95" value={stickerCaptionX} onChange={event=>setStickerCaptionX(Number(event.target.value))}/></label><label>Vertical position<input type="range" min="5" max="95" value={stickerCaptionY} onChange={event=>setStickerCaptionY(Number(event.target.value))}/></label><small>Drag the text directly on the preview to position it.</small></div></div>}
{stickerTool==="emoji" && <div className="chat-sticker-emoji-tools"><div>{["😀","😂","🥹","😍","😎","😭","🔥","✨","❤️","💯","🎉","👍","🙏","🤔","🥳","💀"].map(emoji=><button type="button" key={emoji} onClick={()=>setStickerCaption(value=>value+emoji)}>{emoji}</button>)}</div><small>Tap an emoji to add it to the sticker text. You can reposition it on the preview.</small></div>}
</> : <div className="chat-sticker-empty-canvas"><ImagePlus size={30}/><b>Your sticker canvas</b><span>Choose an image or short video to begin.</span></div>}
<input value={stickerName} onChange={event=>setStickerName(event.target.value)} maxLength={50} placeholder="Name your sticker"/>
<small>Images are saved as edited stickers. Video stickers can be up to 5 seconds. Maximum file size: 10 MB.</small>
<button type="button" className="chat-sticker-save" disabled={!stickerSourceFile || savingSticker} onClick={()=>void createGroupSticker()}>{savingSticker?"Saving...":"Save sticker"}</button>
</section></div>}
          </>}
        </main>
      </div>
      {reportTarget && createPortal(<div className="creator-announcement-overlay" role="dialog" aria-modal="true" aria-labelledby="community-message-report-title"><form className="creator-report-dialog" onSubmit={submitMessageReport}><div className="creator-delete-account-icon"><CircleAlert size={23}/></div><span className="eyebrow">COMMUNITY GROUP REPORT</span><h2 id="community-message-report-title">Report this message?</h2><p>Your report will be sent privately to the Lumen Play administrator for review. The message author will not be notified who submitted it.</p><div className="creator-report-message-preview">{reportTarget.body || reportTarget.attachment_name || "Attachment or media message"}</div><label>Reason for reporting<textarea value={reportReason} onChange={event => setReportReason(event.target.value)} minLength={5} maxLength={1200} placeholder="Explain why this message should be reviewed…" required /></label><div className="phone-lock-actions"><button type="button" className="phone-lock-cancel" onClick={() => { if (!reportBusy) { setReportTarget(null); setReportReason(""); } }} disabled={reportBusy}>Cancel</button><button type="submit" className="creator-delete-account-confirm" disabled={reportBusy || reportReason.trim().length < 5}>{reportBusy ? "Submitting…" : "Submit report"}</button></div></form></div>, document.body)}
    </section>
  );
}
