package ia.mon.app.core

/** Pone una película, serie o video dentro de una app: elige el perfil, busca el título, entra y reproduce. Solo mira la pantalla y decide el paso siguiente, sin IA, para ir rápido. */
class Pilot(private val title: String, private val profile: String?) {
    sealed interface Move {
        data class Tap(val id: Int, val why: String) : Move
        data class Type(val id: Int, val text: String) : Move
        /** No sabe cuál perfil es el suyo. */
        data class Ask(val names: List<String>) : Move
        data class Play(val id: Int) : Move
        data object Lost : Move
    }
    private var opened = false; private var typed = false; private val tapped = HashSet<String>(); private var before = emptySet<String>(); private var taps = 0; private var chosen = profile
    fun choose(name: String) { chosen = name }

    fun next(s: Screen): Move {
        val seen = s.items.filter { !it.password }.map { it to Commands.plain(it.label) }; val touch = seen.filter { it.first.clickable && !it.first.editable }
        if (seen.any { WHO.containsMatchIn(it.second) && it.second.length < 60 }) {
            val people = touch.filter { (_, t) -> t.isNotEmpty() && t.length <= 40 && !NOT_PERSON.containsMatchIn(t) && !WHO.containsMatchIn(t) }
            val who = chosen?.let { c -> Commands.bestApp(c, people.map { it.first.label to it.first }) } ?: people.singleOrNull()?.first
            return if (who != null) once(who, "perfil") else if (people.isEmpty()) Move.Lost else Move.Ask(people.map { it.first.label.substringBefore(" · ").trim() }.distinct().take(6))
        }
        val field = seen.firstOrNull { it.first.editable }
        val now = seen.map { it.second }.toSet(); val moved = now.intersect(before).size < maxOf(1, minOf(now.size, before.size)) * 0.6
        // «Reproducir» solo vale en la ficha del título: en el inicio pondría la película que la app está anunciando.
        val play = if (opened && moved && field == null && seen.any { same(it.second) }) touch.filter { PLAY.matches(it.second) }.minByOrNull { it.second.length } else null
        if (play != null) return Move.Play(play.first.id)
        // Una sugerencia del buscador se llama igual que la película: si la pantalla cambió, se puede tocar otra vez.
        if (taps < 3 && (!opened || moved)) touch.filter { same(it.second) }.minByOrNull { it.second.length }?.let { (i, _) -> taps++; opened = true; before = now; return Move.Tap(i.id, "título") }
        if (opened) return Move.Lost
        if (field != null && !typed) { typed = true; return Move.Type(field.first.id, title) }
        if (field == null) touch.firstOrNull { SEARCH.matches(it.second) }?.let { return once(it.first, "buscar") }
        return Move.Lost
    }
    private fun once(i: Item, why: String): Move = if (tapped.add("$why ${i.label}")) Move.Tap(i.id, why) else Move.Lost
    /** ¿Ese texto es el título pedido? «Thunderbolts*» y «Thunder bolts» valen; «Tráiler de…» no. */
    private fun same(label: String): Boolean {
        if (label.length > 90 || OTHER.containsMatchIn(label)) return false
        val a = Understand.sound(Commands.plain(title)).replace(" ", ""); val b = Understand.sound(label).replace(" ", ""); if (a.length < 2 || b.isEmpty()) return false
        if (a == b || (a.length >= 4 && b.startsWith(a))) return true
        return a.length >= 5 && Commands.distance(a, b.take(a.length + 2)) <= maxOf(1, a.length / 4) + maxOf(0, minOf(b.length, a.length + 2) - a.length)
    }
    companion object {
        /** El primer video de una lista de resultados de YouTube, saltando anuncios. */
        fun firstVideo(s: Screen): Int? = s.items.firstOrNull { it.clickable && !it.editable && Commands.plain(it.label).let { t -> Regex("(?:reproducir|play) video|\\b\\d+ (?:minutos?|segundos?|horas?|minutes?|seconds?|hours?)\\b").containsMatchIn(t) && !Regex("anuncio|patrocinado|sponsored|short").containsMatchIn(t) } }?.id
        /** La app pide el PIN o la contraseña: eso lo escribe la persona. */
        fun locked(s: Screen) = s.items.any { it.password } || s.items.any { Regex("(?:ingresa|introduce|escribe|enter|pon) .{0,20}\\bpin\\b").containsMatchIn(Commands.plain(it.label)) }
        private val WHO = Regex("quien (?:esta viendo|eres|va a ver|ve)|(?:elige|selecciona|escoge) (?:un |tu |el )?perfil|cambiar? (?:de )?perfil|who s watching|who is watching|choose (?:a |your )?profile")
        private val NOT_PERSON = Regex("^(?:agregar|anadir|añadir|nuevo|editar|administrar|gestionar|modificar|add|edit|manage|cerrar|close|atras|back|buscar|search|ayuda|help|mas opciones|configuracion|ajustes|navegar hacia arriba)\\b")
        private val PLAY = Regex("(?:reproducir|play|reanudar|resume|continuar(?: viendo)?|ver ahora|ver pelicula|mirar ahora|watch now|seguir viendo|ver)(?: (?:pelicula|video|ahora|t ?\\d+.*|s ?\\d+.*|episodio.*|temporada.*|la pelicula|desde.*|contenido))?")
        private val SEARCH = Regex("(?:buscar|busqueda|search|buscar en .*|explorar y buscar)(?: boton| tab| pestaña.*)?")
        private val OTHER = Regex("\\b(?:trailer|avance|descargar|download|mi lista|my list|compartir|calificar)\\b|resultados? (?:de|para)|busquedas? ")
    }
}
