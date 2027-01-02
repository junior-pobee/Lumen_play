import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  ArrowDownToLine, ArrowLeft, AudioLines, Bell, Camera, Check, CheckCheck, CircleUserRound, Copy,
  Clock3, Download, Eraser, ImagePlus, MessageCircle, Mic, Paperclip, Phone, PhoneOff, Search,
  Send, ShieldCheck, SmilePlus, Square, Trash2, UserRound, Users, Video, VideoOff, X, Plus
} from "lucide-react";
import { supabase } from "./supabaseClient";
import CreatorGroupChat from "./CreatorGroupChat";
import LumenUserGroupChat from "./LumenUserGroupChat";
import ChatPushSetup, { removeCurrentDevicePushSubscription } from "./ChatPushSetup";
import { sendChatPushNotification } from "./chatPushNotifications";

type ChatUser = {
  id: string;
  username: string;
  display_name: string;
  avatar_path?: string | null;
  is_online?: boolean;
};

type ConversationRow = {
  id: string;
  user_one: string;
  user_two: string;
  created_at: string;
};

type ChatMessage = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  attachment_path?: string | null;
  attachment_name?: string | null;
  attachment_mime_type?: string | null;
  attachment_size?: number | null;
  attachment_batch_id?: string | null;
  attachment_url?: string | null;
  reply_to?: { message_id: string; sender_id: string; sender_name: string; body: string; attachment_name?: string | null; attachment_mime_type?: string | null; status_id?: string; status_title?: string; status_preview?: string } | null;
};

type ConversationItem = {
  conversation: ConversationRow;
  partner: ChatUser;
  preview?: ChatMessage;
  clearedAt?: string | null;
  hiddenAt?: string | null;
  historyDeletedAt?: string | null;
  lastReadAt?: string | null;
  lastOpenedAt?: string | null;
  unreadCount?: number;
};

type MessageReaction = { id: string; message_id: string; conversation_id: string; user_id: string; emoji: string; created_at: string };

type ChatNotification = {
  conversationId: string;
  partner: ChatUser;
  message: ChatMessage;
  count: number;
};

const REACTION_EMOJIS = ["😀","😃","😄","😁","😆","😅","😂","🤣","🥲","😊","😇","🙂","🙃","😉","😍","🥰","😘","😋","😛","😜","🤪","🤗","🤭","🤫","🤔","🫡","🤐","🤨","😐","😑","😶","😏","🙄","😬","😮‍💨","😔","😪","🤤","😴","😷","🤒","🤕","🤢","🤮","🥵","🥶","🥴","😵","🤯","🤠","🥳","😎","🤓","🧐","😕","🫤","😟","🙁","☹️","😮","😯","😲","😳","🥺","🥹","😦","😧","😨","😰","😥","😢","😭","😱","😖","😣","😞","😓","😩","😫","🥱","😤","😡","😠","🤬","😈","👿","💀","💩","🤡","👻","👽","🤖","🎃","😺","😸","😹","😻","😼","😽","🙀","😿","😾","🫶","🤲","👐","🙌","👏","🤝","👍","👎","👊","✊","🤞","✌️","🤟","🤘","👌","🤌","🤏","👈","👉","👆","👇","☝️","✋","🤚","🖐️","👋","🤙","💪","🦾","🙏","💃","🕺","🐶","🐱","🐭","🐹","🐰","🦊","🐻","🐼","🐨","🐯","🦁","🐮","🐷","🐸","🐵","🙈","🙉","🙊","🐔","🐧","🐦","🦆","🦅","🦉","🦇","🐺","🐴","🦄","🐝","🦋","🐌","🐞","🐢","🐍","🦎","🦖","🐙","🦑","🦐","🦀","🐠","🐟","🐬","🐳","🦈","🐊","🐘","🦒","🦘","🐄","🐎","🐖","🐑","🦙","🐐","🦌","🐕","🐈","🐓","🦃","🦚","🦜","🕊️","🐇","🦝","🦦","🦥","🐿️","🦔","🌵","🌲","🌴","🌱","🌿","🍀","🍃","🍂","🍁","🍄","🌷","🌹","🌺","🌸","🌼","🌻","🌞","🌝","🌙","⭐","🌟","✨","⚡","🔥","💥","🌈","☀️","🌤️","⛅","☁️","🌧️","⛈️","❄️","☃️","💧","💦","☔","🌊","🍏","🍎","🍊","🍋","🍌","🍉","🍇","🍓","🫐","🍒","🍑","🥭","🍍","🥝","🍅","🍆","🥑","🥦","🥒","🌶️","🌽","🥕","🧄","🧅","🥔","🍞","🧀","🥚","🍳","🥞","🥓","🍗","🍔","🍟","🍕","🌮","🌯","🥗","🍝","🍜","🍣","🍱","🍤","🍚","🍦","🍨","🍩","🍪","🎂","🍰","🍫","🍿","☕","🍵","🧃","🥤","🧋","🍺","🍻","🥂","🍷","🍹","⚽","🏀","🏈","⚾","🎾","🏐","🏉","🎱","🏓","🏸","🥊","🥋","🎽","🛹","🏋️","🤸","🏄","🏊","🚴","🏆","🥇","🥈","🥉","🎖️","🎫","🎭","🎨","🎬","🎤","🎧","🎼","🎹","🥁","🎷","🎺","🎸","🎻","🎲","🎯","🎮","🧩","🚗","🚕","🚌","🚑","🚒","🚲","🏍️","✈️","🚀","🛸","🚁","⛵","🚢","🌍","🌎","🌏","🗺️","🏰","🏠","🏡","🏢","🏥","🏦","🏨","🏫","⛪","🕌","🛕","💌","💘","💝","💖","💗","💓","💞","💕","💟","❣️","💔","❤️","🩷","🧡","💛","💚","💙","🩵","💜","🤎","🖤","🩶","🤍","💯","💢","💬","🗯️","💭","💤","👀","🧠","🫀","🫁","👂","👃","👄","💋","🧬","🦠","💡","🔦","📱","💻","📷","🎥","📚","💰","💳","🎁","🎈","🎉","🎊","🎀","🔔","🎵","🎶","✅","❌","❗","❓","♻️","☮️","♾️","🔴","🟠","🟡","🟢","🔵","🟣","⚫","⚪","🇬🇭","🇺🇸","🇬🇧","🇳🇬","🇿🇦","🇰🇪","🇨🇦","🇫🇷","🇩🇪","🇯🇵","🇨🇳","🇮🇳","🇧🇷","🇦🇺","🇪🇸","🇮🇹","🇪🇬","🇦🇪","🇸🇦","🇸🇬","🇰🇷","🇷🇺","🇹🇷","🇺🇦","🇵🇰","🇧🇩","🇵🇭","🇮🇩","🇲🇾","🇹🇭","🇻🇳","🇪🇹","🇺🇬","🇹🇿","🇷🇼","🇨🇮","🇸🇳","🇲🇦","🇹🇬","🇧🇯","🇬🇲","🇸🇱","🇱🇷","🇬🇳","🇧🇫","🇳🇪"];

type CallSignal = {
  type: "offer" | "answer" | "ice" | "hangup" | "decline" | "busy";
  from: string;
  to: string;
  callId: string;
  conversationId: string;
  mediaType?: "audio" | "video";
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
};

type IncomingCall = {
  from: string;
  callId: string;
  conversationId: string;
  mediaType: "audio" | "video";
  description: RTCSessionDescriptionInit;
};

type Props = {
  active?: boolean;
  onOpenCreators: () => void;
  onUnreadCount?: (count: number) => void;
  onNavigateChat?: () => void;
  onOpenProfile?: (profile: ChatUser) => void;
  targetProfileId?: string | null;
  targetStatusReply?: { ownerId: string; ownerName: string; statusId: string; title: string; preview: string } | null;
  onTargetProfileOpened?: () => void;
  onlineUserIds?: string[];
};

function avatarUrl(path?: string | null) {
  if (!path) return "";
  return supabase.storage.from("creator-avatars").getPublicUrl(path).data.publicUrl;
}

function timeLabel(value: string) {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

function dayLabel(value: string) {
  const date = new Date(value);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return "Today";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date);
}

function messageTime(value: string) {
  return dayLabel(value) + " · " + timeLabel(value);
}

function isEmojiOnlyMessage(value: string) {
  const text = value.trim();
  if (!text || !/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}]/u.test(text)) return false;
  return text.replace(/[\p{Extended_Pictographic}\p{Emoji_Presentation}\u{1F1E6}-\u{1F1FF}\uFE0F\uFE0E\u200D\u{1F3FB}-\u{1F3FF}\u20E3\u{E0020}-\u{E007F}\s]/gu, "") === "";
}

function renderMessageBody(body: string) {
  const parts = body.split(/((?:https?:\/\/|www\.)[^\s<]+)/gi);
  return parts.map((part, index) => {
    if (!/^(?:https?:\/\/|www\.)/i.test(part)) return part;
    const trailing = part.match(/[),.!?;:]+$/)?.[0] || "";
    const address = trailing ? part.slice(0, -trailing.length) : part;
    const href = /^www\./i.test(address) ? "https://" + address : address;
    try {
      const parsed = new URL(href);
      if (!["http:", "https:"].includes(parsed.protocol)) return part;
      return <Fragment key={index}><a href={parsed.href} target="_blank" rel="noopener noreferrer">{address}</a>{trailing}</Fragment>;
    } catch {
      return part;
    }
  });
}


function isMissedCallMessage(message: ChatMessage) {
  const marker = message.attachment_name || "";
  const isCallMarker = marker === "call:missed:audio" || marker === "call:missed:video";
  const isCallMimeType = message.attachment_mime_type === "application/x-lumen-call-event";
  return isCallMarker || (isCallMimeType && (message.body === "Missed audio call" || message.body === "Missed video call"));
}

type BuiltInSticker = { id: string; name: string; category: string; color: string; face: string; words: string; motion: string };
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

type ChatCacheRecord = { key: string; value: any; saved_at: number };

function openChatCache(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Offline chat storage is unavailable."));
      return;
    }
    const request = indexedDB.open("lumen-play-chat-cache-v1", 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("records")) request.result.createObjectStore("records", { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Offline chat storage could not be opened."));
  });
}

