import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Briefcase, Cpu, ExternalLink, Globe2, Newspaper, Play, RefreshCw, Search, X, Youtube } from "lucide-react";
import { supabase } from "./supabaseClient";
import "./NewsPanel.css";
import OfflineNotice from "./OfflineNotice";

type NewsCategory = "latest" | "technology" | "business" | "general";
type NewsArticle = {
  id: string;
  title: string;
  description: string;
  url: string;
  image: string | null;
  author: string | null;
  source: string;
  category: string[];
  published: string;
};
type NewsVideo = {
  id: string;
  title: string;
  channel: string;
  thumbnail: string;
  published: string;
  description: string;
};

const YOUTUBE_API_KEY = import.meta.env.VITE_YOUTUBE_API_KEY || "";
const categories: { id: NewsCategory; label: string; icon: typeof Newspaper }[] = [
  { id: "latest", label: "Latest", icon: Newspaper },
  { id: "technology", label: "Technology", icon: Cpu },
  { id: "business", label: "Business", icon: Briefcase },
  { id: "general", label: "General", icon: Globe2 }
];

function formatPublished(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Publication time unavailable";
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const days = Math.floor((startToday.getTime() - startDate.getTime()) / 86400000);
  if (days <= 0) return "Today · " + date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (days === 1) return "Yesterday · " + date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (days < 7) return days + " days ago";
  return date.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
}

function readNewsCache<T>(key: string): T | null {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) as T : null;
  } catch {
    return null;
  }
}

function newsCacheKey(category: NewsCategory, days: 7 | 30, search: string) {
  return "lumen-play-news-v1:" + category + ":" + days + ":" + encodeURIComponent(search);
}

