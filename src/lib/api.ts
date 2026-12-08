export type UserRole = 'direction' | 'comptabilite' | 'agent' | 'formateur' | 'participant' | 'client';

export interface CMCUser {
  id: number;
  cmc_code: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
}

// Strictly in-memory session storage (never localStorage for security compliance)
let sessionToken: string | null = null;

export function setAuthSession(token: string | null) {
  sessionToken = token;
}

export function getAuthToken(): string | null {
  return sessionToken;
}

function sanitizeErrorResponse(status: number, rawText: string, contentType: string): string {
  const trimmed = rawText.trim();
  const isHtml =
    contentType.toLowerCase().includes('text/html') ||
    trimmed.startsWith('<!') ||
    trimmed.startsWith('<html') ||
    /<\/?(html|head|body|title|h1|p|pre|script|style)\b/i.test(trimmed);

  if (isHtml) {
    if (status === 403) {
      return 'Accès refusé par le serveur ou le pare-feu (403). Veuillez actualiser la page et réessayer.';
    }
    if (status === 401) {
      return 'Session expirée ou authentification requise (401).';
    }
    if (status === 404) {
      return 'Service API introuvable (404).';
    }
    if (status === 429) {
      return 'Trop de requêtes envoyées. Patientez quelques secondes avant de réessayer.';
    }
    if (status >= 500) {
      return `Erreur temporaire du serveur (${status}). Veuillez réessayer dans un instant.`;
    }
    return `Réponse inattendue du serveur (${status}). Veuillez réessayer.`;
  }

  const plain = trimmed.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (status === 403 && !plain) {
    return 'Accès refusé (403).';
  }
  return plain.slice(0, 240) || `Erreur HTTP ${status}`;
}

export async function apiRequest<T = unknown>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (sessionToken) {
    headers.set('Authorization', `Bearer ${sessionToken}`);
  }

  let res: Response;
  try {
    res = await fetch(endpoint, {
      ...options,
      headers,
      credentials: 'same-origin',
    });
  } catch {
    throw new Error('Impossible de joindre le serveur CMC. Vérifiez votre connexion réseau.');
  }

  const contentType = res.headers.get('content-type') || '';
  const text = await res.text();
  let parsed: unknown = null;

  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    const errObj = parsed && typeof parsed === 'object' ? (parsed as { error?: string }) : null;
    const message = errObj?.error || sanitizeErrorResponse(res.status, text, contentType);
    throw new Error(message);
  }

  if (parsed === null) {
    if (text.trim()) {
      throw new Error(sanitizeErrorResponse(res.status, text, contentType));
    }
    return {} as T;
  }

  return parsed as T;
}
