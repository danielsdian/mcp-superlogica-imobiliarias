// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/** Casos de borda de consultar_situacao_imovel e consultar_situacao_pessoa: buscas ambíguas, formatos e partes que falham. */

import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import { routeFetch } from "../../../test-utils/helpers.js";
import { escalares, lista } from "../src/resumos.js";
import { createErpServer } from "../src/server.js";
import { ERP_CONFIG } from "./fixtures.js";

async function chamar(fetch: ReturnType<typeof routeFetch>, name: string, args: Record<string, unknown>) {
  const server = createErpServer(ERP_CONFIG, fetch);
  const client = new Client({ name: "teste", version: "0.0.0" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  const r = await client.callTool({ name, arguments: args });
  return JSON.parse((r.content as Array<{ text: string }>)[0].text);
}

const embrulhar = (data: unknown[]) => ({ status: "200", data });

describe("lista e escalares", () => {
  it("lista aceita os dois formatos e descarta o que não é registro", () => {
    expect(lista(null)).toEqual([]);
    expect(lista("texto")).toEqual([]);
    expect(lista({ data: "não é lista" })).toEqual([]);
    expect(lista([1, null, [2], { a: 1 }])).toEqual([{ a: 1 }]);
    expect(lista({ data: [{ b: 2 }] })).toEqual([{ b: 2 }]);
  });

  it("escalares tira listas, objetos e campos *_formatado", () => {
    expect(escalares({ a: 1, b: null, c: { x: 1 }, d: [1], nome_formatado: "<b>x</b>" })).toEqual({ a: 1, b: null });
  });
});

describe("consultar_situacao_pessoa", () => {
  const PESSOA = { id_pessoa_pes: "35", st_nome_pes: "Fulana Exemplo", id_sacado_sac: "0" };

  it("pelo ID: sem cadastro de cliente, não busca cobranças; contratos sem lista de pessoas valem", async () => {
    const fetch = routeFetch([
      [/\/pessoas\?id=35/u, embrulhar([{ id_pessoa_pes: "99" }, PESSOA])],
      [/\/contratos\?/u, embrulhar([{ id_contrato_con: "1" }])],
      [/\/imoveis\?/u, embrulhar([{ id_imovel_imo: "5", st_identificador_imo: "CA0005" }])],
      [/\/imoveisdespesa\?/u, embrulhar([{ id_proprietariodebito_imod: "35", vl_valor_imod: "-10" }])],
    ]);
    const r = await chamar(fetch, "consultar_situacao_pessoa", { id: 35 });
    expect(r.pessoa).toMatchObject({ id_pessoa_pes: "35", link_erp: expect.stringContaining("/pessoas/id/35") });
    expect(r.cobrancasPendentes).toEqual({ total: 0, aviso: "pessoa sem cadastro de cliente (id_sacado_sac) no ERP" });
    expect(r.contratosComoInquilino.total).toBe(1);
    expect(r.imoveisComoProprietario.total).toBe(1);
    expect(r.repassesPendentes.total).toBe(1);
    expect(fetch.mock.calls.some(([u]) => String(u).includes("/cobrancas"))).toBe(false);
  });

  it("pelo ID que não existe: pessoa não encontrada", async () => {
    const fetch = routeFetch([[/\/pessoas\?/u, embrulhar([])]]);
    expect(await chamar(fetch, "consultar_situacao_pessoa", { id: 1 })).toEqual({ erro: "Pessoa não encontrada." });
  });

  it("pelo nome com um só resultado, usa esse mesmo sem nome igual", async () => {
    const fetch = routeFetch([[/\/pessoas\?/u, embrulhar([PESSOA])]]);
    const r = await chamar(fetch, "consultar_situacao_pessoa", { nome: "fulana" });
    expect(r.pessoa.id_pessoa_pes).toBe("35");
  });

  it("pelo nome com vários resultados: escolhe o nome exato ou devolve candidatos", async () => {
    const varios = [PESSOA, { id_pessoa_pes: "36", st_nome_pes: "Fulana Exemplo Filha" }, { id_pessoa_pes: "37" }];
    const fetch = routeFetch([[/\/pessoas\?/u, embrulhar(varios)]]);
    expect((await chamar(fetch, "consultar_situacao_pessoa", { nome: " fulana exemplo " })).pessoa.id_pessoa_pes).toBe(
      "35",
    );
    const ambiguo = await chamar(fetch, "consultar_situacao_pessoa", { nome: "Fulana" });
    expect(ambiguo.erro).toBe("Mais de uma pessoa encontrada.");
    expect(ambiguo.candidatos).toHaveLength(3);
  });
});

describe("consultar_situacao_imovel", () => {
  const IMOVEL = { id_imovel_imo: "183", st_identificador_imo: "AP0038" };

  it("pelo código sem resultado: não encontrado e sem lista de parecidos", async () => {
    const fetch = routeFetch([[/\/imoveis\?/u, embrulhar([{ id_imovel_imo: "1" }])]]);
    const r = await chamar(fetch, "consultar_situacao_imovel", { codigo: "XX9999" });
    expect(r.erro).toBe("Imóvel não encontrado com esse código ou ID.");
    expect(r.parecidos).toEqual([{ id_imovel_imo: "1" }]);
    const vazio = routeFetch([[/\/imoveis\?/u, embrulhar([])]]);
    expect(await chamar(vazio, "consultar_situacao_imovel", { codigo: "XX9999" })).toEqual({
      erro: "Imóvel não encontrado com esse código ou ID.",
    });
  });

  it("com um mês no teto de vistorias, devolve a do imóvel com aviso, ou erro se ela não apareceu", async () => {
    const cheia = Array.from({ length: 50 }, (_, i) => ({
      id_vistoria_vis: String(i + 1),
      id_imovel_vis: i === 0 ? "183" : "900",
      dt_vistoria_vis: "01/02/2026",
    }));
    const rotas = (vistorias: unknown[]) =>
      routeFetch([
        [/\/imoveis\?/u, embrulhar([IMOVEL])],
        [/\/contratos\?/u, embrulhar([])],
        [/\/imoveisdespesa\?/u, embrulhar([])],
        [/\/manutencoes\?/u, embrulhar([])],
        [/\/vistorias\?/u, embrulhar(vistorias)],
      ]);
    const achou = await chamar(rotas(cheia), "consultar_situacao_imovel", { id: 183 });
    expect(achou.ultimaVistoria).toMatchObject({
      id_vistoria_vis: "1",
      aviso: expect.stringContaining("atingidos em"),
    });
    const nao = await chamar(rotas(cheia.slice(1).concat(cheia[1])), "consultar_situacao_imovel", { id: 183 });
    expect(nao.ultimaVistoria).toEqual({ erro: expect.stringContaining("Lista incompleta") });
  });

  it("as cobranças do resumo não levam chave de acesso, token nem Pix", async () => {
    const boleto = {
      id_recebimento_recb: "1",
      st_accesskeycr_recb: "chave",
      st_token_recb: "t",
      st_pix_recb: "p",
      link_2via_json: "j",
    };
    const fetch = routeFetch([
      [/\/imoveis\?/u, embrulhar([IMOVEL])],
      [/\/contratos\?/u, embrulhar([{ id_contrato_con: "7", id_imovel_imo: "183" }])],
      [/\/cobrancas\?/u, { status: "200", data: [[boleto]] }],
    ]);
    const r = await chamar(fetch, "consultar_situacao_imovel", { id: 183 });
    expect(r.cobrancasPendentes).toEqual({ total: 1, itens: [{ id_recebimento_recb: "1" }] });
  });

  it("vários contratos ativos, vistoria pelo id_imovel_imo e manutenção sem situação", async () => {
    const fetch = routeFetch([
      [/\/imoveis\?/u, embrulhar([IMOVEL])],
      [
        /\/contratos\?/u,
        embrulhar([
          { id_contrato_con: "1", id_imovel_imo: "183" },
          { id_contrato_con: "2", id_imovel_imo: "183", inquilinos: [] },
        ]),
      ],
      [/\/imoveisdespesa\?/u, embrulhar([{ vl_valor_imod: "5" }])],
      [/\/manutencoes\?/u, embrulhar([{ id_manutencao_man: "9", id_imovel_imo: "183", dt_criacao_man: "x" }])],
      [/\/vistorias\?/u, embrulhar([{ id_vistoria_vis: "3", id_imovel_imo: "183", dt_vistoria_vis: "01/02/2026" }])],
      [/\/cobrancas\?/u, embrulhar([])],
    ]);
    const r = await chamar(fetch, "consultar_situacao_imovel", { id: 183 });
    expect(r.proprietarios).toBeUndefined();
    expect(r.contratoAtivo).toMatchObject({ id_contrato_con: "1" });
    expect(r.contratoAtivo.inquilinos).toBeUndefined();
    expect(r.outrosContratosAtivos).toEqual([{ id_contrato_con: "2", id_imovel_imo: "183" }]);
    expect(r.manutencoes.emAberto.total).toBe(1);
    expect(r.repassesPendentes.total).toBe(1);
    expect(r.ultimaVistoria).toMatchObject({ id_vistoria_vis: "3" });
  });

  it("sem contrato ativo, ou com a leitura de contratos falhando, as outras partes seguem", async () => {
    const semContrato = routeFetch([
      [/\/imoveis\?/u, embrulhar([IMOVEL])],
      [/\/contratos\?/u, embrulhar([])],
      [/\/imoveisdespesa\?/u, embrulhar([])],
      [/\/manutencoes\?/u, embrulhar([])],
      [/\/vistorias\?/u, embrulhar([])],
    ]);
    const r = await chamar(semContrato, "consultar_situacao_imovel", { codigo: "ap0038" });
    expect(r.contratoAtivo).toBe("nenhum contrato ativo");
    expect(r.cobrancasPendentes).toEqual({ total: 0 });
    expect(r.ultimaVistoria).toBe("nenhuma vistoria nos últimos 5 anos");

    const falhando = routeFetch([[/\/imoveis\?/u, embrulhar([IMOVEL])]]);
    const f = await chamar(falhando, "consultar_situacao_imovel", { id: 183 });
    expect(f.contratoAtivo).toEqual({ erro: expect.any(String) });
    expect(f.outrosContratosAtivos).toBeUndefined();
    expect(f.cobrancasPendentes).toEqual({ total: 0 });
  });
});

describe("listagem que o conector não lê", () => {
  const rotas = (cobrancas: unknown) =>
    routeFetch([
      [/\/imoveis\?/u, embrulhar([{ id_imovel_imo: "183", st_identificador_imo: "AP0038" }])],
      [/\/contratos\?/u, embrulhar([{ id_contrato_con: "1", id_imovel_imo: "183" }])],
      [/\/cobrancas\?/u, cobrancas],
    ]);
  const pendentes = async (cobrancas: unknown) =>
    (await chamar(rotas(cobrancas), "consultar_situacao_imovel", { id: 183 })).cobrancasPendentes;

  it.each([
    ["registros num objeto", { status: "200", data: { "1": { id_recebimento_recb: "1" } } }],
    ["duas listas dentro da lista", { status: "200", data: [[{ id_recebimento_recb: "1" }], []] }],
    ["erro no corpo sem data", { status: "500", msg: "falhou" }],
    ["erro no corpo com data vazia", { status: "500", data: [] }],
    ["texto no lugar do envelope", "indisponível"],
  ])("%s: avisa em vez de dizer zero cobranças", async (_caso, resposta) => {
    const r = await pendentes(resposta);
    expect(r.total).toBeUndefined();
    expect(r.erro).toMatch(/\/cobrancas num formato que o conector não lê/u);
  });

  it("lê os boletos que a API devolve numa lista dentro da lista", async () => {
    const r = await pendentes({ status: "200", data: [[{ id_recebimento_recb: "1" }]] });
    expect(r).toMatchObject({ total: 1, itens: [{ id_recebimento_recb: "1" }] });
  });

  it.each([
    ["sem data", { status: "200" }],
    ["data vazia", { status: "200", data: [] }],
    ["lista interna vazia", { status: "200", data: [[]] }],
  ])("resposta 2xx %s continua sendo zero", async (_caso, resposta) => {
    expect(await pendentes(resposta)).toEqual({ total: 0 });
  });
});
