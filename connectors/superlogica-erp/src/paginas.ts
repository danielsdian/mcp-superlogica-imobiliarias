// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Coleta de todas as páginas das listagens da API Imobiliárias. A API não informa o total e corta
 * itensPorPagina num teto de 50 a 100, conforme a rota (suporte da Superlógica, 28/12/2026): é preciso
 * avançar pagina até vir uma página incompleta. Só faz as chamadas que recebe (GET, pelo cliente).
 */

import { naLista } from "./ferramentas/comum.js";

/** Aceito por todas as rotas; pedir mais que o teto de uma delas faria a parada na página incompleta errar. */
export const ITENS_POR_PAGINA_API = 50;
export const MAX_PAGINAS_API = 40;

export interface OpcoesPaginas {
  /** Campo que identifica o registro: serve para notar uma rota que repete a página. */
  idCampo: string;
  /** Só acima de 50 nas rotas conferidas com a API real. */
  itensPorPagina?: number;
  maxPaginas?: number;
  /** Para assim que achar o registro procurado, sem depender das páginas seguintes. */
  parar?: (item: unknown) => boolean;
}

export function itensDe(resposta: unknown): unknown[] | undefined {
  if (Array.isArray(resposta)) return resposta;
  const data = (resposta as { data?: unknown } | null)?.data;
  return Array.isArray(data) ? data : undefined;
}

const idDe = (item: unknown, campo: string): string | undefined => {
  const v = (item as Record<string, unknown> | null)?.[campo];
  return v === undefined || v === null || v === "" ? undefined : String(v);
};

/** Itens de uma página seguinte: erro no corpo não vale como página; 2xx sem data é a página vazia. */
function itensDaProxima(resposta: unknown): unknown[] | undefined {
  if (Array.isArray(resposta)) return resposta;
  if (!ehRegistro(resposta)) return undefined;
  const { status, data } = resposta as { status?: unknown; data?: unknown };
  const sucesso = String(status ?? "").startsWith("2");
  if (status !== undefined && !sucesso) return undefined;
  if (Array.isArray(data)) return data;
  return sucesso && semNada(data) ? [] : undefined;
}

/**
 * Devolve a resposta no formato da primeira página, com os registros de todas. Se parar antes do fim,
 * acrescenta avisoPaginacao. Uma primeira resposta sem lista (erro no corpo) volta como veio.
 */
export async function buscarTodasPaginas(
  buscar: (pagina: number, itensPorPagina: number) => Promise<unknown>,
  { idCampo, itensPorPagina = ITENS_POR_PAGINA_API, maxPaginas = MAX_PAGINAS_API, parar }: OpcoesPaginas,
): Promise<unknown> {
  const primeira = await buscar(1, itensPorPagina);
  let pagina = itensDe(primeira);
  if (!pagina) return primeira;

  const todos: unknown[] = [];
  const vistos = new Set<string>();
  let aviso: string | undefined;
  for (let numero = 1; ; numero++) {
    const novos = pagina.filter((item) => !vistos.has(idDe(item, idCampo) ?? ""));
    todos.push(...novos);
    for (const item of novos) {
      const id = idDe(item, idCampo);
      if (id !== undefined) vistos.add(id);
    }
    if ((parar && novos.some(parar)) || pagina.length < itensPorPagina) break;
    if (novos.length === 0) {
      // Página cheia do tamanho pedido e nada novo: a rota não avançou. Maior que o pedido, veio tudo.
      if (pagina.length === itensPorPagina)
        aviso = `Lista incompleta: a API repetiu a página anterior na página ${numero}.`;
      break;
    }
    if (numero === maxPaginas) {
      aviso = `Lista incompleta: o conector parou em ${maxPaginas} páginas de ${itensPorPagina} registros.`;
      break;
    }
    const proxima = itensDaProxima(await buscar(numero + 1, itensPorPagina));
    if (!proxima) {
      aviso = `Lista incompleta: a API não devolveu a página ${numero + 1}.`;
      break;
    }
    pagina = proxima;
  }

  const completa = naLista(primeira, () => todos);
  if (!aviso) return completa;
  return Array.isArray(completa)
    ? { data: completa, avisoPaginacao: aviso }
    : { ...(completa as object), avisoPaginacao: aviso };
}

const ehRegistro = (v: unknown) => v !== null && typeof v === "object" && !Array.isArray(v);
const semNada = (v: unknown) =>
  v === undefined || v === null || v === "" || (typeof v === "object" && Object.keys(v).length === 0);

/**
 * Só dá para contar uma lista de registros, ou uma resposta 2xx sem registros. Qualquer outro formato
 * vira erro: lido como lista vazia, o resumo diria zero com boleto em atraso.
 */
export function legivel(resposta: unknown): boolean {
  if (Array.isArray(resposta)) return resposta.every(ehRegistro);
  if (!ehRegistro(resposta)) return false;
  const { status, data } = resposta as { status?: unknown; data?: unknown };
  if (!String(status ?? "").startsWith("2")) return false;
  return Array.isArray(data) ? data.every(ehRegistro) : semNada(data);
}
