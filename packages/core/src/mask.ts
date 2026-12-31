// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Mascaramento de dados sensíveis (LGPD) antes de qualquer resposta chegar ao Claude.
 *
 * Duas camadas:
 * 1. Por nome de campo: campos cujo nome indica documento (CPF, CNPJ, RG) ou dado
 *    bancário (agência, conta, PIX, linha digitável etc.) são mascarados inteiros.
 * 2. Por conteúdo: qualquer texto que contenha um CPF ou CNPJ (formatado, ou só
 *    dígitos com dígito verificador válido) é mascarado onde estiver, inclusive em
 *    observações e descrições livres.
 */

/** Tokens de nome de campo que indicam documento pessoal. */
/** "cgc" é o nome antigo do CNPJ, usado pela API Financeiro em st_cgc_sac (guarda CPF ou CNPJ). */
const DOCUMENT_TOKENS = new Set(["cpf", "cnpj", "cpfcnpj", "cgc", "rg", "documento"]);

/** Tokens de nome de campo que indicam dado bancário ou de pagamento. */
const BANK_TOKENS = new Set([
  "agencia",
  "conta",
  "contacorrente",
  "digito",
  "dv",
  "pix",
  "chavepix",
  "codigobarras",
  "codbarras",
  "linhadigitavel",
  "nossonumero",
  "digitavel",
  "cartao",
  "iban",
]);

/** Tokens de credencial: nunca devem aparecer na resposta. */
const SECRET_TOKENS = new Set(["senha", "password", "token", "secret", "apikey"]);

export const MASK = "[OCULTO]";

/** Chaves que nunca são copiadas na travessia (proteção contra prototype pollution). */
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/gu, "");
}

/** Divide um nome de campo em tokens: "st_cpf_pes" -> [st, cpf, pes]; "contaCorrente" -> [conta, corrente, contacorrente]. */
export function fieldTokens(key: string): string[] {
  const spaced = stripAccents(key)
    .replace(/([a-z0-9])([A-Z])/gu, "$1 $2")
    .toLowerCase();
  const parts = spaced.split(/[^a-z0-9]+/u).filter(Boolean);
  const joined = parts.join("");
  // Inclui pares adjacentes ("conta"+"corrente") e o nome inteiro sem separadores.
  const pairs = parts.slice(1).map((p, i) => parts[i] + p);
  return [...parts, ...pairs, joined];
}

export type SensitiveKind = "document" | "bank" | "secret";

/**
 * Prefixos da convenção da Superlógica que nunca guardam documento ou dado bancário:
 * id_ (identificador interno), fl_ (flag), dt_ (data) e vl_ (valor). Sem isso,
 * id_conta_cb (o ID usado nos filtros) seria mascarado por conter "conta".
 */
const SAFE_PREFIXES = new Set(["id", "fl", "dt", "vl"]);

function isBankField(tokens: string[]): boolean {
  if (tokens.some((t) => BANK_TOKENS.has(t))) return true;
  // Nomes colados, como st_agenciabanco_cb, st_numerocartao_recb e st_pixqrcode_recb.
  if (tokens.some((t) => t.startsWith("agencia") || t.startsWith("pix") || t.includes("cartao"))) return true;
  // Tabela de agências da Superlógica (sufixo _agb): st_numero_agb é o número da agência.
  return tokens.includes("agb") && tokens.includes("numero");
}

export function classifyField(key: string): SensitiveKind | null {
  const tokens = fieldTokens(key);
  if (tokens.some((t) => SECRET_TOKENS.has(t))) return "secret";
  // Nomes colados, como st_tokendaconta_recb (token de pagamento do cliente).
  if (tokens.slice(1).some((t) => t.startsWith("token"))) return "secret";
  // Logins de portais guardados pela Scaza (login1 a login4): o campo inteiro, não login1Descricao.
  if (/^login\d$/u.test(tokens[tokens.length - 1])) return "secret";
  if (SAFE_PREFIXES.has(tokens[0])) return null;
  if (tokens.some((t) => DOCUMENT_TOKENS.has(t))) return "document";
  // Nomes colados, como st_cpfcnpjpagadororiginal_imod.
  if (tokens.some((t) => t.startsWith("cpf") || t.startsWith("cnpj"))) return "document";
  if (isBankField(tokens)) return "bank";
  return null;
}

function allSameDigit(digits: string): boolean {
  return /^(\d)\1+$/u.test(digits);
}

export function isValidCpf(raw: string): boolean {
  const d = raw.replace(/\D/gu, "");
  if (d.length !== 11 || allSameDigit(d)) return false;
  const calc = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
}

/**
 * CNPJ numérico ou alfanumérico (formato novo, a partir de 2026: 12 letras maiúsculas ou dígitos e 2 dígitos
 * verificadores). Cada caractere vale seu código ASCII menos 48 (A = 17), o que mantém os CNPJs numéricos iguais.
 */