async function readChatCache<T>(key: string): Promise<T | null> {
  try {
    const db = await openChatCache();
    return await new Promise((resolve, reject) => {
      const request = db.transaction("records", "readonly").objectStore("records").get(key);
      request.onsuccess = () => {
        db.close();
        resolve((request.result as ChatCacheRecord | undefined)?.value ?? null);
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

async function writeChatCache(key: string, value: any): Promise<void> {
  try {
    const db = await openChatCache();
    await new Promise<void>((resolve, reject) => {
      const request = db.transaction("records", "readwrite").objectStore("records").put({ key, value, saved_at: Date.now() } satisfies ChatCacheRecord);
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

async function resolveMessageAttachments(rows: ChatMessage[]) {
  const paths = rows.filter(message => message.attachment_path).map(message => message.attachment_path as string);
  if (!paths.length) return rows;
  const { data, error } = await supabase.storage.from("chat-attachments").createSignedUrls(paths, 3600);
  let attachmentIndex = 0;
  return rows.map(message => {
    if (!message.attachment_path) return message;
    const signed = data?.[attachmentIndex++];
    return { ...message, attachment_url: error ? "" : signed?.signedUrl || "" };
  });
}

export default function ChatPlatform({ active = true, onOpenCreators, onUnreadCount, onNavigateChat, onOpenProfile, targetProfileId, targetStatusReply, onTargetProfileOpened, onlineUserIds = [] }: Props) {
  useEffect(() => {
    const syncChatViewport = () => {
      const viewport = window.visualViewport;
      const height = viewport?.height || window.innerHeight;
      const top = viewport?.offsetTop || 0;
      document.querySelectorAll<HTMLElement>(".chat-platform-fullscreen").forEach(element => {
        element.style.setProperty("--chat-visual-height", height + "px");
        element.style.setProperty("--chat-visual-top", top + "px");
        element.style.setProperty("top", "var(--chat-visual-top)");
        element.style.setProperty("height", "var(--chat-visual-height)");
        element.style.setProperty("bottom", "auto");
      });
    };
    syncChatViewport();
    window.addEventListener("resize", syncChatViewport);
    window.addEventListener("orientationchange", syncChatViewport);
    window.visualViewport?.addEventListener("resize", syncChatViewport);
    window.visualViewport?.addEventListener("scroll", syncChatViewport);
    const observer = new MutationObserver(syncChatViewport);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    return () => {
      window.removeEventListener("resize", syncChatViewport);
      window.removeEventListener("orientationchange", syncChatViewport);
      window.visualViewport?.removeEventListener("resize", syncChatViewport);
      window.visualViewport?.removeEventListener("scroll", syncChatViewport);
      observer.disconnect();
    };
  }, []);
  const [user, setUser] = useState<any>(null);
  const [authReady, setAuthReady] = useState(false);
  const [settingsPreferences, setSettingsPreferences] = useState<any>({});
  const [myProfile, setMyProfile] = useState<ChatUser | null>(null);
  const [searchText, setSearchText] = useState("");
  const [showChatHistory, setShowChatHistory] = useState(false);
  const [pendingHistoryDeleteId, setPendingHistoryDeleteId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<ChatNotification[]>([]);
  const [popupQueue, setPopupQueue] = useState<ChatNotification[]>([]);
  const [notificationPanelOpen, setNotificationPanelOpen] = useState(false);
  const [showGroupChats, setShowGroupChats] = useState(false);
  const [showCommunityGroups, setShowCommunityGroups] = useState(false);
  const [communityGroupCount, setCommunityGroupCount] = useState(0);
  const [groupChatCount, setGroupChatCount] = useState(0);
  const [groupUnreadCount, setGroupUnreadCount] = useState(0);
  const [groupToast, setGroupToast] = useState("");
  const [groupToastGroupId, setGroupToastGroupId] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.id) {
      setSettingsPreferences({});
      return;
    }
    let active = true;
    supabase.from("lumen_play_settings").select("preferences").eq("user_id", user.id).maybeSingle().then(({ data }) => {
      if (active) setSettingsPreferences(data?.preferences || {});
    });
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    const syncPreferences = (event: Event) => {
      const updated = (event as CustomEvent<any>).detail;
      if (updated && typeof updated === "object") setSettingsPreferences(updated);
    };
    window.addEventListener("lumen-play-preferences-updated", syncPreferences);
    return () => window.removeEventListener("lumen-play-preferences-updated", syncPreferences);
  }, []);

  function playChatNotificationSound() {
    if (settingsPreferences?.notifications?.sound === false || settingsPreferences?.notifications?.quietMode === true) return;
    try {
      const context = new AudioContext();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(660, context.currentTime);
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.055, context.currentTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.16);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.17);
      oscillator.onended = () => { void context.close(); };
    } catch {
      return;
    }
  }

  const shownNotificationIdsRef = useRef(new Set<string>());
  const [searchResults, setSearchResults] = useState<ChatUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConversation, setActiveConversation] = useState<ConversationRow | null>(null);
  const [activePartner, setActivePartner] = useState<ChatUser | null>(null);
  const [realtimeResumeKey, setRealtimeResumeKey] = useState(0);
  const resumeAtRef = useRef(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [openMediaBundle, setOpenMediaBundle] = useState<ChatMessage[] | null>(null);
  const [openMediaIndex, setOpenMediaIndex] = useState(0);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<NonNullable<ChatMessage["reply_to"]> | null>(null);
  const replyTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [stickerPickerOpen, setStickerPickerOpen] = useState(false);
  const [stickerLibrary, setStickerLibrary] = useState<any[]>([]);
  const [stickerSearch, setStickerSearch] = useState("");
  const [stickerTab, setStickerTab] = useState<"built-in" | "mine">("built-in");
  const [builtInCategory, setBuiltInCategory] = useState("All");
  const [stickerEditorOpen, setStickerEditorOpen] = useState(false);
  const [stickerSourceFile, setStickerSourceFile] = useState<File | null>(null);
  const [stickerPreviewUrl, setStickerPreviewUrl] = useState("");
  const [stickerCaption, setStickerCaption] = useState("");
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
  const [savingSticker, setSavingSticker] = useState(false);
  const [stickerMessageMenu, setStickerMessageMenu] = useState<string | null>(null);
  const [reactionMenuMessageId, setReactionMenuMessageId] = useState<string | null>(null);
  const [emojiPickerMessageId, setEmojiPickerMessageId] = useState<string | null>(null);
  const [emojiSearch, setEmojiSearch] = useState("");
  const [messageReactions, setMessageReactions] = useState<MessageReaction[]>([]);
  const activeChatChannelRef = useRef<any>(null);
  const stickerLongPressRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const audioRecorderRef = useRef<MediaRecorder | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioLimitRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [dataSaver, setDataSaver] = useState(true);
  useEffect(() => {
    setDataSaver(settingsPreferences?.storage?.dataSaver !== false);
  }, [settingsPreferences]);
  const [callState, setCallState] = useState<"idle" | "incoming" | "outgoing" | "connecting" | "active">("idle");
  const [incomingCall, setIncomingCall] = useState<IncomingCall | null>(null);
  const [callMediaType, setCallMediaType] = useState<"audio" | "video">("audio");
  const [callMessage, setCallMessage] = useState("");
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [olderAvailable, setOlderAvailable] = useState(false);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const userChannelRef = useRef<any>(null);
  const outboundChannelRef = useRef<any>(null);
  const outboundTargetRef = useRef("");
  const activeConversationRef = useRef<ConversationRow | null>(null);
  const conversationsRef = useRef<ConversationItem[]>(conversations);
  conversationsRef.current = conversations;
  const partnerRef = useRef<ChatUser | null>(null);
  const latestMessageRef = useRef<HTMLDivElement | null>(null);
  const shouldScrollToLatestRef = useRef(false);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const callIdRef = useRef("");
  const callAnsweredRef = useRef(false);
  const outgoingCallRef = useRef(false);
  const callSignalAttemptedRef = useRef(false);
  const callMediaRef = useRef<"audio" | "video">("audio");
  const pendingIceRef = useRef<Array<{ callId: string; candidate: RTCIceCandidateInit }>>([]);
  const incomingOfferRef = useRef<RTCSessionDescriptionInit | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const callStateRef = useRef(callState);
  callStateRef.current = callState;

  useEffect(() => {
    if (!user?.id) return;
    const handleCommunityGroupDeleted = () => {
      void supabase.from("lumen_group_members").select("group_id", { count: "exact", head: true }).eq("user_id", user.id).then(({ count, error }) => {
        if (error) return;
        const remainingGroups = count || 0;
        setCommunityGroupCount(remainingGroups);
        if (remainingGroups === 0) setShowCommunityGroups(false);
      });
    };
    window.addEventListener("lumen-community-group-deleted", handleCommunityGroupDeleted);
    return () => window.removeEventListener("lumen-community-group-deleted", handleCommunityGroupDeleted);
  }, [user?.id]);

  useEffect(() => {
    const applyPeople = (current: ChatUser[]) => {
      let changed = false;
      const next = current.map(person => {
        const is_online = onlineUserIds.includes(person.id);
        if (person.is_online !== is_online) changed = true;
        return person.is_online === is_online ? person : { ...person, is_online };
      });
      return changed ? next : current;
    };
    setSearchResults(applyPeople);
    setConversations(current => {
      let changed = false;
      const next = current.map(item => {
        const is_online = onlineUserIds.includes(item.partner.id);
        if (item.partner.is_online !== is_online) changed = true;
        return item.partner.is_online === is_online ? item : { ...item, partner: { ...item.partner, is_online } };
      });
      return changed ? next : current;
    });
    setActivePartner(current => {
      if (!current) return current;
      const is_online = onlineUserIds.includes(current.id);
      return current.is_online === is_online ? current : { ...current, is_online };
    });
  }, [onlineUserIds, searchResults.map(person => person.id).join("|"), conversations.map(item => item.partner.id).join("|"), activePartner?.id]);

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
    if (!user) {
      void cleanupCall();
      setMyProfile(null);
      setConversations([]);
      setActiveConversation(null);
      setActivePartner(null);
      setMessages([]);
      setNotifications([]);
      setPopupQueue([]);
      shownNotificationIdsRef.current.clear();
      return;
    }
    shownNotificationIdsRef.current.clear();
    void readChatCache<ConversationItem[]>("conversations:" + user.id).then(cached => {
      if (cached) setConversations(cached);
    });
    loadMyProfile();
    loadConversations();
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) {
      setGroupChatCount(0);
      setGroupUnreadCount(0);
      setGroupToast("");
      setGroupToastGroupId(null);
      setShowGroupChats(false);
      return;
    }
    let alive = true;
    const refreshGroupState = async () => {
      if (!navigator.onLine) {
        const cachedGroups = await readChatCache<any[]>("groups:" + user.id);
        if (!alive) return;
        setGroupChatCount(cachedGroups?.length || 0);
        setGroupUnreadCount(0);
        return;
      }
      const [members, unread, communityMembers] = await Promise.all([
        supabase.from("creator_group_members").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("is_active", true),
        supabase.from("creator_group_notifications").select("id,group_id,actor_id,notification_type", { count: "exact" }).eq("recipient_id", user.id).is("read_at", null).order("created_at", { ascending: false }).limit(1),
        supabase.from("lumen_group_members").select("group_id", { count: "exact", head: true }).eq("user_id", user.id)
      ]);
      if (!alive) return;
      if (members.error) {
        const cachedGroups = await readChatCache<any[]>("groups:" + user.id);
        if (!alive) return;
        setGroupChatCount(cachedGroups?.length || 0);
      } else {
        setGroupChatCount(members.count || 0);
      }
      setGroupUnreadCount(unread.error ? 0 : unread.count || 0);
      setCommunityGroupCount(communityMembers.error ? 0 : communityMembers.count || 0);
      if (!showGroupChats && unread.data?.length) {
        const latest = unread.data[0] as any;
        const [actor, group] = await Promise.all([
          supabase.from("profiles").select("display_name").eq("id", latest.actor_id).maybeSingle(),
          supabase.from("creator_groups").select("name").eq("id", latest.group_id).maybeSingle()
        ]);
        if (!alive) return;
        setGroupToastGroupId(latest.group_id);
        setGroupToast(latest.notification_type === "added_to_group"
          ? (actor.data?.display_name || "A creator") + " added you to " + (group.data?.name || "a group")
          : "New activity in " + (group.data?.name || "your creator group"));
      }
    };
    void refreshGroupState();
    const channel = supabase.channel("chat-group-inbox-" + user.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "creator_group_members", filter: "user_id=eq." + user.id }, () => { void refreshGroupState(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "lumen_group_members", filter: "user_id=eq." + user.id }, () => { void refreshGroupState(); })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "creator_group_notifications", filter: "recipient_id=eq." + user.id }, async payload => {
        const row = payload.new as any;
        const [actor, group] = await Promise.all([
          supabase.from("profiles").select("display_name").eq("id", row.actor_id).maybeSingle(),
          supabase.from("creator_groups").select("name").eq("id", row.group_id).maybeSingle()
        ]);
        if (!alive) return;
        const messageText = row.notification_type === "added_to_group"
          ? (actor.data?.display_name || "A creator") + " added you to " + (group.data?.name || "a group")
          : "New group activity in " + (group.data?.name || "your creator group");
        setGroupToast(messageText);
        setGroupToastGroupId(row.group_id);
        setGroupUnreadCount(value => value + 1);
        void refreshGroupState();
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "creator_group_messages" }, payload => {
        const row = payload.new as any;
        if (row.sender_id === user.id) return;
        setGroupToast("New message in one of your creator groups");
        setGroupToastGroupId(row.group_id);
        setGroupUnreadCount(value => value + 1);
      })
      .subscribe();
    const recover = () => {
      if (document.visibilityState === "visible" && navigator.onLine) void refreshGroupState();
    };
    document.addEventListener("visibilitychange", recover);
    window.addEventListener("online", recover);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", recover);
      window.removeEventListener("online", recover);
      void supabase.removeChannel(channel);
    };
  }, [user?.id, showGroupChats]);

  useEffect(() => {
    activeConversationRef.current = activeConversation;
  }, [activeConversation]);

  useEffect(() => {
    partnerRef.current = activePartner;
  }, [activePartner]);

  const loadMyProfile = useCallback(async () => {
    if (!user?.id) return;
    const { data } = await supabase.from("profiles").select("id,username,display_name,avatar_path,is_online").eq("id", user.id).maybeSingle();
    setMyProfile(data || null);
  }, [user?.id]);

  const loadConversations = useCallback(async () => {
    if (!user?.id) return;
    const { data: rows, error } = await supabase
      .from("direct_conversations")
      .select("id,user_one,user_two,created_at")
      .or("user_one.eq." + user.id + ",user_two.eq." + user.id)
      .order("created_at", { ascending: false });
    if (error) {
      if (!navigator.onLine) {
        const cached = await readChatCache<ConversationItem[]>("conversations:" + user.id);
        if (cached) setConversations(cached);
      }
      return;
    }
    if (!rows?.length) {
      setConversations([]);
      setNotifications([]);
      setPopupQueue([]);
      void writeChatCache("conversations:" + user.id, []);
      return;
    }
    const ids = rows.map((row: ConversationRow) => row.id);
    const partnerIds = rows.map((row: ConversationRow) => row.user_one === user.id ? row.user_two : row.user_one);
    const [statesResult, messagesResult] = await Promise.all([
      supabase.from("direct_conversation_state").select("conversation_id,cleared_at,hidden_at,last_read_at,last_opened_at,history_deleted_at").eq("user_id", user.id).in("conversation_id", ids),
      supabase.from("direct_messages").select("id,conversation_id,sender_id,body,created_at,attachment_name,attachment_mime_type,reply_to").in("conversation_id", ids).order("created_at", { ascending: false }).limit(200)
    ]);
    const cachedProfiles = new Map(conversationsRef.current.map(item => [item.partner.id, item.partner]));
    const states = new Map((statesResult.data || []).map((item: any) => [item.conversation_id, item]));
    const latest = new Map<string, ChatMessage>();
    const unreadByConversation = new Map<string, ChatMessage[]>();
    for (const item of messagesResult.data || []) {
      if (!latest.has(item.conversation_id)) latest.set(item.conversation_id, item);
      const state = states.get(item.conversation_id);
      if (item.sender_id !== user.id && (!(state?.last_opened_at || state?.last_read_at) || item.created_at > (state?.last_opened_at || state?.last_read_at))) {
        const unread = unreadByConversation.get(item.conversation_id) || [];
        unread.push(item);
        unreadByConversation.set(item.conversation_id, unread);
      }
    }
    const items = rows.map((conversation: ConversationRow) => {
      const partnerId = conversation.user_one === user.id ? conversation.user_two : conversation.user_one;
      const state = states.get(conversation.id);
      const latestMessage = latest.get(conversation.id);
      return {
        conversation,
        partner: cachedProfiles.get(partnerId) || { id: partnerId, username: "creator", display_name: "Lumen Play user" },
        preview: latestMessage && (!state?.cleared_at || latestMessage.created_at > state.cleared_at) ? latestMessage : undefined,
        clearedAt: state?.cleared_at || null,
        hiddenAt: state?.hidden_at || null,
        historyDeletedAt: state?.history_deleted_at || null,
        lastReadAt: state?.last_read_at || null,
        lastOpenedAt: state?.last_opened_at || state?.last_read_at || null,
        unreadCount: unreadByConversation.get(conversation.id)?.length || 0
      };
    }).filter((item: ConversationItem) => !item.historyDeletedAt);
    items.sort((left, right) => new Date(right.preview?.created_at || right.conversation.created_at).getTime() - new Date(left.preview?.created_at || left.conversation.created_at).getTime());
    setConversations(items);
    void writeChatCache("conversations:" + user.id, items);
    void supabase.from("profiles").select("id,username,display_name,avatar_path,is_online").in("id", partnerIds).then(({ data }) => {
      if (!data?.length) return;
      const profileMap = new Map(data.map((profile: ChatUser) => [profile.id, profile]));
      setConversations(current => {
        const updated = current.map(item => ({ ...item, partner: profileMap.get(item.partner.id) || item.partner }));
        void writeChatCache("conversations:" + user.id, updated);
        return updated;
      });
    });
    const nextNotifications = items.flatMap(item => {
      const unread = unreadByConversation.get(item.conversation.id) || [];
      if (!unread.length) return [];
      return [{ conversationId: item.conversation.id, partner: item.partner, message: unread[0], count: unread.length }];
    });
    setNotifications(settingsPreferences?.notifications?.messages === false ? [] : nextNotifications);
    const unreadPopups = items.flatMap(item => (unreadByConversation.get(item.conversation.id) || []).map(message => ({
      conversationId: item.conversation.id,
      partner: item.partner,
      message,
      count: unreadByConversation.get(item.conversation.id)?.length || 1
    }))).sort((left, right) => new Date(left.message.created_at).getTime() - new Date(right.message.created_at).getTime());
    const fresh = unreadPopups.filter(item => !shownNotificationIdsRef.current.has(item.message.id));
    if (fresh.length && settingsPreferences?.notifications?.messages !== false && settingsPreferences?.notifications?.quietMode !== true) {
      fresh.forEach(item => shownNotificationIdsRef.current.add(item.message.id));
      setPopupQueue(current => [...current, ...fresh]);
    }
  }, [user?.id]);

  async function openConversationById(conversationId: string, partnerId: string, knownPartner?: ChatUser) {
    if (!user?.id) return;
    setLoadingMessages(true);
    setNotice("");
    const cacheKey = "messages:" + user.id + ":" + conversationId;
    const cachedMessages = await readChatCache<ChatMessage[]>(cacheKey);
    const cachedItem = conversationsRef.current.find(item => item.conversation.id === conversationId);
    const cachedPartner = knownPartner || cachedItem?.partner || { id: partnerId, username: "creator", display_name: "Lumen Play user" };
    if (!navigator.onLine) {
      if (!cachedItem && !cachedMessages) {
        setNotice("This conversation has not been saved on this device. Connect to the internet to open it.");
        setLoadingMessages(false);
        return;
      }
      const offlineConversation = cachedItem?.conversation || { id: conversationId, user_one: user.id, user_two: partnerId, created_at: new Date().toISOString() };
      setActiveConversation(offlineConversation);
      setActivePartner(cachedPartner);
      setMessages(cachedMessages || []);
      setOlderAvailable((cachedMessages || []).length >= 40);
      setMessageReactions([]);
      setShowChatHistory(false);
      setNotifications(current => current.filter(item => item.conversationId !== conversationId));
      setPopupQueue(current => current.filter(item => item.conversationId !== conversationId));
      setNotice("Offline mode: showing messages saved on this device. Connect to the internet to send messages.");
      shouldScrollToLatestRef.current = true;
      setLoadingMessages(false);
      return;
    }
    const { data: conversation, error } = await supabase.from("direct_conversations").select("id,user_one,user_two,created_at").eq("id", conversationId).single();
    if (error || !conversation) {
      if (!navigator.onLine && (cachedItem || cachedMessages)) {
        const offlineConversation = cachedItem?.conversation || { id: conversationId, user_one: user.id, user_two: partnerId, created_at: new Date().toISOString() };
        setActiveConversation(offlineConversation);
        setActivePartner(cachedPartner);
        setMessages(cachedMessages || []);
        setOlderAvailable((cachedMessages || []).length >= 40);
        setShowChatHistory(false);
        setNotice("Offline mode: showing messages saved on this device. Sending is unavailable until you reconnect.");
        shouldScrollToLatestRef.current = true;
      } else {
        setActiveConversation(null);
        setActivePartner(null);
        setMessages([]);
        setNotice("This conversation is unavailable.");
      }
      setLoadingMessages(false);
      return;
    }
    let partner = cachedPartner;
    if (!knownPartner) {
      const { data } = await supabase.from("profiles").select("id,username,display_name,avatar_path,is_online").eq("id", partnerId).maybeSingle();
      partner = data || cachedPartner;
    }
    const { data: stateRow, error: stateError } = await supabase.from("direct_conversation_state").select("cleared_at,hidden_at,last_read_at,last_opened_at,history_deleted_at").eq("conversation_id", conversationId).eq("user_id", user.id).maybeSingle();
    if (stateError) {
      setNotice(stateError.message);
      setLoadingMessages(false);
      return;
    }
    let state = stateRow;
    if (!state) {
      const readAt = new Date().toISOString();
      const { error: insertStateError } = await supabase.from("direct_conversation_state").insert({ conversation_id: conversationId, user_id: user.id, last_read_at: settingsPreferences?.privacy?.readReceipts === false ? null : readAt, last_opened_at: readAt });
      if (insertStateError) {
        setNotice(insertStateError.message);
        setLoadingMessages(false);
        return;
      }
      state = { cleared_at: null, hidden_at: null, last_read_at: settingsPreferences?.privacy?.readReceipts === false ? null : readAt, last_opened_at: readAt, history_deleted_at: null };
    } else if (state.hidden_at || state.history_deleted_at) {
      const readAt = new Date().toISOString();
      const { error: reopenError } = await supabase.from("direct_conversation_state").update({ hidden_at: null, history_deleted_at: null, last_read_at: settingsPreferences?.privacy?.readReceipts === false ? state.last_read_at : readAt, last_opened_at: readAt, updated_at: readAt }).eq("conversation_id", conversationId).eq("user_id", user.id);
      if (reopenError) {
        setNotice(reopenError.message);
        setLoadingMessages(false);
        return;
      }
      state = { ...state, hidden_at: null, history_deleted_at: null, last_read_at: settingsPreferences?.privacy?.readReceipts === false ? state.last_read_at : readAt, last_opened_at: readAt };
    } else {
      const readAt = new Date().toISOString();
      await supabase.from("direct_conversation_state").update({ last_read_at: settingsPreferences?.privacy?.readReceipts === false ? state.last_read_at : readAt, last_opened_at: readAt, updated_at: readAt }).eq("conversation_id", conversationId).eq("user_id", user.id);
      state = { ...state, last_read_at: settingsPreferences?.privacy?.readReceipts === false ? state.last_read_at : readAt, last_opened_at: readAt };
    }
    if (cachedMessages?.length) {
      setActiveConversation(conversation);
      setActivePartner(partner);
      setMessages(cachedMessages);
      setOlderAvailable(cachedMessages.length >= 40);
      shouldScrollToLatestRef.current = true;
    }
    let query = supabase.from("direct_messages").select("id,conversation_id,sender_id,body,created_at,attachment_path,attachment_name,attachment_mime_type,attachment_size,reply_to").eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(40);
    if (state?.cleared_at) query = query.gt("created_at", state.cleared_at);
    const { data: rows, error: messageError } = await query;
    if (messageError) {
      if (cachedMessages) {
        setNotice("Could not refresh this chat. Showing messages saved on this device.");
        setActiveConversation(conversation);
        setActivePartner(partner);
        setMessages(cachedMessages);
        setLoadingMessages(false);
        return;
      }
      setNotice(messageError.message);
    }
    const loaded = await resolveMessageAttachments((rows || []).reverse());
    shouldScrollToLatestRef.current = true;
    setActiveConversation(conversation);
    setActivePartner(partner);
    setShowChatHistory(false);
    setMessages(loaded);
    setMessageReactions([]);
    setReactionMenuMessageId(null);
    setEmojiPickerMessageId(null);
    if (loaded.length) {
      const { data: reactionData } = await supabase.from("direct_message_reactions").select("id,message_id,conversation_id,user_id,emoji,created_at").in("message_id", loaded.map(item => item.id));
      setMessageReactions((reactionData || []) as MessageReaction[]);
    }
    void writeChatCache(cacheKey, loaded);
    setOlderAvailable(loaded.length === 40);
    setNotifications(current => current.filter(item => item.conversationId !== conversationId));
    setPopupQueue(current => current.filter(item => item.conversationId !== conversationId));
    void loadConversations();
    setLoadingMessages(false);
  }

  async function openWithUser(partner: ChatUser) {
    if (!user?.id || partner.id === user.id) return;
    setShowGroupChats(false);
    setGroupToastGroupId(null);
    setBusy(true);
    setNotice("");
    const { data: privacyProfile } = await supabase.from("profiles").select("is_profile_private").eq("id", partner.id).maybeSingle();
    if (privacyProfile?.is_profile_private) {
      const { data: followed } = await supabase.from("creator_follows").select("creator_id").eq("follower_id", user.id).eq("creator_id", partner.id).maybeSingle();
      if (!followed) {
        setNotice("This creator has a private profile. Follow them to start a conversation.");
        setBusy(false);
        return;
      }
    }
    const [first, second] = [user.id, partner.id].sort();
    let { data: conversation } = await supabase
      .from("direct_conversations")
      .select("id,user_one,user_two,created_at")
      .eq("user_one", first)
      .eq("user_two", second)
      .maybeSingle();
    if (!conversation) {
      const { data, error } = await supabase.from("direct_conversations").insert({ user_one: first, user_two: second }).select("id,user_one,user_two,created_at").single();
      if (error && error.code !== "23505") {
        setNotice(error.message);
        setBusy(false);
        return;
      }
      conversation = data || null;
      if (!conversation) {
        const retry = await supabase.from("direct_conversations").select("id,user_one,user_two,created_at").eq("user_one", first).eq("user_two", second).single();
        conversation = retry.data;
      }
    }
    if (!conversation) {
      setNotice("Could not open this conversation. Please try again.");
      setBusy(false);
      return;
    }
    await openConversationById(conversation.id, partner.id, partner);
    setSearchResults([]);
    setSearchText("");
    setShowChatHistory(false);
    setBusy(false);
  }

  useEffect(() => {
    if (!active || !targetProfileId || !user?.id) return;
    let cancelled = false;
    supabase.from("profiles").select("id,username,display_name,avatar_path,is_online").eq("id", targetProfileId).maybeSingle().then(async ({ data }) => {
      if (cancelled) return;
      if (data) {
        await openWithUser(data as ChatUser);
        if (targetStatusReply?.ownerId === targetProfileId) {
          setDraft("");
          setReplyTo({ message_id: "", sender_id: targetProfileId, sender_name: targetStatusReply.ownerName, body: targetStatusReply.preview, status_id: targetStatusReply.statusId, status_title: targetStatusReply.title, status_preview: targetStatusReply.preview });
        }
      }
      onTargetProfileOpened?.();
    });
    return () => { cancelled = true; };
  }, [active, targetProfileId, targetStatusReply, user?.id]);

  async function searchUsers(event: FormEvent) {
    event.preventDefault();
    const term = searchText.trim().replace(/^@/, "");
    if (term.length < 2) {
      setNotice("Enter at least two username characters.");
      return;
    }
    setSearching(true);
    setNotice("");
    const { data, error } = await supabase
      .from("profiles")
      .select("id,username,display_name,avatar_path,is_online,is_profile_private")
      .ilike("username", term)
      .neq("id", user.id)
      .limit(1);
    if (error) setNotice(error.message);
    const privateIds = (data || []).filter(person => person.is_profile_private).map(person => person.id);
    const followedResult = privateIds.length ? await supabase.from("creator_follows").select("creator_id").eq("follower_id", user.id).in("creator_id", privateIds) : { data: [] };
    const followedIds = new Set((followedResult.data || []).map(item => item.creator_id));
    setSearchResults((data || []).filter(person => !person.is_profile_private || followedIds.has(person.id)));
    setSearching(false);
  }

  async function startAudioRecording() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setNotice("Audio recording is not supported by this browser.");
      return;
    }
    if (!activeConversation || !user?.id || sending || selectedFile) return;
    try {
      setNotice("");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;
      const mimeType = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find(type => MediaRecorder.isTypeSupported(type));
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = event => {
        if (event.data.size) audioChunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        stream.getTracks().forEach(track => track.stop());
        audioStreamRef.current = null;
        audioRecorderRef.current = null;
        setIsRecordingAudio(false);
        setNotice("Audio recording stopped because of a recording error.");
      };
      recorder.onstop = () => {
        const type = recorder.mimeType || "audio/webm";
        const extension = type.includes("ogg") ? "ogg" : type.includes("mp4") ? "m4a" : "webm";
        const blob = new Blob(audioChunksRef.current, { type });
        if (blob.size > 0) {
          const voiceFile = new File([blob], "Lumen-voice-message-" + Date.now() + "." + extension, { type });
          setSelectedFile(voiceFile);
          setNotice("Voice message ready. Tap Send to send it, or add text first.");
        } else {
          setNotice("No audio was captured. Please record again.");
        }
        audioChunksRef.current = [];
        stream.getTracks().forEach(track => track.stop());
        audioStreamRef.current = null;
        audioRecorderRef.current = null;
        setIsRecordingAudio(false);
      };
      audioRecorderRef.current = recorder;
      recorder.start(1000);
      setIsRecordingAudio(true);
      audioLimitRef.current = setTimeout(() => {
        if (audioRecorderRef.current?.state === "recording") {
      try { audioRecorderRef.current.requestData(); } catch {}
      audioRecorderRef.current.stop();
    }
      }, 180000);
    } catch (error) {
      audioStreamRef.current?.getTracks().forEach(track => track.stop());
      audioStreamRef.current = null;
      setIsRecordingAudio(false);
      setNotice(error instanceof Error && error.name === "NotAllowedError" ? "Allow microphone access to record a voice message." : "Could not start audio recording. Please try again.");
    }
  }

  function stopAudioRecording() {
    if (audioLimitRef.current) clearTimeout(audioLimitRef.current);
    audioLimitRef.current = null;
    if (audioRecorderRef.current?.state === "recording") audioRecorderRef.current.stop();
  }

  useEffect(() => {
    return () => {
      if (audioLimitRef.current) clearTimeout(audioLimitRef.current);
      if (audioRecorderRef.current?.state === "recording") audioRecorderRef.current.stop();
      audioStreamRef.current?.getTracks().forEach(track => track.stop());
    };
  }, []);


  async function loadStickerLibrary() {
    if (!user?.id) return;
    const { data, error } = await supabase.from("user_stickers").select("id,storage_path,sticker_name,mime_type,media_type,caption").eq("user_id", user.id).order("created_at", { ascending: false });
    if (error) { setNotice(error.message); return; }
    const rows = data || [];
    const signed = rows.length ? await supabase.storage.from("lumen-stickers").createSignedUrls(rows.map(row => row.storage_path), 3600) : { data: [] as any[] };
    setStickerLibrary(rows.map((row, index) => ({ ...row, url: signed.data?.[index]?.signedUrl || "" })));
  }

  async function deleteSavedSticker(sticker: any) {
    if (!user?.id || !sticker?.id || !sticker?.storage_path) return;
    if (!window.confirm("Permanently delete this sticker from your sticker pack?")) return;
    const { error: rowError } = await supabase.from("user_stickers").delete().eq("id", sticker.id).eq("user_id", user.id);
    if (rowError) { setNotice(rowError.message); return; }
    const { error: fileError } = await supabase.storage.from("lumen-stickers").remove([sticker.storage_path]);
    setStickerLibrary(current => current.filter(item => item.id !== sticker.id));
    if (fileError) setNotice("Sticker removed from your pack, but its stored file could not be cleared: " + fileError.message);
    else setNotice("Sticker permanently deleted from your pack.");
  }

  async function saveStickerFile(file: File, caption: string, name: string, source?: ChatMessage, captionOptions = { size: 5.5, x: 50, y: 82, ratio: "square", zoom: 1, outputSize: 100, shape: "rounded", color: "#ffffff", font: "system-ui" }) {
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
    const { error } = await supabase.from("user_stickers").insert({ user_id: user.id, storage_path: path, sticker_name: name.trim() || "My sticker", mime_type: finalFile.type, media_type: finalFile.type.startsWith("video/") ? "video" : "image", file_size: finalFile.size, caption: caption.trim(), source_user_id: source?.sender_id || null, source_message_id: source?.id || null });
    if (error) { await supabase.storage.from("lumen-stickers").remove([path]); throw error; }
    await loadStickerLibrary();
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

  async function createSticker() {
    if (!stickerSourceFile || savingSticker) return;
    setSavingSticker(true);
    try { await saveStickerFile(stickerSourceFile, stickerCaption, stickerName, undefined, { size: stickerCaptionSize, x: stickerCaptionX, y: stickerCaptionY, ratio: stickerCropRatio, zoom: stickerZoom, outputSize: stickerOutputSize, shape: stickerShape, color: stickerCaptionColor, font: stickerCaptionFont }); setStickerEditorOpen(false); setStickerPickerOpen(true); setStickerSourceFile(null); setStickerPreviewUrl(""); setStickerCaption(""); setStickerName(""); setStickerCaptionSize(5.5); setStickerCaptionX(50); setStickerCaptionY(82); setNotice("Sticker saved to your account."); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Could not save sticker."); }
    finally { setSavingSticker(false); }
  }


  async function sendBuiltInSticker(sticker: BuiltInSticker) {
    if (!user?.id || !activeConversation || sending) return;
    if (!navigator.onLine) { setNotice("Connect to the internet to send messages."); return; }
    setSending(true);
    setUploadingAttachment(true);
    try {
      const blob = await builtInStickerPng(sticker);
      const path = activeConversation.id + "/" + user.id + "/" + crypto.randomUUID() + ".png";
      const { error: uploadError } = await supabase.storage.from("chat-attachments").upload(path, blob, { cacheControl: "31536000", upsert: false, contentType: "image/png" });
      if (uploadError) throw uploadError;
      const { data, error } = await supabase.from("direct_messages").insert({ conversation_id: activeConversation.id, sender_id: user.id, body: "", attachment_path: path, attachment_name: "sticker:" + sticker.name, attachment_mime_type: "image/png", attachment_size: blob.size, reply_to: replyTo }).select("id,conversation_id,sender_id,body,created_at,attachment_path,attachment_name,attachment_mime_type,attachment_size,reply_to").single();
      if (error) { await supabase.storage.from("chat-attachments").remove([path]); throw error; }
      void sendChatPushNotification("private", data.id);
      const [resolved] = await resolveMessageAttachments([data]);
      setMessages(current => {
        const next = [...current, resolved];
        void writeChatCache("messages:" + user.id + ":" + activeConversation.id, next);
        return next;
      });
      setStickerPickerOpen(false);
      setReplyTo(null);
      shouldScrollToLatestRef.current = true;
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not send built-in sticker.");
    } finally {
      setSending(false);
      setUploadingAttachment(false);
    }
  }

  async function sendSticker(sticker: any) {
    if (!user?.id || !activeConversation || sending) return;
    if (!navigator.onLine) { setNotice("Connect to the internet to send messages."); return; }
    setSending(true); setUploadingAttachment(true);
    try {
      const { data: blob, error: downloadError } = await supabase.storage.from("lumen-stickers").download(sticker.storage_path);
      if (downloadError || !blob) throw downloadError || new Error("Sticker unavailable.");
      const ext = sticker.storage_path.split(".").pop() || "png";
      const path = activeConversation.id + "/" + user.id + "/" + crypto.randomUUID() + "." + ext;
      const { error: uploadError } = await supabase.storage.from("chat-attachments").upload(path, blob, { cacheControl: "3600", upsert: false, contentType: sticker.mime_type });
      if (uploadError) throw uploadError;
      const { data, error } = await supabase.from("direct_messages").insert({ conversation_id: activeConversation.id, sender_id: user.id, body: sticker.caption || "", attachment_path: path, attachment_name: "sticker:" + sticker.sticker_name, attachment_mime_type: sticker.mime_type, attachment_size: blob.size, reply_to: replyTo }).select("id,conversation_id,sender_id,body,created_at,attachment_path,attachment_name,attachment_mime_type,attachment_size,reply_to").single();
      if (error) { await supabase.storage.from("chat-attachments").remove([path]); throw error; }
      void sendChatPushNotification("private", data.id);
      const [resolved] = await resolveMessageAttachments([data]); setMessages(current => { const next = [...current, resolved]; void writeChatCache("messages:" + user.id + ":" + activeConversation.id, next); return next; }); setStickerPickerOpen(false); setReplyTo(null); shouldScrollToLatestRef.current = true;
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not send sticker."); }
    finally { setSending(false); setUploadingAttachment(false); }
  }

  async function saveReceivedSticker(message: ChatMessage) {
    if (!message.attachment_path || !message.attachment_mime_type || (!message.attachment_mime_type.startsWith("image/") && !message.attachment_mime_type.startsWith("video/"))) return;
    try {
      const response = await fetch(message.attachment_url || "");
      if (!response.ok) throw new Error("Sticker unavailable.");
      const blob = await response.blob();
      await saveStickerFile(new File([blob], "saved-sticker", { type: message.attachment_mime_type }), message.body, message.attachment_name?.replace(/^sticker:/, "") || "Saved sticker", message);
      setStickerMessageMenu(null); setNotice("Sticker saved to your account.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not save sticker."); }
  }

  function beginMessageLongPress(message: ChatMessage) {
    if (stickerLongPressRef.current) clearTimeout(stickerLongPressRef.current);
    stickerLongPressRef.current = setTimeout(() => setReactionMenuMessageId(message.id), 520);
  }

  async function copyMessageText(message: ChatMessage) {
    const text = message.body || "";
    if (!text.trim()) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const field = document.createElement("textarea");
        field.value = text;
        field.setAttribute("readonly", "");
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand("copy");
        field.remove();
        if (!copied) throw new Error("Copy is unavailable on this device.");
      }
      setReactionMenuMessageId(null);
      setEmojiPickerMessageId(null);
      setNotice("Message copied.");
    } catch {
      setNotice("Could not copy this message. Try again.");
    }
  }

  async function setMessageReaction(message: ChatMessage, emoji: string) {
    if (!user?.id || !activeConversation) return;
    const current = messageReactions.find(item => item.message_id === message.id && item.user_id === user.id);
    if (current?.emoji === emoji) {
      const { error } = await supabase.from("direct_message_reactions").delete().eq("id", current.id);
      if (error) { setNotice(error.message); return; }
      setMessageReactions(items => items.filter(item => item.id !== current.id));
      const channel = activeChatChannelRef.current;
      if (channel) {
        void channel.send({
          type: "broadcast",
          event: "reaction-removed",
          payload: { conversationId: activeConversation.id, reactionId: current.id }
        });
      }
    } else {
      const { data, error } = await supabase.from("direct_message_reactions").upsert({ message_id: message.id, conversation_id: message.conversation_id, user_id: user.id, emoji }, { onConflict: "message_id,user_id" }).select("id,message_id,conversation_id,user_id,emoji,created_at").single();
      if (error || !data) { setNotice(error?.message || "Could not save your reaction."); return; }
      setMessageReactions(items => [...items.filter(item => item.message_id !== message.id || item.user_id !== user.id), data as MessageReaction]);
    }
    setReactionMenuMessageId(null);
    setEmojiPickerMessageId(null);
    setStickerMessageMenu(null);
    setEmojiSearch("");
  }

  function beginStickerLongPress(message: ChatMessage) {
    if (stickerLongPressRef.current) clearTimeout(stickerLongPressRef.current);
    stickerLongPressRef.current = setTimeout(() => setStickerMessageMenu(message.id), 550);
  }
  function cancelStickerLongPress() { if (stickerLongPressRef.current) clearTimeout(stickerLongPressRef.current); stickerLongPressRef.current = null; }

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    const files = selectedFiles.length ? selectedFiles : selectedFile ? [selectedFile] : [];
    if ((!body && !files.length) || !user?.id || !activeConversation || sending) return;
    if (!navigator.onLine) {
      setNotice("Connect to the internet to send messages.");
      return;
    }
    setSending(true);
    setUploadingAttachment(files.length > 0);
    setNotice("");
    const batchId = files.length > 1 ? crypto.randomUUID() : null;
    const uploadedPaths: string[] = [];
    const inserted: any[] = [];
    try {
      for (let index = 0; index < Math.max(1, files.length); index++) {
        const currentFile = files[index];
        let attachment: Record<string, any> = {};
        if (currentFile) {
          const safeName = currentFile.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-180) || "attachment";
          const path = activeConversation.id + "/" + user.id + "/" + crypto.randomUUID() + "-" + safeName;
          const { error: uploadError } = await supabase.storage.from("chat-attachments").upload(path, currentFile, { cacheControl: "3600", upsert: false, contentType: currentFile.type || "application/octet-stream" });
          if (uploadError) throw uploadError;
          uploadedPaths.push(path);
          attachment = { attachment_path: path, attachment_name: currentFile.name, attachment_mime_type: currentFile.type || "application/octet-stream", attachment_size: currentFile.size, attachment_batch_id: batchId };
        }
        const { data, error } = await supabase.from("direct_messages").insert({
          conversation_id: activeConversation.id,
          sender_id: user.id,
          body: index === 0 ? body : "",
          reply_to: index === 0 ? replyTo : null,
          ...attachment
        }).select("id,conversation_id,sender_id,body,created_at,attachment_path,attachment_name,attachment_mime_type,attachment_size,attachment_batch_id,reply_to").single();
        if (error) throw error;
        if (data) inserted.push(data);
      }
      if (inserted[0]?.id) void sendChatPushNotification("private", inserted[0].id);
      const resolved = await resolveMessageAttachments(inserted);
      shouldScrollToLatestRef.current = true;
      setMessages(current => {
        const next = [...current, ...resolved.filter(item => !current.some(existing => existing.id === item.id))];
        if (user?.id && activeConversationRef.current?.id === activeConversation.id) void writeChatCache("messages:" + user.id + ":" + activeConversation.id, next);
        return next;
      });
      const last = resolved[resolved.length - 1];
      setConversations(current => current.map(item => item.conversation.id === activeConversation.id ? { ...item, preview: last } : item));
      setDraft("");
      setReplyTo(null);
      setSelectedFile(null);
      setSelectedFiles([]);
    } catch (error) {
      if (uploadedPaths.length) await supabase.storage.from("chat-attachments").remove(uploadedPaths);
      setNotice(error instanceof Error ? error.message : "Could not send the selected media.");
    } finally {
      setSending(false);
      setUploadingAttachment(false);
    }
  }

  async function deleteMessage(message: ChatMessage, forEveryone: boolean) {
    if (!user?.id) return;
    if (forEveryone && message.sender_id !== user.id) return;
    if (forEveryone) {
      const { error } = await supabase.from("direct_messages").delete().eq("id", message.id).eq("sender_id", user.id);
      if (error) setNotice(error.message);
      else if (message.attachment_path) await supabase.storage.from("chat-attachments").remove([message.attachment_path]);
    } else {
      const { error } = await supabase.from("direct_message_hides").insert({ message_id: message.id, user_id: user.id });
      if (error && error.code !== "23505") setNotice(error.message);
    }
    setMessages(current => {
      const next = current.filter(item => item.id !== message.id);
      if (user?.id) void writeChatCache("messages:" + user.id + ":" + message.conversation_id, next);
      return next;
    });
    setConversations(current => current.map(item => item.conversation.id === message.conversation_id && item.preview?.id === message.id ? { ...item, preview: undefined } : item));
  }

  async function clearConversation() {
    if (!user?.id || !activeConversation) return;
    const clearedAt = new Date().toISOString();
    const { data: existing } = await supabase.from("direct_conversation_state").select("conversation_id").eq("conversation_id", activeConversation.id).eq("user_id", user.id).maybeSingle();
    const result = existing
      ? await supabase.from("direct_conversation_state").update({ cleared_at: clearedAt, updated_at: clearedAt }).eq("conversation_id", activeConversation.id).eq("user_id", user.id)
      : await supabase.from("direct_conversation_state").insert({ conversation_id: activeConversation.id, user_id: user.id, cleared_at: clearedAt });
    if (result.error) {
      setNotice(result.error.message);
      return;
    }
    setMessages([]);
    setOlderAvailable(false);
    setConversations(current => current.map(item => item.conversation.id === activeConversation.id ? { ...item, preview: undefined, clearedAt } : item));
    setNotice("This conversation is cleared from your workspace only.");
  }

  function closeConversation() {
    if (callState !== "idle") return;
    setActiveConversation(null);
    setActivePartner(null);
    setMessages([]);
    setDraft("");
    setOlderAvailable(false);
    setNotice("");
  }

  async function removeConversationFromAccount() {
    if (!user?.id || !activeConversation || callState !== "idle") return;
    const hiddenAt = new Date().toISOString();
    const { error } = await supabase.from("direct_conversation_state").update({
      hidden_at: hiddenAt,
      updated_at: hiddenAt
    }).eq("conversation_id", activeConversation.id).eq("user_id", user.id);
    if (error) {
      setNotice(error.message);
      return;
    }
    const removedId = activeConversation.id;
    setConversations(current => current.map(item => item.conversation.id === removedId ? { ...item, hiddenAt } : item));
    setActiveConversation(null);
    setActivePartner(null);
    setMessages([]);
    setDraft("");
    setOlderAvailable(false);
    setNotice("Removed from your chat list. The conversation remains in Chat history, and the other person keeps their messages.");
  }

  async function permanentlyDeleteHistory(conversationId: string) {
    if (!user?.id) return;
    const deletedAt = new Date().toISOString();
    const { error } = await supabase.from("direct_conversation_state").update({ history_deleted_at: deletedAt, hidden_at: deletedAt, updated_at: deletedAt }).eq("conversation_id", conversationId).eq("user_id", user.id);
    if (error) {
      setNotice(error.message);
      return;
    }
    setPendingHistoryDeleteId(null);
    setConversations(current => current.filter(item => item.conversation.id !== conversationId));
    setNotifications(current => current.filter(item => item.conversationId !== conversationId));
    setPopupQueue(current => current.filter(item => item.conversationId !== conversationId));
    setNotice("Removed from your Chat history. The other person's messages are unchanged; searching for the username again can reopen the conversation.");
  }

  function dismissNotification() {
    setPopupQueue(current => current.slice(1));
  }

  async function openNotification(item: ChatNotification) {
    setPopupQueue(current => current.filter(entry => entry.message.id !== item.message.id));
    setNotificationPanelOpen(false);
    onNavigateChat?.();
    await openConversationById(item.conversationId, item.partner.id, item.partner);
  }

  async function loadOlderMessages() {
    if (!activeConversation || !messages.length || !user?.id) return;
    if (!navigator.onLine) {
      setNotice("Only messages already saved on this device are available offline.");
      return;
    }
    const before = messages[0].created_at;
    const state = await supabase.from("direct_conversation_state").select("cleared_at").eq("conversation_id", activeConversation.id).eq("user_id", user.id).maybeSingle();
    let query = supabase.from("direct_messages").select("id,conversation_id,sender_id,body,created_at,attachment_path,attachment_name,attachment_mime_type,attachment_size,reply_to").eq("conversation_id", activeConversation.id).lt("created_at", before).order("created_at", { ascending: false }).limit(40);
    if (state.data?.cleared_at) query = query.gt("created_at", state.data.cleared_at);
    const { data } = await query;
    const older = await resolveMessageAttachments((data || []).reverse());
    if (older.length) {
      const { data: reactionData } = await supabase.from("direct_message_reactions").select("id,message_id,conversation_id,user_id,emoji,created_at").in("message_id", older.map(item => item.id));
      if (reactionData?.length) setMessageReactions(current => [...current.filter(item => !older.some(message => message.id === item.message_id)), ...(reactionData as MessageReaction[])]);
    }
    setMessages(current => {
      const merged = [...older, ...current];
      void writeChatCache("messages:" + user.id + ":" + activeConversation.id, merged);
      return merged;
    });
    setOlderAvailable(older.length === 40);
  }

  function downloadConversation() {
    if (!activePartner || !messages.length) {
      setNotice("There are no messages in this conversation to download.");
      return;
    }
    const lines = messages.map(message => {
      const sender = message.sender_id === user?.id
        ? (myProfile?.display_name || myProfile?.username || "You") + " (@" + (myProfile?.username || "you") + ")"
        : (activePartner.display_name || activePartner.username) + " (@" + activePartner.username + ")";
      return "[" + messageTime(message.created_at) + "] " + sender + ": " + message.body;
    });
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "lumen-play-chat-" + activePartner.username + ".txt";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function getOutboundChannel(targetId: string) {
    if (outboundChannelRef.current && outboundTargetRef.current === targetId) return outboundChannelRef.current;
    if (outboundChannelRef.current) await supabase.removeChannel(outboundChannelRef.current);
    const channel = supabase.channel("lumen-user-call:" + targetId, {
      config: { private: true, broadcast: { ack: false, self: false } }
    });
    outboundChannelRef.current = channel;
    outboundTargetRef.current = targetId;
    await new Promise<void>((resolve, reject) => {
      channel.subscribe((status: string, error: Error | null) => {
        if (status === "SUBSCRIBED") resolve();
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") reject(error || new Error("Call signalling could not connect."));
      });
    });
    return channel;
  }

  async function sendCallSignal(targetId: string, signal: Omit<CallSignal, "from" | "to">) {
    if (!user?.id) return;
    const channel = await getOutboundChannel(targetId);
    const result = await channel.send({
      type: "broadcast",
      event: "call-signal",
      payload: { ...signal, from: user.id, to: targetId }
    });
    if (result !== "ok") throw new Error("Call signal could not be delivered.");
  }

  async function createPeer(targetId: string, callId: string, mediaType: "audio" | "video", stream: MediaStream) {
    const peer = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
    });
    peerRef.current = peer;
    for (const track of stream.getTracks()) peer.addTrack(track, stream);
    peer.onicecandidate = event => {
      if (event.candidate) {
        void sendCallSignal(targetId, {
          type: "ice",
          callId,
          conversationId: activeConversationRef.current?.id || "",
          candidate: event.candidate.toJSON()
        }).catch(error => setCallMessage(error instanceof Error ? error.message : "Call connection issue."));
      }
    };
    peer.ontrack = event => {
      const streamValue = event.streams[0] || new MediaStream([event.track]);
      setRemoteStream(streamValue);
    };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === "connected") {
        setCallState("active");
        setCallMessage("");
      }
      if (peer.connectionState === "failed") {
        setCallMessage("This network could not establish a direct call. Try audio-only or another network.");
      }
      if (peer.connectionState === "disconnected") {
        setCallMessage("Connection interrupted. Waiting for the network...");
      }
    };
    if (mediaType === "video") {
      const videoSender = peer.getSenders().find(sender => sender.track?.kind === "video");
      if (videoSender) {
        const parameters = videoSender.getParameters();
        parameters.encodings = [{ ...(parameters.encodings?.[0] || {}), maxBitrate: dataSaver ? 240000 : 480000, maxFramerate: dataSaver ? 12 : 20 }];
        await videoSender.setParameters(parameters);
      }
    }
    return peer;
  }

  async function startCall(mediaType: "audio" | "video") {
    if (!user?.id || !activeConversation || !activePartner || callState !== "idle") return;
    setCallMessage("");
    setCallMediaType(mediaType);
    callMediaRef.current = mediaType;
    callIdRef.current = crypto.randomUUID();
    callAnsweredRef.current = false;
    outgoingCallRef.current = true;
    callSignalAttemptedRef.current = false;
    activeConversationRef.current = activeConversation;
    partnerRef.current = activePartner;
    setCallState("outgoing");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Calls require a secure browser connection and microphone or camera permission.");
      const videoConstraints = dataSaver
        ? { width: { ideal: 360 }, height: { ideal: 240 }, frameRate: { ideal: 12, max: 15 } }
        : { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 20, max: 20 } };
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: mediaType === "video" ? videoConstraints : false
      });
      localStreamRef.current = stream;
      setLocalStream(stream);
      const peer = await createPeer(activePartner.id, callIdRef.current, mediaType, stream);
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      callSignalAttemptedRef.current = true;
      await sendCallSignal(activePartner.id, {
        type: "offer",
        callId: callIdRef.current,
        conversationId: activeConversation.id,
        mediaType,
        description: peer.localDescription?.toJSON()
      });
    } catch (error) {
      setCallMessage(error instanceof Error ? error.message : "Could not start the call.");
      if (outgoingCallRef.current && callSignalAttemptedRef.current && !callAnsweredRef.current && activeConversationRef.current) {
        await recordMissedCall(activeConversationRef.current.id, callMediaRef.current);
      }
      await cleanupCall();
    }
  }

  async function acceptCall() {
    if (!incomingCall || !user?.id) return;
    setCallState("connecting");
    setCallMediaType(incomingCall.mediaType);
    callMediaRef.current = incomingCall.mediaType;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Calls require a secure browser connection.");
      const videoConstraints = dataSaver
        ? { width: { ideal: 360 }, height: { ideal: 240 }, frameRate: { ideal: 12, max: 15 } }
        : { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 20, max: 20 } };
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: incomingCall.mediaType === "video" ? videoConstraints : false
      });
      localStreamRef.current = stream;
      setLocalStream(stream);
      const peer = await createPeer(incomingCall.from, incomingCall.callId, incomingCall.mediaType, stream);
      await peer.setRemoteDescription(incomingCall.description);
      const waiting = pendingIceRef.current.filter(item => item.callId === incomingCall.callId);
      pendingIceRef.current = pendingIceRef.current.filter(item => item.callId !== incomingCall.callId);
      for (const item of waiting) await peer.addIceCandidate(item.candidate);
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      await sendCallSignal(incomingCall.from, {
        type: "answer",
        callId: incomingCall.callId,
        conversationId: incomingCall.conversationId,
        description: peer.localDescription?.toJSON()
      });
      setIncomingCall(null);
    } catch (error) {
      setCallMessage(error instanceof Error ? error.message : "Could not accept the call.");
      await cleanupCall();
    }
  }

  async function cleanupCall() {
    peerRef.current?.close();
    peerRef.current = null;
    localStreamRef.current?.getTracks().forEach(track => track.stop());
    localStreamRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    setIncomingCall(null);
    setCallState("idle");
    callIdRef.current = "";
    callAnsweredRef.current = false;
    outgoingCallRef.current = false;
    callSignalAttemptedRef.current = false;
    pendingIceRef.current = [];
    incomingOfferRef.current = null;
    if (outboundChannelRef.current) {
      await supabase.removeChannel(outboundChannelRef.current);
      outboundChannelRef.current = null;
      outboundTargetRef.current = "";
    }
  }

  async function declineCall() {
    if (incomingCall) {
      await sendCallSignal(incomingCall.from, {
        type: "decline",
        callId: incomingCall.callId,
        conversationId: incomingCall.conversationId
      }).catch(() => undefined);
    }
    await cleanupCall();
  }

  async function recordMissedCall(conversationId: string, mediaType: "audio" | "video") {
    if (!user?.id || !conversationId || !navigator.onLine) return;
    const body = mediaType === "video" ? "Missed video call" : "Missed audio call";
    const marker = "call:missed:" + mediaType;
    const { data, error } = await supabase.from("direct_messages").insert({
      conversation_id: conversationId,
      sender_id: user.id,
      body,
      attachment_name: marker,
      attachment_mime_type: "application/x-lumen-call-event",
      attachment_size: 0
    }).select("id,conversation_id,sender_id,body,created_at,attachment_path,attachment_name,attachment_mime_type,attachment_size,reply_to").single();
    if (error) {
      setNotice("Could not save the missed call in chat: " + error.message);
      return;
    }
    if (data) void sendChatPushNotification("private", data.id);
    if (data && activeConversationRef.current?.id === conversationId) {
      shouldScrollToLatestRef.current = true;
      setMessages(current => {
        const next = current.some(item => item.id === data.id) ? current : [...current, data as ChatMessage];
        void writeChatCache("messages:" + user.id + ":" + conversationId, next);
        return next;
      });
    }
  }

  async function hangUp() {
    const partner = partnerRef.current || activePartner;
    const conversation = activeConversationRef.current || activeConversation;
    const wasUnansweredOutgoing = outgoingCallRef.current && !callAnsweredRef.current;
    const mediaType = callMediaRef.current;
    const callId = callIdRef.current;
    if (wasUnansweredOutgoing && conversation) {
      await recordMissedCall(conversation.id, mediaType);
    }
    if (partner && callId && conversation) {
      await Promise.race([
        sendCallSignal(partner.id, {
          type: "hangup",
          callId,
          conversationId: conversation.id
        }).catch(() => undefined),
        new Promise<void>(resolve => window.setTimeout(resolve, 1200))
      ]);
    }
    await cleanupCall();
  }

  const handleCallSignal = useCallback(async (signal: CallSignal) => {
    if (!user?.id || signal.to !== user.id || signal.from === user.id) return;
    if (signal.type === "offer") {
      if (callStateRef.current !== "idle") {
        await sendCallSignal(signal.from, { type: "busy", callId: signal.callId, conversationId: signal.conversationId }).catch(() => undefined);
        return;
      }
      callIdRef.current = signal.callId;
      partnerRef.current = { id: signal.from, username: "creator", display_name: "Lumen Play user" };
      setActivePartner(partnerRef.current);
      callMediaRef.current = signal.mediaType || "audio";
      incomingOfferRef.current = signal.description || null;
      setIncomingCall({
        from: signal.from,
        callId: signal.callId,
        conversationId: signal.conversationId,
        mediaType: signal.mediaType || "audio",
        description: signal.description!
      });
      setCallMediaType(signal.mediaType || "audio");
      setCallState("incoming");
      const { data: profile } = await supabase.from("profiles").select("id,username,display_name,avatar_path,is_online").eq("id", signal.from).maybeSingle();
      if (profile) {
        partnerRef.current = profile as ChatUser;
        setActivePartner(profile as ChatUser);
      }
      const { data: conversation } = await supabase.from("direct_conversations").select("id,user_one,user_two,created_at").eq("id", signal.conversationId).maybeSingle();
      if (conversation && profile) await openConversationById(conversation.id, profile.id, profile as ChatUser);
    } else if (signal.type === "answer" && signal.callId === callIdRef.current && peerRef.current && signal.description) {
      callAnsweredRef.current = true;
      await peerRef.current.setRemoteDescription(signal.description);
      const waiting = pendingIceRef.current.filter(item => item.callId === signal.callId);
      pendingIceRef.current = pendingIceRef.current.filter(item => item.callId !== signal.callId);
      for (const item of waiting) await peerRef.current.addIceCandidate(item.candidate);
    } else if (signal.type === "ice" && signal.candidate) {
      if (signal.callId === callIdRef.current && peerRef.current?.remoteDescription) {
        await peerRef.current.addIceCandidate(signal.candidate);
      } else {
        pendingIceRef.current.push({ callId: signal.callId, candidate: signal.candidate });
      }
    } else if (signal.type === "hangup" || signal.type === "decline" || signal.type === "busy") {
      if (signal.callId === callIdRef.current) {
        setCallMessage(signal.type === "busy" ? "The person is currently busy." : signal.type === "decline" ? "The call was declined." : "The call has ended.");
        await cleanupCall();
      }
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase.channel("lumen-user-call:" + user.id, {
      config: { private: true, broadcast: { ack: false, self: false } }
    });
    channel.on("broadcast", { event: "call-signal" }, ({ payload }) => {
      void handleCallSignal(payload as CallSignal).catch(error => setCallMessage(error instanceof Error ? error.message : "Call signalling error."));
    });
    channel.subscribe();
    userChannelRef.current = channel;
    return () => {
      void supabase.removeChannel(channel);
      userChannelRef.current = null;
    };
  }, [user?.id, handleCallSignal]);

  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase.channel("lumen-chat-inbox:" + user.id);
    channel.on("postgres_changes", { event: "INSERT", schema: "public", table: "direct_messages" }, async payload => {
      const incoming = payload.new as ChatMessage;
      if (incoming.sender_id === user.id) return;
      const { data: blockedSender, error: blockCheckError } = await supabase.from("lumen_play_blocked_users").select("blocked_user_id").eq("blocker_id", user.id).eq("blocked_user_id", incoming.sender_id).maybeSingle();
      if (blockCheckError || blockedSender) return;
      playChatNotificationSound();
      const currentConversation = activeConversationRef.current;
      if (currentConversation?.id === incoming.conversation_id) {
        const readAt = new Date().toISOString();
        setConversations(current => current.map(item => item.conversation.id === incoming.conversation_id ? { ...item, preview: incoming, lastReadAt: settingsPreferences?.privacy?.readReceipts === false ? item.lastReadAt : readAt, lastOpenedAt: readAt, unreadCount: 0 } : item));
        setNotifications(current => current.filter(item => item.conversationId !== incoming.conversation_id));
        const activePartnerValue = partnerRef.current;
        if (activePartnerValue && settingsPreferences?.notifications?.messages !== false && settingsPreferences?.notifications?.quietMode !== true && !shownNotificationIdsRef.current.has(incoming.id)) {
          shownNotificationIdsRef.current.add(incoming.id);
          setPopupQueue(current => [...current.filter(item => item.message.id !== incoming.id), {
            conversationId: incoming.conversation_id,
            partner: activePartnerValue,
            message: incoming,
            count: 1
          }]);
        }
        void supabase.from("direct_conversation_state").update({ last_read_at: settingsPreferences?.privacy?.readReceipts === false ? undefined : readAt, last_opened_at: readAt, updated_at: readAt }).eq("conversation_id", incoming.conversation_id).eq("user_id", user.id);
        return;
      }
      let found = false;
      setConversations(current => {
        const next = current.map(item => {
          if (item.conversation.id !== incoming.conversation_id) return item;
          found = true;
          return { ...item, preview: incoming, unreadCount: (item.unreadCount || 0) + 1 };
        });
        return next.sort((left, right) => new Date(right.preview?.created_at || right.conversation.created_at).getTime() - new Date(left.preview?.created_at || left.conversation.created_at).getTime());
      });
      if (!found) void loadConversations();
      else {
        const known = conversationsRef.current.find(item => item.conversation.id === incoming.conversation_id);
        if (known) {
          const notification = { conversationId: incoming.conversation_id, partner: known.partner, message: incoming, count: (known.unreadCount || 0) + 1 };
          if (settingsPreferences?.notifications?.messages !== false) setNotifications(current => [notification, ...current.filter(item => item.conversationId !== incoming.conversation_id)]);
          if (settingsPreferences?.notifications?.messages !== false && settingsPreferences?.notifications?.quietMode !== true && !shownNotificationIdsRef.current.has(incoming.id)) {
            shownNotificationIdsRef.current.add(incoming.id);
            setPopupQueue(current => [...current, notification]);
          }
        }
      }
    }).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [user?.id, active, loadConversations, settingsPreferences]);

  useEffect(() => {
    if (!user?.id) return;
    const resumeRealtime = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      const now = Date.now();
      if (now - resumeAtRef.current < 1500) return;
      resumeAtRef.current = now;
      supabase.realtime.connect();
      setRealtimeResumeKey(current => current + 1);
      void (async () => {
        await loadConversations();
        const conversation = activeConversationRef.current;
        const partner = partnerRef.current;
        if (active && conversation?.id && partner?.id) {
          await openConversationById(conversation.id, partner.id, partner);
        }
      })();
    };
    document.addEventListener("visibilitychange", resumeRealtime);
    window.addEventListener("pageshow", resumeRealtime);
    window.addEventListener("focus", resumeRealtime);
    window.addEventListener("online", resumeRealtime);
    return () => {
      document.removeEventListener("visibilitychange", resumeRealtime);
      window.removeEventListener("pageshow", resumeRealtime);
      window.removeEventListener("focus", resumeRealtime);
      window.removeEventListener("online", resumeRealtime);
    };
  }, [user?.id, active, loadConversations, realtimeResumeKey]);

  useEffect(() => {
    const total = notifications.reduce((sum, item) => sum + item.count, 0);
    onUnreadCount?.(total);
  }, [notifications, onUnreadCount]);

  useEffect(() => {
    if (!active || !activeConversation?.id) return;
    const channel = supabase.channel("lumen-chat:" + activeConversation.id);
    activeChatChannelRef.current = channel;
    channel
      .on("broadcast", { event: "reaction-removed" }, ({ payload }) => {
        if (payload?.conversationId !== activeConversation.id || !payload?.reactionId) return;
        setMessageReactions(current => current.filter(item => item.id !== payload.reactionId));
      })
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "direct_messages",
        filter: "conversation_id=eq." + activeConversation.id
      }, async payload => {
        const incoming = payload.new as ChatMessage;
        if (incoming.sender_id !== user.id) {
          const { data: blockedSender, error: blockCheckError } = await supabase.from("lumen_play_blocked_users").select("blocked_user_id").eq("blocker_id", user.id).eq("blocked_user_id", incoming.sender_id).maybeSingle();
          if (blockCheckError || blockedSender) return;
        }
        void resolveMessageAttachments([incoming]).then(([resolved]) => {
          shouldScrollToLatestRef.current = true;
          setMessages(current => {
        const next = current.some(item => item.id === resolved.id) ? current : [...current, resolved];
        void writeChatCache("messages:" + user.id + ":" + activeConversation.id, next);
        return next;
      });
        });
      })
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "direct_message_reactions",
        filter: "conversation_id=eq." + activeConversation.id
      }, payload => {
        const changed = (payload.new || payload.old) as MessageReaction;
        if (!changed?.id) return;
        setMessageReactions(current => {
          if (payload.eventType === "DELETE") return current.filter(item => item.id !== changed.id);
          return [...current.filter(item => item.id !== changed.id && !(item.message_id === changed.message_id && item.user_id === changed.user_id)), payload.new as MessageReaction];
        });
      })
      .on("postgres_changes", {
        event: "DELETE",
        schema: "public",
        table: "direct_message_reactions"
      }, payload => {
        const removed = payload.old as MessageReaction;
        if (removed?.conversation_id !== activeConversation.id || !removed.id) return;
        setMessageReactions(current => current.filter(item => item.id !== removed.id));
      })
      .on("postgres_changes", {
        event: "DELETE",
        schema: "public",
        table: "direct_messages",
        filter: "conversation_id=eq." + activeConversation.id
      }, payload => {
        const removed = payload.old as ChatMessage;
        setMessages(current => current.filter(item => item.id !== removed.id));
        setConversations(current => current.map(item => item.conversation.id === removed.conversation_id && item.preview?.id === removed.id ? { ...item, preview: undefined } : item));
      })
      .subscribe();
    return () => {
      if (activeChatChannelRef.current === channel) activeChatChannelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [active, activeConversation?.id, loadConversations, realtimeResumeKey]);

  useEffect(() => {
    if (active && activeConversation && activePartner) {
      void openConversationById(activeConversation.id, activePartner.id, activePartner);
    }
  }, [active]);

  useEffect(() => {
    if (!active || !activeConversation?.id || loadingMessages || !shouldScrollToLatestRef.current) return;
    let secondFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        const container = latestMessageRef.current?.closest(".chat-messages") as HTMLElement | null;
        if (!container) return;
        container.scrollTop = container.scrollHeight;
        shouldScrollToLatestRef.current = false;
      });
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      if (secondFrame) cancelAnimationFrame(secondFrame);
    };
  }, [active, activeConversation?.id, messages, loadingMessages]);

  useEffect(() => {
    if (localVideoRef.current && localStream) localVideoRef.current.srcObject = localStream;
  }, [localStream]);
  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) remoteVideoRef.current.srcObject = remoteStream;
    if (remoteAudioRef.current && remoteStream) remoteAudioRef.current.srcObject = remoteStream;
  }, [remoteStream]);

  async function signOut() {
    await removeCurrentDevicePushSubscription();
    await cleanupCall();
    await supabase.auth.signOut({ scope: "local" });
  }

  if (!active && callState === "idle") return popupQueue.length ? <div className="chat-notification-overlay"><div className="chat-notification-glass"><div className="chat-notification-top"><span><Bell size={16} /> NEW MESSAGE</span><button onClick={dismissNotification}><X size={16} /></button></div><b>{popupQueue[0].partner.display_name}</b><small className="lumen-username">@{popupQueue[0].partner.username}</small><p>{popupQueue[0].message.body}</p><button className="chat-notification-open" onClick={() => void openNotification(popupQueue[0])}>Open conversation</button></div></div> : null;

  if (!authReady) {
    return <section className="chat-platform"><div className="chat-auth-card"><Clock3 size={22} /><h2>Restoring your account</h2><p>Checking your saved Lumen Play session…</p></div></section>;
  }

  if (!user) {
    return (
      <section className="chat-platform">
        <div className="chat-heading"><div><div className="eyebrow"><span className="eyebrow-mark" /> LUMEN PLAY / PRIVATE MESSAGING</div><h1>Chat <span>privately.</span></h1><p>Find a creator by username and talk directly inside Lumen Play.</p></div></div>
        <div className="chat-auth-card"><div className="chat-auth-icon"><MessageCircle size={28} /></div><h2>Sign in to use Lumen Play Chat</h2><p>Your conversations are available only after you sign in to your creator account.</p><button className="chat-primary-button" onClick={onOpenCreators}>Open Creator Studio <ArrowLeft size={15} /></button></div>
      </section>
    );
  }

  if (!active && callState !== "idle") {
    return <section className="chat-platform chat-platform-call-only">{callMessage && <div className="chat-call-notice"><span>{callMessage}</span><button onClick={() => setCallMessage("")}><X size={14} /></button></div>}{callState !== "idle" && (
        <div className="chat-call-overlay">
          <div className="chat-call-card">
            <div className="chat-call-top"><span className="chat-call-pulse" /><b>{callState === "incoming" ? "Incoming call" : callState === "outgoing" ? "Calling..." : callState === "active" ? "Connected" : "Connecting..."}</b><button onClick={hangUp}><X size={17} /></button></div>
            {callMediaType === "video" && <div className="chat-call-videos"><video ref={remoteVideoRef} autoPlay playsInline /><video ref={localVideoRef} autoPlay muted playsInline /></div>}
            {callMediaType === "audio" && <div className="chat-call-audio"><AudioLines size={42} /><b>{activePartner?.display_name || "Lumen Play user"}</b><span>Audio call · peer-to-peer</span></div>}
            <audio ref={remoteAudioRef} autoPlay />
            <div className="chat-call-controls">
              {callState === "incoming" ? <><button className="accept" onClick={acceptCall}><Phone size={17} /> Accept</button><button className="decline" onClick={declineCall}><PhoneOff size={17} /> Decline</button></> : <button className="decline" onClick={hangUp}><PhoneOff size={17} /> End call</button>}
            </div>
            <p className="chat-call-data">Calls connect directly between devices where the network allows it. Video is capped to a low-data quality when Data saver is on.</p>
          </div>
        </div>
      )}</section>;
  }

  const focusedSearchPerson = showChatHistory && searchResults.length === 1 ? searchResults[0] : null;
  const focusedSearchConversation = focusedSearchPerson ? conversations.find(item => item.partner.id === focusedSearchPerson.id) || null : null;

  if (showGroupChats) return <section className="chat-group-inbox-shell">
    {groupChatCount > 0 && communityGroupCount > 0 && <div className="chat-group-inbox-switch"><button type="button" className={!showCommunityGroups ? "active" : ""} onClick={() => setShowCommunityGroups(false)}>Creator Groups</button><button type="button" className={showCommunityGroups ? "active" : ""} onClick={() => setShowCommunityGroups(true)}>Community Groups{communityGroupCount > 0 ? " · " + communityGroupCount : ""}</button></div>}
    {groupChatCount > 0 && !showCommunityGroups
      ? <CreatorGroupChat active={active} targetGroupId={groupToastGroupId} onOpenProfile={onOpenProfile} onOpenPrivateChat={openWithUser} onClose={() => { setShowGroupChats(false); setGroupToastGroupId(null); setShowCommunityGroups(false); }} />
      : <LumenUserGroupChat active={active} targetGroupId={groupToastGroupId || ""} onOpenProfile={onOpenProfile} onOpenPrivateChat={openWithUser} onClose={() => { setShowGroupChats(false); setGroupToastGroupId(null); setShowCommunityGroups(false); }} />}
  </section>;

  return (
    <section className={"chat-platform" + (activeConversation && activePartner ? " chat-platform-fullscreen" : "") + (showChatHistory ? " chat-platform-history-focused" : "")} onPointerDownCapture={event => { if (!reactionMenuMessageId && !emojiPickerMessageId) return; const target = event.target as HTMLElement; if (target.closest(".chat-reaction-toolbar, .chat-emoji-picker")) return; setReactionMenuMessageId(null); setEmojiPickerMessageId(null); }}>
      <div className="chat-heading">
        <div><div className="eyebrow"><span className="eyebrow-mark" /> LUMEN PLAY / PRIVATE MESSAGING</div><h1>Chat <span>privately.</span></h1><p>Direct conversations with creators, built into your video space.</p></div>
        <div className="chat-account chat-heading-account"><span className="chat-avatar">{myProfile?.avatar_path ? <img src={avatarUrl(myProfile.avatar_path)} alt="" loading="eager" decoding="async" /> : <CircleUserRound size={20} />}</span><span><small className="lumen-username">@{myProfile?.username || "creator"}</small></span><button onClick={signOut} title="Sign out"><X size={15} /></button></div>
        <div className="chat-heading-actions chat-desktop-heading-actions"><ChatPushSetup /><button type="button" className="chat-notification-button chat-groups-button" onClick={() => { setShowGroupChats(true); setShowCommunityGroups(groupChatCount === 0); setGroupToast(""); setGroupUnreadCount(0); }} aria-label="Open groups"><Users size={17} /> Groups{(groupUnreadCount || 0) > 0 && <small>{groupUnreadCount}</small>}</button><button className="chat-notification-button" onClick={() => setNotificationPanelOpen(value => !value)} aria-label="Open notifications"><Bell size={17} />{notifications.length > 0 && <small>{notifications.reduce((sum, item) => sum + item.count, 0)}</small>}</button></div>
      </div>
      <div className={"chat-layout " + (showChatHistory ? "chat-history-focused" : "")}>
        <aside className="chat-sidebar">
          <div className="chat-account chat-heading-account chat-sidebar-account chat-mobile-sidebar-account"><span className="chat-avatar">{myProfile?.avatar_path ? <img src={avatarUrl(myProfile.avatar_path)} alt="" loading="eager" decoding="async" /> : <CircleUserRound size={20} />}</span><span><small className="lumen-username">@{myProfile?.username || "creator"}</small></span><button onClick={signOut} title="Sign out"><X size={15} /></button></div>
          <form className="chat-search-form" onSubmit={searchUsers}>
            <Search size={17} />
            <input value={searchText} onChange={event => { setSearchText(event.target.value); setSearchResults([]); }} placeholder="Search usernames..." />
            <button type="submit" disabled={searching}>{searching ? <Clock3 size={15} /> : <Search size={15} />}</button>
          </form>
          <div className="chat-heading-actions chat-sidebar-actions chat-mobile-sidebar-actions"><ChatPushSetup /><button type="button" className="chat-notification-button chat-groups-button" onClick={() => { setShowGroupChats(true); setShowCommunityGroups(groupChatCount === 0); setGroupToast(""); setGroupUnreadCount(0); }} aria-label="Open groups"><Users size={17} /> Groups{(groupUnreadCount || 0) > 0 && <small>{groupUnreadCount}</small>}</button><button className="chat-notification-button" onClick={() => setNotificationPanelOpen(value => !value)} aria-label="Open notifications"><Bell size={17} />{notifications.length > 0 && <small>{notifications.reduce((sum, item) => sum + item.count, 0)}</small>}</button></div>
          <button type="button" className="chat-history-link" onClick={() => setShowChatHistory(value => !value)}>Open Chats</button>
          {searchResults.length > 0 && (!showChatHistory || !focusedSearchConversation) && <div className="chat-search-results"><div className="chat-list-label">SEARCH RESULTS</div>{searchResults.map(person => <button key={person.id} className="chat-person-row" onClick={() => openWithUser(person)} disabled={busy}><span className="chat-avatar chat-profile-trigger" role="button" tabIndex={0} onClick={event => { event.stopPropagation(); onOpenProfile?.(person); }} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); onOpenProfile?.(person); } }}>{person.avatar_path ? <img src={avatarUrl(person.avatar_path)} alt="" /> : <UserRound size={18} />}</span><span><b>{person.display_name}</b><small className="lumen-username">@{person.username}</small><small className={"chat-online-status " + (person.is_online ? "online" : "")}>{person.is_online ? "Online" : "Offline"}</small></span><MessageCircle size={17} /></button>)}</div>}
          {showChatHistory && (!focusedSearchPerson || focusedSearchConversation) && <><div className="chat-list-heading"><b>Chats</b><span className="chat-history-heading-actions"><small>{conversations.length} chats</small><button type="button" onClick={() => setShowChatHistory(false)}>Close</button></span></div>
          <div className="chat-conversation-list">
            {conversations.filter(item => !focusedSearchPerson || item.partner.id === focusedSearchPerson.id).map(item => <div key={item.conversation.id} className="chat-history-entry"><button className={"chat-conversation-row " + (activeConversation?.id === item.conversation.id ? "active" : "")} onClick={() => openConversationById(item.conversation.id, item.partner.id, item.partner)}>
              <span className="chat-avatar chat-profile-trigger" role="button" tabIndex={0} onClick={event => { event.stopPropagation(); onOpenProfile?.(item.partner); }} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); onOpenProfile?.(item.partner); } }}>{item.partner.avatar_path ? <img src={avatarUrl(item.partner.avatar_path)} alt="" loading="lazy" decoding="async" /> : <UserRound size={18} />}</span>
              <span className="chat-conversation-copy"><b>{item.partner.display_name}</b><small className="chat-preview">{settingsPreferences?.chat?.messagePreview === false ? (item.preview ? "New message" : "Start a conversation") : item.preview?.body || "Start a conversation"}</small></span>
              {item.preview && <time>{timeLabel(item.preview.created_at)}</time>}
            </button><button className="chat-history-delete" onClick={() => setPendingHistoryDeleteId(item.conversation.id)} title="Permanently remove from your history"><Trash2 size={14} /></button></div>)}
            {!conversations.length && <div className="chat-empty-small">Search a username above to start your first chat.</div>}
          </div></>}
          <div className="chat-data-note"><ShieldCheck size={15} /><span>No typing polling or background message refresh. Live updates run only while Chat is open.</span></div>
        </aside>
        <main className={"chat-panel " + (activeConversation && activePartner ? "chat-panel-active" : "")}>
          {!activeConversation || !activePartner ? (
            <div className="chat-welcome"><div className="chat-welcome-icon"><MessageCircle size={30} /></div><h2>Your conversations, in one place.</h2><p>Search a username to start a private chat. Your messages sync live while the conversation is open.</p></div>
          ) : (
            <>
              <header className="chat-thread-header">
                <div className="chat-thread-person"><span className="chat-avatar chat-profile-trigger" role="button" tabIndex={0} onClick={() => onOpenProfile?.(activePartner)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpenProfile?.(activePartner); } }}>{activePartner.avatar_path ? <img src={avatarUrl(activePartner.avatar_path)} alt="" loading="eager" decoding="async" /> : <UserRound size={18} />}</span><span><b>@{activePartner.username}</b><small className={"chat-online-status " + (activePartner.is_online ? "online" : "")}>{activePartner.is_online ? "Online" : "Offline"}</small></span></div>
                <div className="chat-thread-actions">
                  <button onClick={closeConversation} disabled={callState !== "idle"} title="Close chat and return to your conversations"><ArrowLeft size={17} /></button>
                  <button onClick={() => startCall("audio")} disabled={callState !== "idle"} title="Audio call"><Phone size={17} /></button>
                  <button onClick={() => startCall("video")} disabled={callState !== "idle"} title="Video call"><Video size={17} /></button>
                  <button onClick={downloadConversation} title="Download conversation"><Download size={17} /></button>
                  <button onClick={clearConversation} title="Clear messages for me"><Eraser size={17} /></button>
                  <button onClick={removeConversationFromAccount} disabled={callState !== "idle"} title="Remove this person and chat from my account"><Trash2 size={17} /></button>
                </div>
              </header>
              <div className="chat-thread-options"><label><input type="checkbox" checked={dataSaver} onChange={event => { const enabled = event.target.checked; setDataSaver(enabled); void supabase.rpc("save_lumen_play_preference", { p_group: "storage", p_key: "dataSaver", p_value: enabled }).then(({ data, error }) => { if (error) { setDataSaver(!enabled); setNotice(error.message); } else if (data) setSettingsPreferences(data); else setSettingsPreferences(current => ({ ...current, storage: { ...(current.storage || {}), dataSaver: enabled } })); }); }} /> Data saver for calls</label><span>Audio-only calls use less data</span></div>
              <div className="chat-messages" style={{ background: ({ default: undefined, sand: "#f3eadc", blue: "#eaf2fb", plain: "#ffffff", lavender: "linear-gradient(135deg,#eee8ff,#dcd2f5)", mint: "linear-gradient(135deg,#e5f5ec,#ccebdc)", rose: "linear-gradient(135deg,#fff0f1,#f5d9df)", ocean: "linear-gradient(135deg,#dceff5,#b9dce8)", forest: "linear-gradient(135deg,#e5eee4,#c7d9c5)", midnight: "linear-gradient(135deg,#28334b,#151d30)", sunset: "linear-gradient(135deg,#ffe0c2,#f3b6a4)", paper: "repeating-linear-gradient(0deg,#f7f4ec,#f7f4ec 13px,#eee9de 14px)" } as Record<string, string | undefined>)[settingsPreferences?.chat?.wallpaper || "default"], fontSize: settingsPreferences?.chat?.fontSize === "small" ? "13px" : settingsPreferences?.chat?.fontSize === "large" ? "17px" : "15px" }}>
                {olderAvailable && <button className="chat-load-older" onClick={loadOlderMessages}>Load earlier messages</button>}
                {loadingMessages ? <div className="chat-thread-empty">Loading messages...</div> : messages.length ? messages.filter((message, index) => !message.attachment_batch_id || messages.findIndex(item => item.attachment_batch_id === message.attachment_batch_id) === index).map((message, messageIndex) => {
                  const own = message.sender_id === user.id;
                  const batchItems = message.attachment_batch_id ? messages.filter(item => item.attachment_batch_id === message.attachment_batch_id).sort((a, b) => a.created_at.localeCompare(b.created_at)) : [message];
                  return <article id={"chat-message-" + message.id} key={message.id} onContextMenu={event => { event.preventDefault(); if (message.attachment_name?.startsWith("sticker:")) setStickerMessageMenu(message.id); else { setReactionMenuMessageId(message.id); setEmojiPickerMessageId(null); } }} onTouchStart={event => { replyTouchStartRef.current = { x: event.changedTouches[0]?.clientX || 0, y: event.changedTouches[0]?.clientY || 0 }; if (message.attachment_name?.startsWith("sticker:")) beginStickerLongPress(message); else beginMessageLongPress(message); }} onTouchEnd={event => { cancelStickerLongPress(); const start = replyTouchStartRef.current; replyTouchStartRef.current = null; const touch = event.changedTouches[0]; if (start && touch && touch.clientX - start.x > 58 && Math.abs(touch.clientY - start.y) < 55) { setReplyTo({ message_id: message.id, sender_id: message.sender_id, sender_name: message.sender_id === user.id ? "You" : activePartner?.display_name || "Contact", body: message.body || "", attachment_name: message.attachment_name, attachment_mime_type: message.attachment_mime_type }); setStickerMessageMenu(null); setReactionMenuMessageId(null); setEmojiPickerMessageId(null); } }} onTouchCancel={cancelStickerLongPress} onTouchMove={cancelStickerLongPress} onMouseLeave={cancelStickerLongPress} onClick={() => { if (reactionMenuMessageId && reactionMenuMessageId !== message.id) setReactionMenuMessageId(null); }} className={"chat-message " + (own ? "mine" : "theirs") + (messageIndex === 0 ? " first-chat-message" : "") + (message.body && !message.attachment_url && !message.attachment_name && isEmojiOnlyMessage(message.body) ? " chat-emoji-only-message" : "")}>
                    <div className={"chat-message-bubble" + (isMissedCallMessage(message) ? " chat-call-event-bubble" : "")}>{message.reply_to && <button type="button" className={"chat-reply-quote"+(message.reply_to.status_id?" chat-status-reply-quote":"")} onClick={() => { if(message.reply_to?.status_id) return; document.getElementById("chat-message-" + message.reply_to?.message_id)?.scrollIntoView({ behavior: "smooth", block: "center" }); }}><b>{message.reply_to.status_id ? "Status · "+message.reply_to.sender_name : message.reply_to.sender_name}</b><span>{message.reply_to.status_title || message.reply_to.body || (message.reply_to.attachment_name?.startsWith("sticker:") ? "Sticker" : message.reply_to.attachment_mime_type?.startsWith("audio/") ? "Voice message" : message.reply_to.attachment_mime_type?.startsWith("image/") ? "Photo" : message.reply_to.attachment_mime_type?.startsWith("video/") ? "Video" : message.reply_to.attachment_name || "Attachment")}</span>{message.reply_to.status_id && <small>{message.reply_to.status_preview}</small>}</button>}{isMissedCallMessage(message) ? <div className="chat-call-event-content"><span className="chat-call-event-icon">{message.attachment_name === "call:missed:video" || message.body === "Missed video call" ? <Video size={19} /> : <Phone size={19} />}</span><b>{message.body}</b></div> : message.body && !message.attachment_name?.startsWith("sticker:") && <p>{renderMessageBody(message.body)}</p>}{message.attachment_batch_id && batchItems.length > 1 ? (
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
                        {message.attachment_url && message.attachment_mime_type?.startsWith("image/") && (settingsPreferences?.chat?.autoDownload !== false || message.attachment_name?.startsWith("sticker:")) ? (
                          <a className={message.attachment_name?.startsWith("sticker:") ? "chat-sticker-message" : "chat-attachment-preview"} href={message.attachment_url} target="_blank" rel="noopener noreferrer">
                            <img src={message.attachment_url} alt={message.attachment_name || "Chat image"} loading="lazy" />
                          </a>
                        ) : null}
                        {message.attachment_url && message.attachment_mime_type?.startsWith("image/") && settingsPreferences?.chat?.autoDownload === false && !message.attachment_name?.startsWith("sticker:") ? <a className="chat-attachment-file" href={message.attachment_url} target="_blank" rel="noopener noreferrer"><Download size={15} /> Load image</a> : null}
                        {message.attachment_url && message.attachment_mime_type?.startsWith("video/") && (settingsPreferences?.chat?.autoDownload !== false || message.attachment_name?.startsWith("sticker:")) ? (
                          <video className={message.attachment_name?.startsWith("sticker:") ? "chat-sticker-video" : "chat-attachment-video"} controls={!message.attachment_name?.startsWith("sticker:")} autoPlay={message.attachment_name?.startsWith("sticker:")} muted={message.attachment_name?.startsWith("sticker:")} loop={message.attachment_name?.startsWith("sticker:")} playsInline preload="metadata" src={message.attachment_url} />
                        ) : null}
                        {message.attachment_url && message.attachment_mime_type?.startsWith("video/") && settingsPreferences?.chat?.autoDownload === false && !message.attachment_name?.startsWith("sticker:") ? <a className="chat-attachment-file" href={message.attachment_url} target="_blank" rel="noopener noreferrer"><Download size={15} /> Load video</a> : null}
                        {message.attachment_url && message.attachment_mime_type?.startsWith("audio/") && settingsPreferences?.chat?.autoDownload !== false ? (
                          <audio className="chat-attachment-audio" controls preload="none" src={message.attachment_url} />
                        ) : null}
                        {message.attachment_url && message.attachment_mime_type?.startsWith("audio/") && settingsPreferences?.chat?.autoDownload === false ? <a className="chat-attachment-file" href={message.attachment_url} target="_blank" rel="noopener noreferrer"><Download size={15} /> Load audio</a> : null}
                        {message.attachment_url && !message.attachment_mime_type?.startsWith("image/") && !message.attachment_mime_type?.startsWith("video/") && !message.attachment_mime_type?.startsWith("audio/") ? (
                          <a className="chat-attachment-file" href={message.attachment_url} target="_blank" rel="noopener noreferrer"><Download size={15} /> {message.attachment_name || "Download file"}</a>
                        ) : null}
                        {message.attachment_name && !message.attachment_name.startsWith("call:missed:") ? (
                          <small className="chat-attachment-size">{(message.attachment_size || 0) >= 1048576 ? ((message.attachment_size || 0) / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round((message.attachment_size || 0) / 1024)) + " KB"}</small>
                        ) : null}
                      </div>
                    )}<footer><time>{timeLabel(message.created_at)}</time><span>{own ? <CheckCheck size={12} /> : null}</span></footer></div>
                    {(() => { const grouped = messageReactions.filter(item => item.message_id === message.id).reduce((groups, item) => { const group = groups.find(entry => entry.emoji === item.emoji); if (group) { group.count += 1; group.mine = group.mine || item.user_id === user.id; } else groups.push({ emoji: item.emoji, count: 1, mine: item.user_id === user.id }); return groups; }, [] as Array<{ emoji: string; count: number; mine: boolean }>); return grouped.length ? <div className="chat-message-reactions">{grouped.map(group => <button type="button" key={group.emoji} className={group.mine ? "active" : ""} onClick={() => void setMessageReaction(message, group.emoji)} title={group.count + " reactions"}>{group.emoji}<small>{group.count}</small></button>)}</div> : null; })()}
                    {reactionMenuMessageId === message.id && <div className="chat-reaction-toolbar" onClick={event => event.stopPropagation()}>{["👍","❤️","😂","😮","😢","🙏","👏"].map(emoji => <button type="button" key={emoji} onClick={() => void setMessageReaction(message, emoji)}>{emoji}</button>)}<button type="button" className="chat-reaction-more" onClick={() => { setEmojiPickerMessageId(message.id); setEmojiSearch(""); }} aria-label="More emojis"><Plus size={18}/></button>{message.body && !message.attachment_name?.startsWith("sticker:") && <button type="button" className="chat-reaction-copy" onClick={() => void copyMessageText(message)} title="Copy message text"><span><Copy size={14}/></span><small>Copy</small></button>}{message.attachment_name?.startsWith("sticker:") && <button type="button" className="chat-reaction-save" onClick={() => void saveReceivedSticker(message)} title="Save sticker"><Download size={14}/></button>}<button type="button" className="chat-reaction-close" onClick={() => setReactionMenuMessageId(null)} aria-label="Close reactions"><X size={14}/></button>{emojiPickerMessageId === message.id && <div className="chat-emoji-picker" onClick={event => event.stopPropagation()}><div className="chat-emoji-picker-head"><b>All emojis</b><button type="button" onClick={() => setEmojiPickerMessageId(null)}><X size={15}/></button></div><input value={emojiSearch} onChange={event => setEmojiSearch(event.target.value)} placeholder="Search emojis or paste one" /><div className="chat-emoji-grid">{REACTION_EMOJIS.filter((emoji, index, list) => list.indexOf(emoji) === index && (!emojiSearch || emoji.includes(emojiSearch))).map(emoji => <button type="button" key={emoji} onClick={() => void setMessageReaction(message, emoji)}>{emoji}</button>)}</div></div>}</div>}
                    <div className="chat-message-actions"><button onClick={() => deleteMessage(message, false)} title="Delete for me"><Trash2 size={12} /> For me</button>{own && <button onClick={() => deleteMessage(message, true)} title="Delete for everyone"><X size={12} /> For everyone</button>}</div>
                  </article>;
                }) : <div className="chat-thread-empty"><MessageCircle size={24} /><b>No messages yet</b><span>Send a message to begin this conversation.</span></div>}
                <div ref={latestMessageRef} className="chat-latest-message-anchor" />
              </div>
              <form className="chat-composer" onSubmit={sendMessage}>
                {replyTo && <div className={"chat-reply-composer"+(replyTo.status_id?" chat-status-reply-composer":"")}><div><b>{replyTo.status_id ? "Replying to "+replyTo.sender_name+"'s status" : "Replying to "+replyTo.sender_name}</b><span>{replyTo.status_title || replyTo.body || (replyTo.attachment_name?.startsWith("sticker:") ? "Sticker" : replyTo.attachment_mime_type?.startsWith("audio/") ? "Voice message" : replyTo.attachment_mime_type?.startsWith("image/") ? "Photo" : replyTo.attachment_mime_type?.startsWith("video/") ? "Video" : replyTo.attachment_name || "Attachment")}</span>{replyTo.status_id && <small>{replyTo.status_preview}</small>}</div><button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply"><X size={15}/></button></div>}
                <div className="chat-composer-controls"><button type="button" className="chat-sticker-button" title="Stickers" aria-label="Open stickers" onClick={() => { const next = !stickerPickerOpen; setStickerPickerOpen(next); if (next) void loadStickerLibrary(); }}><SmilePlus size={18} /></button><label className="chat-attachment-button" title="Attach image, video or file"><Paperclip size={17} /><input type="file" multiple accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.zip" onChange={event => { const picked = Array.from(event.target.files || []); setSelectedFiles(picked); setSelectedFile(picked[0] || null); event.currentTarget.value = ""; }} /></label>
                <textarea style={{ fontSize: settingsPreferences?.chat?.fontSize === "small" ? "13px" : settingsPreferences?.chat?.fontSize === "large" ? "17px" : "15px" }} value={draft} onChange={event => setDraft(event.target.value)} maxLength={4000} rows={1} placeholder={isRecordingAudio ? "Recording voice message..." : "Write a message..."} disabled={isRecordingAudio} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && settingsPreferences?.chat?.enterToSend !== false) { event.preventDefault(); if (draft.trim() || selectedFile || selectedFiles.length) void sendMessage(event as any); } }} />
                <button type="button" className={"chat-record-button" + (isRecordingAudio ? " recording" : "")} onClick={isRecordingAudio ? stopAudioRecording : startAudioRecording} disabled={sending || (!isRecordingAudio && !!selectedFile)} aria-label={isRecordingAudio ? "Stop recording" : "Record voice message"} title={isRecordingAudio ? "Stop recording" : "Record voice message"}>{isRecordingAudio ? <Square size={15} /> : <Mic size={17} />}</button>
                <button type="submit" disabled={(!draft.trim() && !selectedFile) || sending || isRecordingAudio} aria-label="Send message"><Send size={17} /></button></div>
              </form>

              {stickerPickerOpen && <section className="chat-sticker-picker"><div className="chat-sticker-picker-head"><b>Stickers</b><button type="button" onClick={() => { setStickerEditorOpen(true); setStickerPickerOpen(false); }}><ImagePlus size={15} /> Create</button><button type="button" aria-label="Close stickers" onClick={() => setStickerPickerOpen(false)}><X size={16} /></button></div><div className="chat-sticker-tabs"><button type="button" className={stickerTab === "built-in" ? "active" : ""} onClick={() => setStickerTab("built-in")}>Built-in</button><button type="button" className={stickerTab === "mine" ? "active" : ""} onClick={() => setStickerTab("mine")}>My stickers</button><button type="button" className="chat-sticker-create-tab" onClick={() => { setStickerEditorOpen(true); setStickerPickerOpen(false); }}><ImagePlus size={14}/> Create</button></div><input className="chat-sticker-search" value={stickerSearch} onChange={event => setStickerSearch(event.target.value)} placeholder={stickerTab === "built-in" ? "Search built-in stickers" : "Search your stickers"} />{stickerTab === "built-in" ? <><div className="chat-sticker-categories">{["All","Funny","Cute","Happy","Celebration","Love","Sad","Angry","Surprised","Sleepy","Food","Nature"].map(category => <button type="button" key={category} className={builtInCategory === category ? "active" : ""} onClick={() => setBuiltInCategory(category)}>{category}</button>)}</div><div className="chat-sticker-grid chat-sticker-built-in-grid">{BUILT_IN_STICKERS.filter(sticker => (builtInCategory === "All" || sticker.category === builtInCategory) && (sticker.name + " " + sticker.words + " " + sticker.category).toLowerCase().includes(stickerSearch.toLowerCase())).map(sticker => <button type="button" key={sticker.id} className="chat-sticker-choice chat-sticker-built-in-choice" onClick={() => void sendBuiltInSticker(sticker)} disabled={sending} title={sticker.name}><img src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(builtInStickerSvg(sticker))} alt={sticker.name}/></button>)}</div></> : <div className="chat-sticker-grid">{stickerLibrary.filter(sticker => (sticker.sticker_name || "").toLowerCase().includes(stickerSearch.toLowerCase())).map(sticker => <div className="chat-sticker-pack-item" key={sticker.id}><button type="button" className="chat-sticker-choice" onClick={() => void sendSticker(sticker)} disabled={sending} title={sticker.sticker_name}>{sticker.media_type === "video" ? <video src={sticker.url} muted autoPlay loop playsInline /> : <img src={sticker.url} alt={sticker.sticker_name} loading="lazy" />}</button><button type="button" className="chat-sticker-delete" onClick={() => void deleteSavedSticker(sticker)} title="Permanently delete sticker" aria-label={"Delete " + sticker.sticker_name}><Trash2 size={13}/></button></div>)}{!stickerLibrary.length && <span className="chat-sticker-empty">Your sticker collection is empty. Create or import your first sticker.</span>}</div>}</section>}
              {stickerEditorOpen && <div className="chat-sticker-editor-backdrop"><section className="chat-sticker-editor chat-sticker-editor-whatsapp" onPaste={event => { const item = Array.from(event.clipboardData.items).find(entry => entry.type.startsWith("image/")); if (item) { const file = item.getAsFile(); if (file) { event.preventDefault(); importStickerFile(file); } } }} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); importStickerFile(event.dataTransfer.files?.[0]); }}>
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
<button type="button" className="chat-sticker-save" disabled={!stickerSourceFile || savingSticker} onClick={()=>void createSticker()}>{savingSticker?"Saving...":"Save sticker"}</button>
</section></div>}
              {stickerMessageMenu && <div className="chat-sticker-context-backdrop" onClick={() => setStickerMessageMenu(null)}><div className="chat-sticker-context" onClick={event => event.stopPropagation()}><div className="chat-sticker-context-title"><b>React to sticker</b><span>Choose a quick reaction</span></div><div className="chat-sticker-context-reactions">{["👍","❤️","😂","😮","😢","🔥"].map(emoji => <button type="button" key={emoji} onClick={() => { const item = messages.find(entry => entry.id === stickerMessageMenu); if (item) void setMessageReaction(item, emoji); }}>{emoji}</button>)}<button type="button" className="chat-sticker-context-more" onClick={() => { const messageId = stickerMessageMenu; setStickerMessageMenu(null); setReactionMenuMessageId(messageId); setEmojiPickerMessageId(messageId); setEmojiSearch(""); }}><Plus size={17}/> More</button></div><button type="button" onClick={() => { const item = messages.find(entry => entry.id === stickerMessageMenu); if (item) { setReplyTo({ message_id: item.id, sender_id: item.sender_id, sender_name: item.sender_id === user.id ? "You" : activePartner?.display_name || "Contact", body: item.body || "", attachment_name: item.attachment_name, attachment_mime_type: item.attachment_mime_type }); setStickerMessageMenu(null); } }}><MessageCircle size={16}/> Reply</button><button type="button" onClick={() => { const item = messages.find(entry => entry.id === stickerMessageMenu); if (item) void saveReceivedSticker(item); }}><Check size={16}/> Add to my sticker pack</button><button type="button" onClick={() => setStickerMessageMenu(null)}><X size={16}/> Cancel</button></div></div>}
              {(selectedFiles.length ? selectedFiles : selectedFile ? [selectedFile] : []).length > 0 && <div className="chat-selected-attachments">{(selectedFiles.length ? selectedFiles : selectedFile ? [selectedFile] : []).map((item, index) => <div className="chat-selected-attachment" key={index}><span><Paperclip size={13} /> {item.name}</span><button type="button" onClick={() => { const next = (selectedFiles.length ? selectedFiles : selectedFile ? [selectedFile] : []).filter((_, itemIndex) => itemIndex !== index); setSelectedFiles(next); setSelectedFile(next[0] || null); }}><X size={13} /></button></div>)}</div>}
              {uploadingAttachment && <div className="chat-composer-hint">Uploading attachment...</div>}
            </>
          )}
        </main>
      </div>
      {notificationPanelOpen && <div className="chat-notification-panel"><div className="chat-notification-panel-head"><b>Notifications</b><button onClick={() => setNotificationPanelOpen(false)}><X size={14} /></button></div>{notifications.length ? notifications.map(item => <button key={item.conversationId} className="chat-notification-row" onClick={() => void openNotification(item)}><span className="chat-avatar chat-profile-trigger" onClick={event => { event.stopPropagation(); onOpenProfile?.(item.partner); }}>{item.partner.avatar_path ? <img src={avatarUrl(item.partner.avatar_path)} alt="" loading="lazy" decoding="async" /> : <UserRound size={18} />}</span><span><b>{item.partner.display_name}</b><small className="lumen-username">@{item.partner.username}</small><small>{item.message.body}</small></span><em>{item.count}</em></button>) : <div className="chat-empty-small">You're all caught up.</div>}</div>}
      {popupQueue.length > 0 && <div className="chat-notification-overlay"><div className="chat-notification-glass"><div className="chat-notification-top"><span><Bell size={16} /> NEW MESSAGE</span><button onClick={dismissNotification}><X size={16} /></button></div><b>{popupQueue[0].partner.display_name}</b><small className="lumen-username">@{popupQueue[0].partner.username}</small><p>{popupQueue[0].message.body}</p><button className="chat-notification-open" onClick={() => void openNotification(popupQueue[0])}>Open conversation</button></div></div>}
      {pendingHistoryDeleteId && <div className="chat-history-delete-backdrop" onClick={() => setPendingHistoryDeleteId(null)}><section className="chat-history-delete-card" role="dialog" aria-modal="true" aria-labelledby="chat-history-delete-title" onClick={event => event.stopPropagation()}><div className="chat-history-delete-camera"><span><Camera size={38} strokeWidth={1.8}/></span><i/><i/></div><div className="chat-history-delete-brand">LUMEN PLAY</div><h2 id="chat-history-delete-title">Remove this conversation?</h2><p>This conversation will be removed from your Chat history. The other person’s copy and messages will remain.</p><div className="chat-history-delete-actions"><button type="button" className="chat-history-delete-cancel" onClick={() => setPendingHistoryDeleteId(null)}>Keep conversation</button><button type="button" className="chat-history-delete-confirm" onClick={() => void permanentlyDeleteHistory(pendingHistoryDeleteId)}>Remove conversation</button></div></section></div>}
      {notice && <div className="chat-notice"><span>{notice}</span><button onClick={() => setNotice("")}><X size={14} /></button></div>}
      {groupToast && <div className="chat-group-toast"><span><Users size={15} /> {groupToast}</span><button type="button" onClick={() => { setShowGroupChats(true); setGroupToast(""); }}>Open group</button><button type="button" onClick={() => { setGroupToast(""); setGroupToastGroupId(null); }} aria-label="Dismiss"><X size={14} /></button></div>}
      {callMessage && <div className="chat-call-notice"><span>{callMessage}</span><button onClick={() => setCallMessage("")}><X size={14} /></button></div>}
      {callState !== "idle" && (
        <div className="chat-call-overlay">
          <div className="chat-call-card">
            <div className="chat-call-top"><span className="chat-call-pulse" /><b>{callState === "incoming" ? "Incoming call" : callState === "outgoing" ? "Calling..." : callState === "active" ? "Connected" : "Connecting..."}</b><button onClick={hangUp}><X size={17} /></button></div>
            {callMediaType === "video" && <div className="chat-call-videos"><video ref={remoteVideoRef} autoPlay playsInline /><video ref={localVideoRef} autoPlay muted playsInline /></div>}
            {callMediaType === "audio" && <div className="chat-call-audio"><AudioLines size={42} /><b>{activePartner?.display_name || incomingCall?.from || "Lumen Play user"}</b><span>Audio call · peer-to-peer</span></div>}
            <audio ref={remoteAudioRef} autoPlay />
            <div className="chat-call-controls">
              {callState === "incoming" ? <><button className="accept" onClick={acceptCall}><Phone size={17} /> Accept</button><button className="decline" onClick={declineCall}><PhoneOff size={17} /> Decline</button></> : <button className="decline" onClick={hangUp}><PhoneOff size={17} /> End call</button>}
            </div>
            <p className="chat-call-data">Calls connect directly between devices where the network allows it. Video is capped to a low-data quality when Data saver is on.</p>
          </div>
        </div>
      )}
    </section>
  );
}

