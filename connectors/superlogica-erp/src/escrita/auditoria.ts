// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Registro de auditoria das escritas. Cada evento é uma linha JSON:
 * - sempre em stderr, com o prefixo "[auditoria]" (em stdio, o stdout é o canal do MCP);
 * - e, se SUPERLOGICA_AUDITORIA_ARQUIVO estiver definida, acrescentada a esse arquivo (JSON Lines,
 *   permissão 600). O arquivo é a única coisa que o servidor grava em disco.
 *
 * O registro não guarda dado pessoal em texto aberto: todo texto vira tamanho + hash, para provar o que
 * foi enviado sem repetir o conteúdo. Só vão como estão os IDs, flags, datas, valores, números e taxas
 * (ID_, FL_, DT_, VL_, NM_, TX_) que não tenham letras.
 * A gravação no ERP só acontece se o registro da tentativa for escrito: se o arquivo falhar, a
 * escrita é recusada.
 */

import { createHash } from "node:crypto";
import {
  AuditoriaEscrita,
  type Escritor,
  type EventoAuditoria,
  type RegistroBase,
} from "@mcp-imobiliarias/core/escrita.js";
import { maskSensitive } from "@mcp-imobiliarias/core/mask.js";
import type { CorpoEscrita } from "./cliente.js";

export type { Escritor, EventoAuditoria };

export interface RegistroAuditoria extends RegistroBase {
  campos?: Record<string, unknown>;
  hashCorpo?: string;
}

/** Campos da Superlógica que guardam ID, flag, data, valor, número ou taxa. */
const CHAVE_ABERTA = /^(ID_|FL_|DT_|VL_|NM_|TX_|VALOR$|VENCIMENTO)/iu;
/** Mesmo nesses campos, texto com letra é resumido: há corpos sem documentação, com nomes livres. */
const VALOR_ABERTO = /^[\d.,:/ -]{0,32}$/u;

/** Resume o corpo para o log: textos viram tamanho e hash; o resto passa pela máscara LGPD. */
export function resumirCorpo(corpo: CorpoEscrita): Record<string, unknown> {
  return maskSensitive(resumir(corpo)) as Record<string, unknown>;
}

function resumir(obj: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, resumirValor(k, v)]));
}

function resumirValor(chave: string, v: unknown): unknown {
  if (typeof v === "string") {
    if (CHAVE_ABERTA.test(chave) && VALOR_ABERTO.test(v)) return v;
    return { tamanho: v.length, sha256: createHash("sha256").update(v).digest("hex").slice(0, 16) };
  }
  if (Array.isArray(v)) return v.map((item) => resumirValor(chave, item));
  if (v !== null && typeof v === "object") return resumir(v as Record<string, unknown>);
  return v;
}

export class Auditoria extends AuditoriaEscrita<RegistroAuditoria> {
  constructor(
    operador: string,
    arquivo?: string,
    stderr?: Escritor,
    anexar?: (arquivo: string, linha: string) => void,
    agora?: () => Date,
  ) {
    super("superlogica-erp", operador, arquivo, stderr, anexar, agora);
  }
}
