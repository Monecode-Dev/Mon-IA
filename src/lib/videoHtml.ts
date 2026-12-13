// Une el kit de dibujo y el reproductor (texto plano) con un video de escenas.
import KIT from "./videoKit.js?raw";
import PLAYER from "./videoPlayer.js?raw";
import { buildMovieHtml, type Movie, type MovieMode } from "./videoMovie";

export const movieHtml = (movie: Movie, W: number, H: number, mode: MovieMode, opts: { bitrate?: number; title?: string } = {}) =>
  buildMovieHtml(KIT, PLAYER, movie, W, H, mode, opts);