function NewsPanel({ onSwitchYouTube }: { onSwitchYouTube: () => void }) {
  const [category, setCategory] = useState<NewsCategory>("latest");
  const [days, setDays] = useState<7 | 30>(30);
  const [searchInput, setSearchInput] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [newsView, setNewsView] = useState<"articles" | "videos">("articles");
  const [selectedArticle, setSelectedArticle] = useState<NewsArticle | null>(null);
  const [videos, setVideos] = useState<NewsVideo[]>([]);
  const [selectedVideo, setSelectedVideo] = useState<NewsVideo | null>(null);
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoError, setVideoError] = useState("");
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);

  const loadNews = useCallback(async (force = false) => {
    if (!navigator.onLine) { setArticles([]); setLoading(false); setRefreshing(false); setError("Connect to the internet to load Lumen News."); return; }
    setError("");
    if (force) setRefreshing(true);
    else setLoading(true);
    try {
      const { data, error: functionError } = await supabase.functions.invoke("lumen-news", {
        body: { category, days, search: submittedSearch, refresh: force }
      });
      if (functionError) throw functionError;
      if (!data || !Array.isArray(data.news)) throw new Error(data?.error || "The news service returned an unexpected response.");
      setArticles(data.news);
      setLastUpdated(new Date());
    } catch (err) {
      const message = err instanceof Error ? err.message : "News could not be loaded.";
      setArticles([]);
      setError(message.toLowerCase().includes("jwt") || message.includes("401") ? "Sign in to your Lumen Play account to access Lumen News." : "Connect to the internet to load Lumen News.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [category, days, submittedSearch]);

  useEffect(() => {
    const offline = () => { setIsOnline(false); setArticles([]); setVideos([]); setSelectedArticle(null); setSelectedVideo(null); setLoading(false); setVideoLoading(false); };
    const online = () => { setIsOnline(true); void loadNews(); };
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    if (navigator.onLine) void loadNews();
    return () => { window.removeEventListener("offline", offline); window.removeEventListener("online", online); };
  }, [loadNews]);

  useEffect(() => {
    if (newsView !== "videos" || !navigator.onLine) { if (!navigator.onLine) { setVideos([]); setVideoError("Connect to the internet to load Video News."); setVideoLoading(false); } return; }
    if (!YOUTUBE_API_KEY) {
      setVideoError("Video News needs the existing YouTube Data API key in the deployment settings.");
      setVideos([]);
      return;
    }
    let active = true;
    setVideoLoading(true);
    setVideoError("");
    const params = new URLSearchParams({
      part: "snippet",
      type: "video",
      order: "date",
      regionCode: "GH",
      maxResults: "18",
      q: "Ghana Africa world news"
    });
    fetch("https://www.googleapis.com/youtube/v3/search?" + params.toString() + "&key=" + encodeURIComponent(YOUTUBE_API_KEY))
      .then(async response => {
        const data = await response.json();
        if (!response.ok || data.error) throw new Error(data.error?.message || "YouTube could not load Video News.");
        return data;
      })
      .then(data => {
        if (!active) return;
        const nextVideos = (data.items || []).filter((item: any) => item.id?.videoId).map((item: any) => ({
          id: item.id.videoId,
          title: item.snippet.title,
          channel: item.snippet.channelTitle,
          thumbnail: item.snippet.thumbnails?.high?.url || item.snippet.thumbnails?.medium?.url || "",
          published: item.snippet.publishedAt,
          description: item.snippet.description || ""
        }));
        setVideos(nextVideos);
      })
      .catch(() => {
        if (active) {
          setVideos([]);
          setVideoError("Connect to the internet to load Video News.");
        }
      })
      .finally(() => {
        if (active) setVideoLoading(false);
      });
    return () => { active = false; };
  }, [newsView]);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const term = searchInput.trim().slice(0, 100);
    setSearchInput(term);
    setSubmittedSearch(term);
    setSelectedArticle(null);
  };

  const clearSearch = () => {
    setSearchInput("");
    setSubmittedSearch("");
  };

  const chooseRegion = (region: string) => {
    setCategory("general");
    setSearchInput(region);
    setSubmittedSearch(region);
    setSelectedArticle(null);
    setNewsView("articles");
  };

  const visibleArticles = useMemo(() => [...articles].sort((a, b) => new Date(b.published).getTime() - new Date(a.published).getTime()), [articles]);

  return (
    <section className="lumen-news-page">
      <div className="lumen-news-heading">
        <div>
          <div className="lumen-news-eyebrow"><span /> LUMEN PLAY / NEWS</div>
          <h1>{selectedArticle ? "Article reader" : newsView === "videos" ? "Video News" : "Stay informed."}</h1>
          <p>{selectedArticle ? "Read the available story details and continue to the publisher for the full report." : newsView === "videos" ? "Recent news videos from YouTube publishers and broadcasters." : "Ghanaian, African and international stories in one place."}</p>
        </div>
        <div className="lumen-news-heading-actions">
          <button className="lumen-news-switch-youtube" type="button" onClick={onSwitchYouTube}><Youtube size={16} /> YouTube</button>
          {newsView === "articles" && !selectedArticle && <button className="lumen-news-refresh" type="button" onClick={() => void loadNews(true)} disabled={loading || refreshing}><RefreshCw size={16} className={refreshing ? "lumen-news-spinning" : ""} />Refresh</button>}
        </div>
      </div>

      {!isOnline ? <OfflineNotice detail="Lumen News and Video News need an internet connection. No news content is stored for offline browsing." /> : selectedArticle ? (
        <article className="lumen-article-reader">
          <button className="lumen-article-back" type="button" onClick={() => setSelectedArticle(null)}><ArrowLeft size={16} /> Back to articles</button>
          {selectedArticle.image && <img className="lumen-article-hero" src={selectedArticle.image} alt="" />}
          <div className="lumen-article-meta"><span>{selectedArticle.source || "News source"}</span><time dateTime={selectedArticle.published}>{formatPublished(selectedArticle.published)}</time></div>
          <h2>{selectedArticle.title}</h2>
          {selectedArticle.author && <p className="lumen-article-author">By {selectedArticle.author}</p>}
          <div className="lumen-article-body"><p>{selectedArticle.description || "The publisher has not supplied a story preview for this article."}</p></div>
          <div className="lumen-article-source-note"><Newspaper size={18} /><div><strong>Continue with the publisher</strong><p>The connected news source provides a short preview for this story. Open the original publisher to read the complete article.</p><a href={selectedArticle.url} target="_blank" rel="noopener noreferrer">Continue to original article <ExternalLink size={14} /></a></div></div>
        </article>
      ) : (
        <>
          <div className="lumen-news-view-switch" role="tablist" aria-label="News content">
            <button type="button" role="tab" aria-selected={newsView === "articles"} className={newsView === "articles" ? "active" : ""} onClick={() => { setNewsView("articles"); setSelectedVideo(null); }}> <Newspaper size={16} /> Articles</button>
            <button type="button" role="tab" aria-selected={newsView === "videos"} className={newsView === "videos" ? "active" : ""} onClick={() => { setNewsView("videos"); setSelectedVideo(null); }}><Play size={16} /> Videos</button>
          </div>

          {newsView === "articles" ? (
            <>
              <div className="lumen-news-region-nav">
                <button type="button" className={!submittedSearch ? "active" : ""} onClick={() => { setSearchInput(""); setSubmittedSearch(""); setCategory("latest"); }}>Latest</button>
                <button type="button" className={submittedSearch === "Ghana" ? "active" : ""} onClick={() => chooseRegion("Ghana")}>Ghana</button>
                <button type="button" className={submittedSearch === "Africa" ? "active" : ""} onClick={() => chooseRegion("Africa")}>Africa</button>
                <button type="button" className={submittedSearch === "World" ? "active" : ""} onClick={() => chooseRegion("World")}>World</button>
                <button type="button" className={category === "technology" ? "active" : ""} onClick={() => { setCategory("technology"); setSubmittedSearch(""); setSearchInput(""); }}>Technology</button>
                <button type="button" className={category === "business" ? "active" : ""} onClick={() => { setCategory("business"); setSubmittedSearch(""); setSearchInput(""); }}>Business</button>
              </div>
              <form className="lumen-news-search" onSubmit={handleSearch}>
                <Search size={18} />
                <input type="search" value={searchInput} onChange={event => setSearchInput(event.target.value)} placeholder="Search a topic, person, company or event..." aria-label="Search news" maxLength={100} />
                {searchInput && <button className="lumen-news-clear" type="button" onClick={clearSearch} aria-label="Clear search"><X size={17} /></button>}
                <button className="lumen-news-search-submit" type="submit" disabled={searchInput.trim().length < 2 || loading || refreshing}>Search</button>
              </form>
              <div className="lumen-news-toolbar">
                <div className="lumen-news-tabs" role="tablist" aria-label="News categories">
                  {categories.map(item => {
                    const Icon = item.icon;
                    return <button key={item.id} type="button" role="tab" aria-selected={category === item.id} className={category === item.id ? "active" : ""} onClick={() => setCategory(item.id)}><Icon size={15} />{item.label}</button>;
                  })}
                </div>
                <label className="lumen-news-range"><span>Time range</span><select value={days} onChange={event => setDays(Number(event.target.value) as 7 | 30)}><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option></select></label>
              </div>
              <div className="lumen-news-status"><span>{visibleArticles.length} {visibleArticles.length === 1 ? "story" : "stories"}{submittedSearch ? " for “" + submittedSearch + "”" : ""}</span><span>{lastUpdated ? "Updated " + lastUpdated.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "Live news feed"}</span></div>
              {loading ? <div className="lumen-news-state"><span className="lumen-news-loader" /><p>{submittedSearch ? "Searching recent stories…" : "Loading recent stories…"}</p></div> : error ? <div className="lumen-news-state lumen-news-error"><div className="lumen-news-state-icon"><Newspaper size={22} /></div><h2>{submittedSearch ? "Search is temporarily unavailable" : "News is temporarily unavailable"}</h2><p>{error}</p><button type="button" onClick={() => void loadNews(true)}>Try again</button></div> : !visibleArticles.length ? <div className="lumen-news-state"><div className="lumen-news-state-icon"><Newspaper size={22} /></div><h2>{submittedSearch ? "No matching stories found" : "No recent stories found"}</h2><p>{submittedSearch ? "Try a different search phrase or expand the time range." : "There are no matching articles in this time range right now. Try another category or time range."}</p></div> : (
                <div className="lumen-news-grid">
                  {visibleArticles.map(article => <article className="lumen-news-card" key={article.id || article.url}>
                    {article.image ? <button className="lumen-news-image" type="button" onClick={() => setSelectedArticle(article)}><img src={article.image} alt="" loading="lazy" /></button> : <button className="lumen-news-image lumen-news-image-empty" type="button" onClick={() => setSelectedArticle(article)}><Newspaper size={28} /></button>}
                    <div className="lumen-news-card-content">
                      <div className="lumen-news-card-meta"><span>{article.source || "News source"}</span><time dateTime={article.published}>{formatPublished(article.published)}</time></div>
                      <h2><button type="button" onClick={() => setSelectedArticle(article)}>{article.title}</button></h2>
                      {article.description && <p>{article.description}</p>}
                      <button className="lumen-news-read" type="button" onClick={() => setSelectedArticle(article)}>Read in Lumen <ArrowLeft size={14} /></button>
                    </div>
                  </article>)}
                </div>
              )}
            </>
          ) : selectedVideo ? (
            <div className="lumen-video-reader">
              <button className="lumen-article-back" type="button" onClick={() => setSelectedVideo(null)}><ArrowLeft size={16} /> Back to Video News</button>
              <div className="lumen-video-player"><iframe src={"https://www.youtube-nocookie.com/embed/" + encodeURIComponent(selectedVideo.id) + "?autoplay=1&rel=0"} title={selectedVideo.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen /></div>
              <h2>{selectedVideo.title}</h2><div className="lumen-video-meta"><span>{selectedVideo.channel}</span><time>{formatPublished(selectedVideo.published)}</time></div><p>{selectedVideo.description}</p>
            </div>
          ) : videoLoading ? <div className="lumen-news-state"><span className="lumen-news-loader" /><p>Loading recent news videos…</p></div> : videoError ? <div className="lumen-news-state lumen-news-error"><div className="lumen-news-state-icon"><Youtube size={22} /></div><h2>Video News is unavailable</h2><p>{videoError}</p></div> : !videos.length ? <div className="lumen-news-state"><h2>No recent news videos found</h2><p>Try again later as new publisher videos become available.</p></div> : (
            <div className="lumen-news-video-grid">{videos.map(video => <button className="lumen-news-video-card" key={video.id} type="button" onClick={() => setSelectedVideo(video)}>
              <span className="lumen-news-video-thumb"><img src={video.thumbnail} alt="" loading="lazy" /><span><Play size={23} fill="currentColor" /></span></span>
              <span className="lumen-news-video-copy"><strong>{video.title}</strong><span>{video.channel}</span><time>{formatPublished(video.published)}</time></span>
            </button>)}</div>
          )}
        </>
      )}
    </section>
  );
}

export default NewsPanel;