export function isValidCnpj(raw: string): boolean {
  const d = raw.toUpperCase().replace(/[^0-9A-Z]/gu, "");
  if (!/^[0-9A-Z]{12}\d{2}$/u.test(d) || allSameDigit(d)) return false;
  const calc = (len: number) => {
    const weights = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let sum = 0;
    for (let i = 0; i < len; i++) sum += (d.charCodeAt(i) - 48) * weights[i];
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}

/** CPF: mantém só os 6 dígitos do meio (padrão usado pelo governo federal). */
export function maskCpf(raw: string): string {
  const d = raw.replace(/\D/gu, "");
  return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
}

/** CNPJ: mantém só a raiz parcial e a filial. */
export function maskCnpj(raw: string): string {
  const d = raw.toUpperCase().replace(/[^0-9A-Z]/gu, "");
  return `**.***.${d.slice(5, 8)}/${d.slice(8, 12)}-**`;
}

const FORMATTED_CPF = /(?<!\d)\d{3}\.\d{3}\.\d{3}-\d{2}(?!\d)/gu;
const FORMATTED_CNPJ = /(?<![0-9A-Z])[0-9A-Z]{2}\.[0-9A-Z]{3}\.[0-9A-Z]{3}\/[0-9A-Z]{4}-\d{2}(?![0-9A-Z])/gu;
// Sem pontuação, 12 letras maiúsculas ou dígitos e 2 dígitos (CNPJ numérico ou alfanumérico).
const RAW_14 = /(?<![0-9A-Z])[0-9A-Z]{12}\d{2}(?![0-9A-Z])/gu;
const RAW_11 = /(?<!\d)\d{11}(?!\d)/gu;

// Código de unidade consumidora de energia (N.NNN.NNN.NNN-NN, ex.: st_codenergia_imo): o final tem o formato de um CPF.
const CODIGO_ENERGIA = /^\s*\d\.\d{3}\.\d{3}\.\d{3}-\d{2}\s*$/u;

/**
 * CPF formatado colado a "dígito." faz parte de um número maior. No meio de um texto, só fica sem
 * máscara se não for um CPF válido, para não deixar passar um CPF escrito depois de um item de lista.
 */
function maskFormattedCpf(match: string, offset: number, text: string): string {
  const numeroMaior = /\d\.$/u.test(text.slice(Math.max(0, offset - 2), offset));
  return numeroMaior && !isValidCpf(match) ? match : maskCpf(match);
}

/** Mascara CPFs e CNPJs encontrados em qualquer texto livre. */
export function maskDocumentsInText(text: string): string {
  // O valor inteiro é um código de energia: nenhum CPF é escrito assim.
  if (CODIGO_ENERGIA.test(text)) return text;
  return (
    text
      .replace(FORMATTED_CNPJ, (m) => maskCnpj(m))
      .replace(FORMATTED_CPF, maskFormattedCpf)
      // Sem pontuação, só mascara se o dígito verificador bater, para não esconder telefones.
      .replace(RAW_14, (m) => (isValidCnpj(m) ? maskCnpj(m) : m))
      .replace(RAW_11, (m) => (isValidCpf(m) ? maskCpf(m) : m))
  );
}

function maskDocumentValue(value: unknown): unknown {
  if (value === null || value === undefined || value === "") return value;
  const text = String(value);
  const digits = text.replace(/\D/gu, "");
  if (digits.length === 11) return maskCpf(digits);
  if (digits.length === 14) return maskCnpj(digits);
  // CNPJ alfanumérico: 14 caracteres, com letras.
  const alfanumerico = text.toUpperCase().replace(/[^0-9A-Z]/gu, "");
  if (/^[0-9A-Z]{12}\d{2}$/u.test(alfanumerico)) return maskCnpj(alfanumerico);
  return MASK;
}

function maskBankValue(value: unknown): unknown {
  if (value === null || value === undefined || value === "") return value;
  if (typeof value === "object") return MASK;
  const text = String(value);
  // Mantém no máximo os 2 últimos caracteres para permitir conferência visual.
  return text.length > 4 ? `****${text.slice(-2)}` : MASK;
}

/** Máscara de um valor simples que está num campo classificado. */
function maskByKind(value: unknown, kind: SensitiveKind): unknown {
  if (kind === "document") return maskDocumentValue(value);
  if (kind === "bank") return maskBankValue(value);
  return value === null || value === "" ? value : MASK;
}

function maskObject(data: Record<string, unknown>, parentKind: SensitiveKind | null): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (FORBIDDEN_KEYS.has(key)) continue;
    // Dentro de um campo secreto, o nome do campo filho não enfraquece a máscara.
    const kind = parentKind === "secret" ? parentKind : (classifyField(key) ?? parentKind);
    if (value !== null && typeof value === "object") out[key] = maskSensitive(value, kind);
    else out[key] = kind ? maskByKind(value, kind) : maskSensitive(value, null);
  }
  return out;
}

/** Percorre recursivamente a resposta da API e devolve uma cópia mascarada. */
export function maskSensitive(data: unknown, parentKind: SensitiveKind | null = null): unknown {
  if (Array.isArray(data)) return data.map((item) => maskSensitive(item, parentKind));
  if (data !== null && typeof data === "object") return maskObject(data as Record<string, unknown>, parentKind);
  if (parentKind && (typeof data === "string" || typeof data === "number")) return maskByKind(data, parentKind);
  return typeof data === "string" ? maskDocumentsInText(data) : data;
}
