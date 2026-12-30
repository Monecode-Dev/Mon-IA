// La cuenta y el cerebro de Mon IA. Igual que la app del teléfono (Cloud.kt): se vincula desde la web y gasta los mensajes del plan de la persona.
const { createHash, randomBytes } = require('node:crypto')
const WEB = 'https://mon-ia-system.vercel.app'; const KEY = 'AIzaSyDL1Gg_QX-QcVRdrrA7c4z-K6zYcCgxodc' // clave pública de Firebase, la misma que recibe cualquier navegador
module.exports = ({ load, save, fetch: get = fetch }) => {
  let id = ''; let until = 0; let verifier = null; let going = null
  const post = async (url, body, fail) => {
    let r; let o = null; try { r = await get(url, { method: 'POST', ...body, signal: AbortSignal.timeout(90_000) }) } catch { throw new Error('No tengo internet ahora mismo.') }
    try { o = await r.json() } catch {} if (!r.ok || !o || o.error) throw Object.assign(new Error((url.startsWith(WEB) && typeof o?.error?.message === 'string' && o.error.message) || fail), { code: r.status }); return o
  }
  const js = o => ({ headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) })
  const fn = async (name, data, token) => { const b = js({ data }); if (token) b.headers.authorization = `Bearer ${token}`; return (await post(`${WEB}/api/${name}`, b, 'Mon IA no respondió bien. Prueba en un momento.')).result }
  const renew = async () => {
    const refresh = load(); if (!refresh) throw new Error('Para eso necesito tu cuenta. Toca «Vincular mi cuenta».')
    try { const o = await post(`https://securetoken.googleapis.com/v1/token?key=${KEY}`, { body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refresh }) }, 'No pude entrar a tu cuenta.'); id = o.id_token; until = Date.now() + 50 * 60_000; save(o.refresh_token); return id } catch (e) { if (e.code === 400) { save(null); throw new Error('Tu sesión se cerró. Vincula tu cuenta otra vez.') } throw e }
  }
  const token = () => id && Date.now() < until ? id : (going ??= renew().finally(() => { going = null }))
  return {
    linked: () => !!load(),
    link () { verifier = randomBytes(32).toString('base64url'); return `${WEB}/?vincular=${createHash('sha256').update(verifier).digest('base64url')}` },
    async finish (code) {
      const v = verifier; verifier = null; if (!v) throw new Error('El vínculo venció. Toca «Vincular mi cuenta» otra vez.')
      const t = (await fn('phoneLinkFinish', { code, verifier: v })).token; const o = await post(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${KEY}`, js({ token: t, returnSecureToken: true }), 'No se pudo iniciar la sesión.'); id = o.idToken; until = Date.now() + 50 * 60_000; save(o.refreshToken)
    },
    unlink () { id = ''; save(null) }, warm: () => load() && Promise.resolve(token()).catch(() => {}),
    async ask (system, messages, { fast = true, tokens = 500 } = {}) {
      const list = messages.slice(-30); while (list.length && list[0].role !== 'user') list.shift(); const one = async model => (await fn('appAI', { model, appName: 'Mon asistente', system: system.slice(0, 4000), maxTokens: Math.min(2000, tokens), messages: list }, await token())).text
      if (!fast) return one('Mon-5.5'); const t = Date.now(); try { return await one('Mon-5.3-flash') } catch (e) { if (!load() || Date.now() - t > 20_000) throw e; return one('Mon-5.5') }
    }
  }
}
