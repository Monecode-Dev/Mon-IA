import { useMemo, useState } from "react";
import { ExternalLink, Gamepad2, MessageCircle, Search, Sparkles, Star } from "lucide-react";
import { STATUS_LABEL, useGames } from "../lib/games";
import type { Game } from "../lib/types";

const MOODS: [string, string][] = [
  ["⚡ Algo rápido", "algo rápido para jugar unos minutos"],
  ["👫 Con amigos", "algo para jugar con amigos"],
  ["🧠 Un reto", "algo que sea un buen reto"],
  ["😌 Relajado", "algo tranquilo y relajado"],
  ["🎲 Sorpréndeme", "lo que tú elijas, sorpréndeme"]
];

interface Props { signedIn: boolean; onAsk: (prompt: string) => void; onLogin: () => void }

export default function GamesView({ signedIn, onAsk, onLogin }: Props) {
  const { games, loading, error } = useGames();
  const [q, setQ] = useState("");
  const [genre, setGenre] = useState("");
  const genres = useMemo(() => [...new Set(games.flatMap(g => g.genres))].sort((a, b) => a.localeCompare(b, "es")), [games]);
  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return games.filter(g => (!genre || g.genres.includes(genre))
      && (!term || [g.title, g.tagline, g.description, ...g.genres, ...g.platforms].join(" ").toLowerCase().includes(term)));
  }, [games, q, genre]);
  const ask = (prompt: string) => (signedIn ? onAsk(prompt) : onLogin());

  return <section className="content-view">
    <h1>Juegos del clan</h1>
    <p className="muted">Los juegos creados por Clan Peluche x Codemon Studios. ¿No sabes cuál elegir? Mon IA te recomienda uno.</p>

    <div className="panel recommend">
      <div className="row between" style={{ marginTop: 0 }}>
        <h3><Sparkles size={15}/> ¿Qué te apetece jugar?</h3>
        {!signedIn && <small className="muted">Inicia sesión para que Mon te recomiende</small>}
      </div>
      <div className="chips">{MOODS.map(([label, want]) =>
        <button key={label} className="chip" disabled={!games.length} onClick={() => ask(`Recomiéndame uno de los juegos del clan: quiero ${want}.`)}>{label}</button>)}
      </div>
    </div>

    {games.length > 0 && <div className="row games-filter">
      <div className="search"><Search size={14}/><input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar juego, género o plataforma" aria-label="Buscar juegos"/></div>
      {genres.length > 1 && <div className="chips">
        <button className={genre ? "chip" : "chip on"} onClick={() => setGenre("")}>Todos</button>
        {genres.map(x => <button key={x} className={genre === x ? "chip on" : "chip"} onClick={() => setGenre(genre === x ? "" : x)}>{x}</button>)}
      </div>}
    </div>}

    {error && <div className="error">{error}</div>}
    {loading ? <div className="games-grid">{[0, 1, 2].map(i => <div key={i} className="game-card skeleton"/>)}</div>
      : !games.length ? <div className="empty-state"><Gamepad2 size={34}/><h2>No hay juegos publicados</h2><p>Vuelve a revisar más tarde.</p></div>
      : !shown.length ? <p className="muted">Ningún juego coincide con tu búsqueda.</p>
      : <div className="games-grid">{shown.map(g => <GameCard key={g.id} g={g} onAsk={() => ask(`Cuéntame sobre el juego «${g.title}»: de qué trata, para quién es y cómo empiezo a jugar.`)}/>)}</div>}
  </section>;
}

function GameCard({ g, onAsk }: { g: Game; onAsk: () => void }) {
  return <article className="game-card">
    <div className="cover">{g.coverUrl ? <img src={g.coverUrl} alt="" loading="lazy" referrerPolicy="no-referrer"/> : <Gamepad2 size={34}/>}
      <div className="cover-badges">{g.featured && <span className="pill star"><Star size={11}/> Destacado</span>}
        {g.status !== "released" && <span className="pill">{STATUS_LABEL[g.status]}</span>}</div></div>
    <div className="game-body">
      <h2>{g.title}</h2>
      {g.tagline && <p className="tagline">{g.tagline}</p>}
      {g.description && <p className="desc">{g.description}</p>}
      <div className="meta">{[...g.genres, ...g.platforms].map(t => <span key={t} className="tag">{t}</span>)}</div>
      {(g.players || g.duration || g.ageRating) && <small className="muted">{[g.players && `👥 ${g.players}`, g.duration && `⏱ ${g.duration}`, g.ageRating && `Edad: ${g.ageRating}`].filter(Boolean).join(" · ")}</small>}
      <div className="row">
        {g.playUrl && <a className="btn primary small" href={g.playUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={13}/> Jugar</a>}
        <button className="secondary small" onClick={onAsk}><MessageCircle size={13}/> Pregúntale a Mon</button>
      </div>
    </div>
  </article>;
}
