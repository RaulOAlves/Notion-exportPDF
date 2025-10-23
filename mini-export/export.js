// export.js — HTTP direto na API do Notion + Paged.js + múltiplos databases + formatos BR + DEBUG + injeção em "3. Investimento"
require("dotenv").config();
const fs = require("fs");
const { Client } = require("@notionhq/client");
const { NotionToMarkdown } = require("notion-to-md");
const { marked } = require("marked");
const puppeteer = require("puppeteer");

/* ===================== Notion setup ===================== */
const NOTION_TOKEN = process.env.NOTION_TOKEN;
if (!NOTION_TOKEN) {
  console.error("❌ Falta NOTION_TOKEN no .env");
  process.exit(1);
}
const NOTION_VERSION = "2022-06-28";
const notion = new Client({ auth: NOTION_TOKEN });
const n2m = new NotionToMarkdown({ notionClient: notion });

/* ===================== CSS ===================== */
const PRINT_CSS = `
@page { size: A4; margin: 18mm 16mm; }
@page { @bottom-right { content: "Página " counter(page) " de " counter(pages); font-size: 10px; color: #666; } }
body { font-family: system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif; line-height: 1.45; color: #222; -webkit-font-smoothing:antialiased; }
h1.cover-title { text-align: center; margin: 0; font-size: 34px; }
header.cover { margin: 0 -16mm 6mm -16mm; position: relative; }
.cover-banner { width: 100%; height: 90px; overflow: hidden; }
.cover-banner img { width: 100%; height: 100%; object-fit: cover; display: block; }
.cover-content { text-align: center; padding: 12px 12px 8px; max-width: 820px; margin: 6px auto 12px; }
.cover-content h1 { margin: 0 0 6px; font-size: 30px; font-weight: 700; color: #0f172a; }
.cover-intro { color: #374151; max-width: 720px; margin: 6px auto 0; font-size: 13px; line-height: 1.45; text-align:center }
.cover-intro p { margin: 6px 0; }
.cover-page { break-after: page; }
h1 { font-size: 26px; margin: 0 0 14px; letter-spacing: .2px; }
h2 { font-size: 18px; margin: 20px 0 8px; }
p  { margin: 8px 0; }
.meta { color: #667085; margin-bottom: 12px; }
section { break-inside: avoid; margin-bottom: 16px; }
.page-break { break-before: page; }
img, table, blockquote, pre, code { break-inside: avoid; }
.notion img { max-width: 100%; height: auto; }
.db { width: 100%; border-collapse: collapse; font-size: 12px; /* table-layout:auto para permitir colunas naturais */ table-layout: auto; margin: 16px 0; }
.db th, .db td { border: 1px solid #e5e7eb; padding: 12px 14px; vertical-align: top; text-align: left; word-wrap: break-word; overflow-wrap: anywhere; word-break: break-word; -webkit-hyphens: auto; hyphens: auto; }
.db th { background: #f8fafc; font-weight: 600; }
.db thead { display: table-header-group; } /* garante repetição do cabeçalho em impressão/pagedjs */
.notion h1, .notion h2, .notion h3 { margin: 18px 0 8px; }
.notion ul, .notion ol { padding-left: 20px; }
.notion blockquote { border-left: 3px solid #e4e7ec; margin: 8px 0; padding: 6px 10px; color: #475467; }
/* pequenas regras para evitar que células enormes empurrem layout */
.db th, .db td { max-width: 33vw; }
/* Allow long ids/relations to wrap */
.db td { overflow-wrap: anywhere; }
/* TOC */
.toc { margin: 18px 0 24px; padding: 12px 14px; border-top: 1px solid #d1d5db; border-bottom: 1px solid #d1d5db; background: transparent; break-after: page; }
.toc h2 { margin: 0 0 12px; font-size: 16px; text-align:center; font-weight:700 }
.toc ul { margin:8px 0 0; padding-left: 0; list-style: none; }
.toc li { margin: 4px 0; }
.toc a { color: #0b5cff; text-decoration: none; }
.toc a:hover { text-decoration: underline; }
/* Conteúdo principal começa em nova página */
.notion { break-before: page; }
/* Investimento highlight - removido para limpar visual */
.investment { margin-bottom: 12px; }
.investment h2, .investment h3 { margin-top: 8px; }
/* Table visual tweaks for better print */
.db th, .db td { padding: 10px 12px; }
.db td { vertical-align: middle; }
.db tr:nth-child(even) td { background: #fff; }
.db caption { caption-side: bottom; text-align: left; color: #374151; font-weight: 600; margin-top: 6px; }
`;
const SCREEN_DEBUG_CSS = `
@media screen {
  .pagedjs_pages { background: #eceff1; padding: 16px 0; }
  .pagedjs_page { margin: 10px auto; box-shadow: 0 0 12px rgba(0,0,0,.12); position: relative; }
  .pagedjs_pagebox { outline: 1px dashed rgba(0,0,0,.25); outline-offset: -1px; }
  .pagedjs_margin-top, .pagedjs_margin-right, .pagedjs_margin-bottom, .pagedjs_margin-left { background: rgba(0,0,0,.03); }
  .pagedjs_page::after { content: "Página " counter(page); position: absolute; right: 8mm; bottom: 6mm; font-size: 10px; color: #666; }
}

/* Cover: layout com imagem top, título centro, contato bottom */
header.cover { position: relative; margin: 0 -16mm 0 -16mm; }
.cover-page { 
  min-height: calc(297mm - 36mm); 
  display: flex; 
  flex-direction: column; 
  justify-content: space-between;
  box-sizing: border-box; 
  padding: 0;
}
.cover-banner { 
  width: 100%; 
  height: 140px; 
  overflow: hidden; 
  margin: 0;
  flex-shrink: 0;
}
.cover-banner img { width: 100%; height: 100%; object-fit: cover; object-position: center top; display: block; }
.cover-content { 
  text-align: center; 
  width: 100%; 
  max-width: 100%;
  margin: auto;
  padding: 0 16mm; /* respeita as margens da página A4 */
  flex-grow: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.cover-content h1 { color: #0f172a; font-size: 36px; font-weight: 700; margin: 0 0 16px; line-height: 1.2; }
.cover-intro { color: #374151; font-size: 15px; line-height: 1.5; text-align: center; width: 100%; max-width: 100%; }
.cover-intro p { margin: 8px 0; }
.cover-intro hr { display: none; } /* remove linhas <hr> do footer */
.cover-footer {
  text-align: center;
  padding: 24px 20mm 32px;
  color: #374151;
  font-size: 14px;
  flex-shrink: 0;
}
.cover-footer p { margin: 6px 0; }
.cover-footer strong { color: #0f172a; }
.cover-footer hr { display: none; } /* remove linhas <hr> soltas */
`;

