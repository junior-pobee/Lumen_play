import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Briefcase, Cpu, ExternalLink, Globe2, Newspaper, RefreshCw, Search, X } from "lucide-react";
import { supabase } from "./supabaseClient";
import "./NewsPanel.css";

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

function NewsPanel() {
  const [category, setCategory] = useState<NewsCategory>("latest");
  const [days, setDays] = useState<7 | 30>(30);
  const [searchInput, setSearchInput] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadNews = useCallback(async (force = false) => {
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
      setError(message.toLowerCase().includes("jwt") || message.includes("401") ? "Sign in to your Lumen Play account to access Lumen News." : message);
      setArticles([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [category, days, submittedSearch]);

  useEffect(() => {
    void loadNews();
  }, [loadNews]);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const term = searchInput.trim().slice(0, 100);
    setSearchInput(term);
    setSubmittedSearch(term);
  };

  const clearSearch = () => {
    setSearchInput("");
    setSubmittedSearch("");
  };

  const visibleArticles = useMemo(() => [...articles].sort((a, b) => new Date(b.published).getTime() - new Date(a.published).getTime()), [articles]);

  return (
    <section className="lumen-news-page">
      <div className="lumen-news-heading">
        <div>
          <div className="lumen-news-eyebrow"><span /> LUMEN PLAY / NEWS</div>
          <h1>Stay informed.</h1>
          <p>Recent stories from technology, business and around the world.</p>
        </div>
        <button className="lumen-news-refresh" type="button" onClick={() => void loadNews(true)} disabled={loading || refreshing}>
          <RefreshCw size={16} className={refreshing ? "lumen-news-spinning" : ""} />
          Refresh
        </button>
      </div>

      <form className="lumen-news-search" onSubmit={handleSearch}>
        <Search size={18} />
        <input
          type="search"
          value={searchInput}
          onChange={event => setSearchInput(event.target.value)}
          placeholder="Search a topic, person, company or event..."
          aria-label="Search news"
          maxLength={100}
        />
        {searchInput && <button className="lumen-news-clear" type="button" onClick={clearSearch} aria-label="Clear search"><X size={17} /></button>}
        <button className="lumen-news-search-submit" type="submit" disabled={searchInput.trim().length < 2 || loading || refreshing}>Search</button>
      </form>

      <div className="lumen-news-toolbar">
        <div className="lumen-news-tabs" role="tablist" aria-label="News categories">
          {categories.map(item => {
            const Icon = item.icon;
            return (
              <button key={item.id} type="button" role="tab" aria-selected={category === item.id} className={category === item.id ? "active" : ""} onClick={() => setCategory(item.id)}>
                <Icon size={15} />
                {item.label}
              </button>
            );
          })}
        </div>
        <label className="lumen-news-range">
          <span>Time range</span>
          <select value={days} onChange={event => setDays(Number(event.target.value) as 7 | 30)}>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
          </select>
        </label>
      </div>

      <div className="lumen-news-status">
        <span>{visibleArticles.length} {visibleArticles.length === 1 ? "story" : "stories"}{submittedSearch ? " for “" + submittedSearch + "”" : ""}</span>
        <span>{lastUpdated ? "Updated " + lastUpdated.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "Live news feed"}</span>
      </div>

      {loading ? (
        <div className="lumen-news-state"><span className="lumen-news-loader" /><p>{submittedSearch ? "Searching recent stories…" : "Loading recent stories…"}</p></div>
      ) : error ? (
        <div className="lumen-news-state lumen-news-error"><div className="lumen-news-state-icon"><Newspaper size={22} /></div><h2>{submittedSearch ? "Search is temporarily unavailable" : "News is temporarily unavailable"}</h2><p>{error}</p><button type="button" onClick={() => void loadNews(true)}>Try again</button></div>
      ) : !visibleArticles.length ? (
        <div className="lumen-news-state"><div className="lumen-news-state-icon"><Newspaper size={22} /></div><h2>{submittedSearch ? "No matching stories found" : "No recent stories found"}</h2><p>{submittedSearch ? "Try a different search phrase or expand the time range." : "There are no matching articles in this time range right now. Try another category or time range."}</p></div>
      ) : (
        <div className="lumen-news-grid">
          {visibleArticles.map(article => (
            <article className="lumen-news-card" key={article.id || article.url}>
              {article.image ? <a className="lumen-news-image" href={article.url} target="_blank" rel="noopener noreferrer"><img src={article.image} alt="" loading="lazy" /></a> : <div className="lumen-news-image lumen-news-image-empty"><Newspaper size={28} /></div>}
              <div className="lumen-news-card-content">
                <div className="lumen-news-card-meta"><span>{article.source || "News source"}</span><time dateTime={article.published}>{formatPublished(article.published)}</time></div>
                <h2><a href={article.url} target="_blank" rel="noopener noreferrer">{article.title}</a></h2>
                {article.description && <p>{article.description}</p>}
                <a className="lumen-news-read" href={article.url} target="_blank" rel="noopener noreferrer">Read original story <ExternalLink size={14} /></a>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default NewsPanel;
