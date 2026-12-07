// Cliente CalDAV mínimo para o iCloud (só o que a sincronização usa).

const NS = 'xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav" xmlns:CS="http://calendarserver.org/ns/"';
const PFX = '(?:[A-Za-z0-9_-]+:)?';

/** Conteúdo de todas as tags <tag>…</tag> (com ou sem prefixo de namespace). */
function blocks(xml: string, tag: string): string[] {
  const re = new RegExp(`<${PFX}${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${PFX}${tag}>`, 'g');
  return [...xml.matchAll(re)].map((m) => m[1]);
}
function first(xml: string, tag: string): string | null {
  return blocks(xml, tag)[0] ?? null;
}
function unescapeXml(s: string): string {
  const cdata = s.match(/^\s*<!\[CDATA\[([\s\S]*)\]\]>\s*$/);
  if (cdata) return cdata[1];
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}
function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export class CalDavError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export type Resource = { href: string; etag: string | null; data: string };

export class CalDav {
  private auth: string;
  constructor(user: string, password: string, private root = 'https://caldav.icloud.com/') {
    this.auth = 'Basic ' + btoa(`${user}:${password}`);
  }

  /** Requisição com reenvio manual de redirecionamentos (para não perder a autenticação). */
  async request(
    method: string,
    url: string,
    opts: { body?: string; headers?: Record<string, string>; okStatus?: number[] } = {},
  ): Promise<{ status: number; text: string; headers: Headers; url: string }> {
    let current = url;
    for (let hop = 0; hop < 5; hop++) {
      const headers: Record<string, string> = { Authorization: this.auth, ...(opts.headers ?? {}) };
      if (opts.body !== undefined && !headers['Content-Type']) headers['Content-Type'] = 'application/xml; charset=utf-8';
      const res = await fetch(current, { method, headers, body: opts.body, redirect: 'manual' });
      if ([301, 302, 307, 308].includes(res.status) && res.headers.get('location')) {
        current = new URL(res.headers.get('location')!, current).toString();
        await res.body?.cancel();
        continue;
      }
      const text = await res.text();
      const ok = opts.okStatus ?? [200, 201, 204, 207];
      if (!ok.includes(res.status)) {
        throw new CalDavError(res.status, `${method} ${new URL(current).pathname} -> ${res.status} ${text.slice(0, 300)}`);
      }
      return { status: res.status, text, headers: res.headers, url: current };
    }
    throw new CalDavError(310, `Redirecionamentos demais em ${url}`);
  }

  private abs(href: string, base: string): string {
    return new URL(href.trim(), base).toString();
  }

  /** Descobre a URL do calendário pelo nome exibido. */
  async findCalendar(name: string): Promise<string> {
    const p1 = await this.request('PROPFIND', this.root, {
      headers: { Depth: '0' },
      body: `<?xml version="1.0"?><D:propfind ${NS}><D:prop><D:current-user-principal/></D:prop></D:propfind>`,
    });
    const principalHref = first(first(p1.text, 'current-user-principal') ?? '', 'href');
    if (!principalHref) throw new Error('iCloud: principal não encontrado');
    const principal = this.abs(principalHref, p1.url);

    const p2 = await this.request('PROPFIND', principal, {
      headers: { Depth: '0' },
      body: `<?xml version="1.0"?><D:propfind ${NS}><D:prop><C:calendar-home-set/></D:prop></D:propfind>`,
    });
    const homeHref = first(first(p2.text, 'calendar-home-set') ?? '', 'href');
    if (!homeHref) throw new Error('iCloud: calendar-home-set não encontrado');
    const home = this.abs(homeHref, p2.url);

    const p3 = await this.request('PROPFIND', home, {
      headers: { Depth: '1' },
      body: `<?xml version="1.0"?><D:propfind ${NS}><D:prop><D:displayname/><D:resourcetype/></D:prop></D:propfind>`,
    });
    for (const r of blocks(p3.text, 'response')) {
      const display = unescapeXml(first(r, 'displayname') ?? '').trim();
      const isCal = new RegExp(`<${PFX}calendar[\\s/>]`).test(first(r, 'resourcetype') ?? '');
      if (isCal && display === name.trim()) return this.abs(first(r, 'href')!, p3.url);
    }
    throw new Error(`iCloud: calendário "${name}" não encontrado`);
  }

  /** CTag + sync-token do calendário (uma consulta leve; muda sempre que algo muda). */
  async getState(calendarUrl: string): Promise<{ ctag: string | null; syncToken: string | null }> {
    const r = await this.request('PROPFIND', calendarUrl, {
      headers: { Depth: '0' },
      body: `<?xml version="1.0"?><D:propfind ${NS}><D:prop><CS:getctag/><D:sync-token/></D:prop></D:propfind>`,
    });
    const ctag = first(r.text, 'getctag');
    const token = first(r.text, 'sync-token');
    return { ctag: ctag ? unescapeXml(ctag).trim() : null, syncToken: token ? unescapeXml(token).trim() : null };
  }