/* ===================== Utils gerais ===================== */
function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
function extractId(input) {
  if (!input) return input;
  const m1 = String(input).match(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
  );
  if (m1) return m1[0];
  const raw32 = String(input)
    .replace(/-/g, "")
    .match(/[0-9a-f]{32}/i);
  if (!raw32) return input;
  const s = raw32[0].toLowerCase();
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(
    16,
    20
  )}-${s.slice(20)}`;
}
function isUuidish(id) {
  if (!id) return false;
  const h = String(id).replace(/-/g, "").toLowerCase();
  return /^[0-9a-f]{32}$/.test(h);
}
function formatNumberBR(n) {
  if (typeof n !== "number" || Number.isNaN(n)) return "";
  return new Intl.NumberFormat("pt-BR").format(n);
}
function formatCurrencyBR(n) {
  if (typeof n !== "number" || Number.isNaN(n)) return "";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(n);
}
function isCurrencyHeader(header) {
  return /r\$|valor|preço|preco/i.test(header || "");
}

/* ===================== Notion helpers ===================== */
function getCoverUrl(page) {
  const c = page.cover;
  if (!c) return null;
  if (c.type === "file") return c.file.url;
  if (c.type === "external") return c.external.url;
  return null;
}

function embedLocalImageAsDataUri(path) {
  try {
    if (!fs.existsSync(path)) return null;
    const buf = fs.readFileSync(path);
    const ext = path.split(".").pop().toLowerCase();
    const mime =
      ext === "png"
        ? "image/png"
        : ext === "jpg" || ext === "jpeg"
        ? "image/jpeg"
        : "image/png";
    return `data:${mime};base64,${buf.toString("base64")}`;
  } catch (e) {
    return null;
  }
}
async function fetchAllBlocks(blockId) {
  const out = [];
  let cursor;
  do {
    const res = await notion.blocks.children.list({
      block_id: blockId,
      start_cursor: cursor,
    });
    out.push(...res.results);
    cursor = res.has_more ? res.next_cursor : undefined;
  } while (cursor);
  return out;
}
async function pageBodyHtml(pageId) {
  const mdBlocks = await n2m.pageToMarkdown(pageId);
  const md = n2m.toMarkdownString(mdBlocks).parent;
  return marked.parse(md);
}

function generateTOC(html) {
  // captura h1-h3 e gera lista com âncoras
  const lines = [];
  const re = /<h([1-3])[^>]*>(.*?)<\/h\1>/gi;
  let m;
  let idx = 0;
  while ((m = re.exec(html)) !== null) {
    idx += 1;
    const level = Number(m[1]);
    const text = m[2].replace(/<[^>]+>/g, "").trim();
    const slug = `toc-${idx}-${text
      .toLowerCase()
      .replace(/[^a-z0-9\-]+/gi, "-")
      .replace(/^-|-$/g, "")}`;
    // injeta id no header original
    html = html.replace(m[0], `<h${level} id="${slug}">${m[2]}</h${level}>`);
    lines.push({ level, text, slug });
  }
  if (!lines.length) return { tocHtml: "", html };
  const tocItems = lines
    .map(
      (it) => {
        const indent = it.level === 1 ? 0 : it.level === 2 ? 18 : 36;
        const fontWeight = it.level === 1 ? 'font-weight:600;' : '';
        return `
    <li style="margin-left:${indent}px;${fontWeight}"><a href="#${it.slug}">${escapeHtml(it.text)}</a></li>
  `;
      }
    )
    .join("");
  const tocHtml = `<nav class="toc"><h2>Sumário</h2><ul>${tocItems}</ul></nav>`;
  return { tocHtml, html };
}

/* ===================== HTTP direto na API do Notion ===================== */
async function apiGetDatabase(databaseId) {
  const url = `https://api.notion.com/v1/databases/${databaseId}`;
  const resp = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${NOTION_TOKEN}`,
      "Notion-Version": NOTION_VERSION,
      "Content-Type": "application/json",
    },
  });
  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(
      `GET /databases/${databaseId} -> ${resp.status} ${resp.statusText}\n${txt}`
    );
  }
  return resp.json();
}
async function apiQueryDatabase(databaseId, body = {}) {
  const url = `https://api.notion.com/v1/databases/${databaseId}/query`;
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${NOTION_TOKEN}`,
      "Notion-Version": NOTION_VERSION,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(
      `POST /databases/${databaseId}/query -> ${resp.status} ${resp.statusText}\n${txt}`
    );
  }
  return resp.json();
}

/* ===================== Tabela: leitura/colunas ===================== */
function readCell(props, key) {
  const p = props?.[key];
  if (!p) return { text: "" };

  switch (p.type) {
    case "title":
    case "rich_text": {
      const text = (p[p.type] || []).map((t) => t.plain_text).join("");
      return { text };
    }
    case "number":
      return { num: p.number, text: String(p.number ?? "") };
    case "date":
      return { text: p.date?.start || "" };
    case "select":
      return { text: p.select?.name || "" };
    case "multi_select":
      return { text: (p.multi_select || []).map((s) => s.name).join(", ") };
    case "people":
      return { text: (p.people || []).map((u) => u.name || u.id).join(", ") };
    case "checkbox":
      return { text: p.checkbox ? "Sim" : "Não" };

    case "formula": {
      const f = p.formula;
      if (!f) return { text: "" };
      if (f.type === "number")
        return { num: f.number, text: String(f.number ?? "") };
      if (f.type === "string") return { text: f.string || "" };
      if (f.type === "date") return { text: f.date?.start || "" };
      if (f.type === "boolean") return { text: f.boolean ? "Sim" : "Não" };
      return { text: "" };
    }

    case "rollup": {
      const r = p.rollup;
      if (!r) return { text: "" };
      if (r.type === "number")
        return { num: r.number, text: String(r.number ?? "") };
      if (r.type === "array") {
        const parts = r.array
          .map((it) => {
            if (it.type === "title" || it.type === "rich_text") {
              return (it[it.type] || []).map((t) => t.plain_text).join("");
            }
            if (it.type === "number") return String(it.number ?? "");
            if (it.type === "people")
              return (it.people || []).map((u) => u.name || u.id).join(", ");
            return "";
          })
          .filter(Boolean);
        return { text: parts.join(", ") };
      }
      return { text: "" };
    }

    case "relation": {
      const rel = p.relation || [];
      return { text: rel.map((r) => r.id).join(", ") };
    }

    default:
      return { text: "" };
  }
}

function pickColumns(rows) {
  const props = rows?.[0]?.properties || {};
  const keys = Object.keys(props);

  const pref = [
    "Atividade",
    "Nome",
    "Name",
    "Descrição",
    "Quantidade",
    "Qtd",
    "Valor Uni (R$)",
    "Valor Unitário",
    "Valor Unitario",
    "Preço Unitário",
    "Preco Unitario",
    "Valor Serviço (R$)",
    "Valor (R$)",
    "Valor",
    "Preço",
    "Preco",
    "Status",
    "Responsável",
    "Responsavel",
    "Início",
    "Inicio",
    "Término",
    "Termino",
    "Data",
    "Entrega",
  ];

  const cols = pref.filter((k) => keys.includes(k));
  return cols.length ? cols : keys.slice(0, 6);
}

const HEADER_ALIAS = {
  Name: "Atividades",
  Nome: "Atividades",
  "Valor Uni (R$)": "Valor Unit.",
  "Valor Serviço (R$)": "Valor",
};

function findAllDatabaseBlocks(blocks) {
  return blocks.filter((b) => b.type === 'child_database' || b.type === 'linked_database');
}

function getDatabaseIdFromBlock(block) {
  if (!block) return null;
  if (block.type === 'child_database') return block.id;
  if (block.type === 'linked_database') return block.linked_database?.database_id || null;
  return null;
}

/* ===== Helper: injetar a tabela logo após o heading "3. Investimento" ===== */
function injectAfterInvestment(bodyHtml, insertHtml) {
  if (!insertHtml) return bodyHtml;

  // aceita: "3. Investimento", "3 - Investimento", "3) Investimento", "3 Investimento" (h1/h2/h3)
  const patterns = [
    /<h([1-3])[^>]*>\s*3\s*[.\-\)]\s*Investimento\s*<\/h\1>/i,
    /<h([1-3])[^>]*>\s*3\s+Investimento\s*<\/h\1>/i,
    /<h([1-3])[^>]*>\s*Investimento\s*<\/h\1>/i, // fallback
  ];

  for (const re of patterns) {
    const m = bodyHtml.match(re);
    if (m) {
      const full = m[0];
      return bodyHtml.replace(full, `${full}\n${insertHtml}`);
    }
  }
  // se não achou, devolve como está
  return bodyHtml;
}

/* ===================== main ===================== */
(async function main() {
  const raw = process.env.PAGE_ID || process.argv[2];
  if (!raw) {
    console.error(
      "Informe PAGE_ID no .env ou como argumento: node export.js <PAGE_ID | URL>"
    );
    process.exit(1);
  }
  const pageId = extractId(raw);
  const page = await notion.pages.retrieve({ page_id: pageId });
  const coverUrl = getCoverUrl(page);
  const title =
    page.properties?.Name?.title?.[0]?.plain_text ||
    page.properties?.title?.title?.[0]?.plain_text ||
    "Proposta Comercial";

  const blocks = await fetchAllBlocks(pageId);
  const bodyHtml = await pageBodyHtml(pageId);

  // tenta embutir uma imagem local como banner da capa (caminho absoluto no repo)
  const localBannerPath = '/Users/raulalves/Documents/github/Notion-exportPDF/Cópia de Transformo dados em decisões estratégicas..png';
  const embeddedBanner = embedLocalImageAsDataUri(localBannerPath);

  // DB_ID explícito tem prioridade; senão varre todos os blocos de DB
  const forced = extractId(process.env.DB_ID);
  const candidateDbIds = [];
  if (forced) candidateDbIds.push(forced);
  if (!forced) {
    for (const b of findAllDatabaseBlocks(blocks)) {
      const rawDbId = getDatabaseIdFromBlock(b);
      const dbId = extractId(rawDbId);
      if (dbId && !candidateDbIds.includes(dbId)) candidateDbIds.push(dbId);
    }
  }

  let dbHtml = "";
  for (const databaseId of candidateDbIds) {
    if (!isUuidish(databaseId)) {
      console.warn("⚠️ database_id inválido/ausente:", databaseId);
      continue;
    }
    try {
      const meta = await apiGetDatabase(databaseId);
      const dbTitle = meta?.title?.[0]?.plain_text || "Database";

      const q = await apiQueryDatabase(databaseId);
      const rows = q.results || [];
      console.log(`✅ DB OK: ${dbTitle} ${databaseId} — ${rows.length} linhas`);
      if (!rows.length) continue;

      const cols = pickColumns(rows);
      console.log("🧱 colunas usadas:", cols);

      const thead = `<tr>${cols
        .map((c) => `<th>${escapeHtml(HEADER_ALIAS[c] || c)}</th>`)
        .join("")}</tr>`;

      const tbody = rows
        .map((r) => {
          const tds = cols
            .map((c) => {
              const { num, text } = readCell(r.properties, c);
              if (typeof num === "number" && !Number.isNaN(num)) {
                return `<td>${escapeHtml(
                  isCurrencyHeader(c)
                    ? formatCurrencyBR(num)
                    : formatNumberBR(num)
                )}</td>`;
              }
              return `<td>${escapeHtml(text)}</td>`;
            })
            .join("");
          return `<tr>${tds}</tr>`;
        })
        .join("");

      // Seção SEM page-break, pois será injetada "dentro" do capítulo 3
      // Remove o heading da tabela (já está no contexto de Investimento)
      dbHtml += `
        <section class="db-section" id="db-section-${databaseId}">
          <table class="db">
            <thead>${thead}</thead>
            <tbody>${tbody}</tbody>
          </table>
        </section>`;
      console.log("ℹ️  dbHtml length agora:", dbHtml.length);
    } catch (e) {
      console.error(
        "❌ Database inacessível ou ID inválido:",
        databaseId,
        "\n",
        String(e).slice(0, 800)
      );
      continue;
    }
  }

  // HTML só com a(s) tabelas para teste isolado
  const dbOnly = `<!doctype html>
