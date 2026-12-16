'use strict';

const MAX_COMMAND_CHARS = 8000;
const MAX_OUTPUT_CHARS = 180000;
const MAX_ACTIVE_JOBS = 2;
const MAX_JOB_LIFETIME_MS = 10 * 60 * 1000;
const JOB_RETENTION_MS = 5 * 60 * 1000;

function validateTerminalCommand(value) {
  if (typeof value !== 'string') return { ok: false, error: 'Escribe un comando de terminal.' };
  const command = value.trim();
  if (!command) return { ok: false, error: 'Escribe un comando de terminal.' };
  if (command.length > MAX_COMMAND_CHARS) return { ok: false, error: `El comando supera el límite de ${MAX_COMMAND_CHARS} caracteres.` };
  if (command.includes('\0')) return { ok: false, error: 'El comando contiene caracteres no permitidos.' };

  // MonLocal bloquea operaciones de administración destructivas especialmente peligrosas.
  // El resto de los comandos requiere confirmación nativa de Windows/macOS/Linux.
  const blocked = [
    /(^|[;&|\n])\s*(?:format(?:\.com)?|diskpart|shutdown(?:\.exe)?|stop-computer|restart-computer|bcdedit|clear-disk|initialize-disk|reg\s+delete|sc\.exe\s+(?:delete|config)|net\s+user|takeown|icacls)\b/i,
    /\brm\s+-rf?\s+\/(?:\s|$|[;'"\"])/i,
    /\b(?:remove-item|del|erase|rd|rmdir)\b[^\n]*(?:-recurse|-force|\/s|\/q)\b/i,
    /\bgit\s+(?:clean\s+-[a-z]*f[a-z]*|reset\s+--hard|checkout\s+--\s+\.)\b/i,
    /\b(?:invoke-expression|iex)\b|-(?:encodedcommand|enc)\b/i,
    /\bstart-process\b[^\n]*-verb\s+runas\b|\bset-executionpolicy\b/i,
    /\b(?:curl|iwr|invoke-webrequest|wget)\b[^\n]*\|\s*(?:iex|invoke-expression|bash|sh|python)\b/i,
    /\bsudo\s+(?:rm|dd|mkfs|chmod|chown|useradd|usermod)\b/i,
  ];
  if (blocked.some(pattern => pattern.test(command))) {
    return { ok: false, error: 'MonLocal bloqueó este comando porque puede borrar datos, modificar la seguridad del equipo, elevar permisos o ejecutar código remoto de forma riesgosa. Realiza la operación manualmente si estás seguro.' };
  }
  return { ok: true, command };
}

function appendBoundedOutput(current, chunk, max = MAX_OUTPUT_CHARS) {
  const next = String(current || '') + String(chunk || '');
  return {
    output: next.length > max ? next.slice(-max) : next,
    truncated: next.length > max,
  };
}

function hasTerminalCapacity(activeJobs, pendingApprovals, maximum = MAX_ACTIVE_JOBS) {
  const active = Number.isFinite(activeJobs) ? Math.max(0, Math.floor(activeJobs)) : 0;
  const pending = Number.isFinite(pendingApprovals) ? Math.max(0, Math.floor(pendingApprovals)) : 0;
  const limit = Number.isFinite(maximum) ? Math.max(1, Math.floor(maximum)) : MAX_ACTIVE_JOBS;
  return active + pending < limit;
}

function isValidJobId(value) {
  return typeof value === 'string' && /^[a-f0-9-]{36}$/i.test(value);
}

module.exports = {
  MAX_COMMAND_CHARS,
  MAX_OUTPUT_CHARS,
  MAX_ACTIVE_JOBS,
  MAX_JOB_LIFETIME_MS,
  JOB_RETENTION_MS,
  validateTerminalCommand,
  appendBoundedOutput,
  hasTerminalCapacity,
  isValidJobId,
};