  /** O que mudou desde o sync-token. Lança CalDavError 403/409 se o token expirou. */
  async syncCollection(calendarUrl: string, token: string) {
    const r = await this.request('REPORT', calendarUrl, {
      headers: { Depth: '1' },
      body:
        `<?xml version="1.0"?><D:sync-collection ${NS}><D:sync-token>${escapeXml(token)}</D:sync-token>` +
        `<D:sync-level>1</D:sync-level><D:prop><D:getetag/></D:prop></D:sync-collection>`,
    });
    const calPath = new URL(calendarUrl).pathname.replace(/\/$/, '');
    const changed: { href: string; etag: string | null }[] = [];
    const removed: string[] = [];
    for (const resp of blocks(r.text, 'response')) {
      const href = this.abs(unescapeXml(first(resp, 'href') ?? ''), calendarUrl);
      if (new URL(href).pathname.replace(/\/$/, '') === calPath) continue;
      const propstats = blocks(resp, 'propstat');
      const topStatus = propstats.length ? '' : first(resp, 'status') ?? '';
      if (/\s404\s/.test(topStatus)) {
        removed.push(href);
        continue;
      }
      const etag = first(resp, 'getetag');
      changed.push({ href, etag: etag ? unescapeXml(etag).trim() : null });
    }
    // sync-token de primeiro nível (fora dos <response>)
    const tail = r.text.replace(/<(?:[A-Za-z0-9_-]+:)?response[\s>][\s\S]*<\/(?:[A-Za-z0-9_-]+:)?response>/, '');
    const newToken = first(tail, 'sync-token');
    return { changed, removed, token: newToken ? unescapeXml(newToken).trim() : null };
  }

  /** Todos os eventos que caem na janela de tempo, já com o conteúdo .ics. */
  async queryRange(calendarUrl: string, start: Date, end: Date): Promise<Resource[]> {
    const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const r = await this.request('REPORT', calendarUrl, {
      headers: { Depth: '1' },
      body:
        `<?xml version="1.0"?><C:calendar-query ${NS}><D:prop><D:getetag/><C:calendar-data/></D:prop>` +
        `<C:filter><C:comp-filter name="VCALENDAR"><C:comp-filter name="VEVENT">` +
        `<C:time-range start="${fmt(start)}" end="${fmt(end)}"/></C:comp-filter></C:comp-filter></C:filter>` +
        `</C:calendar-query>`,
    });
    return this.parseResources(r.text, calendarUrl);
  }

  /** Baixa vários .ics de uma vez. */
  async multiget(calendarUrl: string, hrefs: string[]): Promise<Resource[]> {
    const out: Resource[] = [];
    for (let i = 0; i < hrefs.length; i += 50) {
      const chunk = hrefs.slice(i, i + 50);
      const r = await this.request('REPORT', calendarUrl, {
        headers: { Depth: '1' },
        body:
          `<?xml version="1.0"?><C:calendar-multiget ${NS}><D:prop><D:getetag/><C:calendar-data/></D:prop>` +
          chunk.map((h) => `<D:href>${escapeXml(new URL(h).pathname)}</D:href>`).join('') +
          `</C:calendar-multiget>`,
      });
      out.push(...this.parseResources(r.text, calendarUrl));
    }
    return out;
  }

  private parseResources(xml: string, base: string): Resource[] {
    const out: Resource[] = [];
    for (const resp of blocks(xml, 'response')) {
      const data = first(resp, 'calendar-data');
      if (!data) continue;
      const etag = first(resp, 'getetag');
      out.push({
        href: this.abs(unescapeXml(first(resp, 'href') ?? ''), base),
        etag: etag ? unescapeXml(etag).trim() : null,
        data: unescapeXml(data),
      });
    }
    return out;
  }

  async get(href: string): Promise<Resource | null> {
    const r = await this.request('GET', href, { okStatus: [200, 404] });
    if (r.status === 404) return null;
    return { href, etag: r.headers.get('etag'), data: r.text };
  }

  /** Grava um .ics. etag = null cria (falha se já existir); etag = string exige que não tenha mudado. */
  async put(href: string, ics: string, etag: string | null): Promise<string | null> {
    const headers: Record<string, string> = { 'Content-Type': 'text/calendar; charset=utf-8' };
    if (etag) headers['If-Match'] = etag;
    else headers['If-None-Match'] = '*';
    const r = await this.request('PUT', href, { body: ics, headers, okStatus: [200, 201, 204] });
    return r.headers.get('etag');
  }

  async delete(href: string, etag: string | null): Promise<void> {
    const headers: Record<string, string> = {};
    if (etag) headers['If-Match'] = etag;
    await this.request('DELETE', href, { headers, okStatus: [200, 204, 404] });
  }
}