<html><head><meta charset="utf-8"/>
<style>${PRINT_CSS}\n${SCREEN_DEBUG_CSS}</style></head>
<body><main>${
    dbHtml || '<p style="color:#b91c1c">[sem dbHtml]</p>'
  }</main></body></html>`;
  fs.writeFileSync("preview_db.html", dbOnly);

  // extrai o texto introdutório (antes do primeiro header h1-h3)
  const firstHeaderIdx = bodyHtml.search(/<h[1-3][^>]*>/i);
  let introHtml = "";
  let restHtml = bodyHtml;
  if (firstHeaderIdx > 0) {
    introHtml = bodyHtml.slice(0, firstHeaderIdx);
    restHtml = bodyHtml.slice(firstHeaderIdx);
  }

  // remove qualquer elemento que contenha apenas "Sumário" do intro
  introHtml = introHtml.replace(/<h[1-6][^>]*>\s*Sumário\s*<\/h[1-6]>/gi, '');
  introHtml = introHtml.replace(/<p[^>]*>\s*Sumário\s*<\/p>/gi, '');
  introHtml = introHtml.replace(/<blockquote[^>]*>[\s\S]*?Sumário[\s\S]*?<\/blockquote>/gi, '');
  introHtml = introHtml.trim();

  // separa o footer da cover (Contato: e data) do intro principal
  let coverFooterHtml = "";
  // Captura desde "Contato:" até o final do intro (inclui nome, email, data, etc)
  const contactMatch = introHtml.match(/(<p[^>]*>\s*<strong>Contato:<\/strong>[\s\S]*)/i);
  if (contactMatch) {
    coverFooterHtml = contactMatch[1];
    introHtml = introHtml.replace(contactMatch[1], '').trim();
  }

  // remove parágrafos órfãos com textos residuais indesejados
  restHtml = restHtml.replace(/<p[^>]*>\s*Descrição dos Serviços\s*<\/p>/gi, '');
  restHtml = restHtml.trim();

  // injeta a(s) tabela(s) logo após o heading "3. Investimento" no restante do documento
  const notionWithDB = injectAfterInvestment(restHtml, dbHtml);

  // gera TOC a partir do conteúdo restante (que terá as âncoras)
  const { tocHtml, html: notionWithAnchors } = generateTOC(notionWithDB);

  // envolve o bloco "3. Investimento" com um container visual (.investment)
  function wrapInvestment(htmlStr) {
    // busca o heading 3 Investimento e envolve até o próximo h1/h2/h3 ou fim
    const re = /(<h([1-3])[^>]*>\s*3\s*[.\-\)]?\s*Investimento[^<]*<\/h\2>)/i;
    const m = htmlStr.match(re);
    if (!m) return htmlStr;
    const idx = m.index + m[0].length;
    // procura próximo header h1-h3
    const nextHeader = htmlStr.slice(idx).search(/<h[1-3][^>]*>/i);
    if (nextHeader === -1) {
      return (
        htmlStr.slice(0, idx) +
        `<div class="investment">` +
        htmlStr.slice(idx) +
        `</div>`
      );
    }
    const absNext = idx + nextHeader;
    return (
      htmlStr.slice(0, idx) +
      `<div class="investment">` +
      htmlStr.slice(idx, absNext) +
      `</div>` +
      htmlStr.slice(absNext)
    );
  }

  const notionWithTOC = notionWithAnchors; // already has ids injected
  const notionWithInvestment = wrapInvestment(notionWithTOC);

  // adiciona page-break antes de "2. Atividades" para separar introdução
  function addPageBreakBeforeAtividades(htmlStr) {
    // busca o heading "2. Atividades" (ou "2 Atividades" ou variações)
    const re = /(<h([1-3])[^>]*[^>]*>\s*2\s*[.\-\)]?\s*Atividades[^<]*<\/h\2>)/i;
    const m = htmlStr.match(re);
    if (!m) return htmlStr;
    const idx = m.index;
    return (
      htmlStr.slice(0, idx) +
      `<div class="page-break"></div>` +
      htmlStr.slice(idx)
    );
  }

  const notionWithPageBreaks = addPageBreakBeforeAtividades(notionWithInvestment);

  // monta HTML final: capa (título + intro centralizados), página separada só com TOC, depois conteúdo
  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8"/>
  <title>${escapeHtml(title)}</title>
  <style>${PRINT_CSS}\n${SCREEN_DEBUG_CSS}</style>
  <script src="https://unpkg.com/pagedjs/dist/paged.polyfill.js"></script>
</head>
<body>
  ${
    embeddedBanner
      ? `<header class="cover cover-page">
          <div class="cover-banner"><img src="${embeddedBanner}" alt="capa"/></div>
          <div class="cover-content">
            <h1 class="cover-title">${escapeHtml(title)}</h1>
            ${introHtml ? `<div class="cover-intro">${introHtml}</div>` : ""}
          </div>
          ${coverFooterHtml ? `<div class="cover-footer">${coverFooterHtml}</div>` : ""}
        </header>`
      : coverUrl
      ? `<header class="cover cover-page">
          <div class="cover-banner"><img src="${coverUrl}" alt="capa"/></div>
          <div class="cover-content">
            <h1 class="cover-title">${escapeHtml(title)}</h1>
            ${introHtml ? `<div class="cover-intro">${introHtml}</div>` : ""}
          </div>
          ${coverFooterHtml ? `<div class="cover-footer">${coverFooterHtml}</div>` : ""}
        </header>`
      : `<header class="cover cover-page">
          <div class="cover-content">
            <h1 class="cover-title">${escapeHtml(title)}</h1>
            ${introHtml ? `<div class="cover-intro">${introHtml}</div>` : ""}
          </div>
          ${coverFooterHtml ? `<div class="cover-footer">${coverFooterHtml}</div>` : ""}
        </header>`
  }
  <main>
    ${tocHtml}
    <section class="notion">${notionWithPageBreaks}</section>
    ${
      !dbHtml
        ? `<section class="page-break"><div style="padding:12px;border:1px solid #fca5a5;background:#fef2f2;color:#991b1b">
      ⚠️ Nenhum database acessível encontrado nesta página. Se for um <em>linked database</em>, abra o <strong>source</strong> e compartilhe-o com a integração, ou defina DB_ID no .env.
    </div></section>`
        : ""
    }
  </main>
</body>
</html>`;

  if (process.argv.includes("--html")) {
    fs.writeFileSync("preview.html", html);
    console.log(
      "💡 Gerado preview.html — abra no navegador (Paged.js marca páginas, margens e numeração)."
    );
    console.log(
      "💡 Também gerei preview_db.html com APENAS as tabelas (para isolar)."
    );
    return;
  }

  const browser = await puppeteer.launch();
  const pagePDF = await browser.newPage();
  await pagePDF.setContent(html, { waitUntil: "networkidle0" });
  await pagePDF.pdf({
    path: "proposta.pdf",
    format: "A4",
    printBackground: true,
  });
  await browser.close();
  console.log("✅ PDF gerado: proposta.pdf");

  fs.writeFileSync("preview.html", html);
  console.log("ℹ️ Também salvei o HTML em preview.html (mesmo layout do PDF).");
  console.log("ℹ️ E salvei preview_db.html com a(s) tabela(s) somente.");
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
