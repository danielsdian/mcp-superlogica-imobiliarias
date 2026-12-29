// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { describe, expect, it } from "vitest";
import { mockFetch } from "../../../test-utils/helpers.js";
import { SuperlogicaClient } from "../src/client.js";
import { FERRAMENTAS_IMOBILIARIA } from "../src/ferramentas/imobiliaria.js";
import { semDadosDeAcesso } from "../src/privacidade.js";
import { SL } from "./fixtures.js";

/** Formato visto na API, com valores inventados. */
const evento = {
  id_historico_hvi: "1",
  st_texto_hvi: "Status alterado.",
  id_usuario_usu: "7",
  st_apelido_usu: "Fulano",
  st_nome_usu: "login@example.com",
  st_email_usu: "login@example.com",
  st_authtype_usu: "site",
  st_acesso_usu: "[]",
  fl_usuariodesativado_usu: "0",
  "acesso[1060]": "1",
  usuario_grupos: [{ st_nome_grpu: "Grupo", id_usuario_usu: "7" }],
};

const permitido = {
  id_historico_hvi: "1",
  st_texto_hvi: "Status alterado.",
  id_usuario_usu: "7",
  st_apelido_usu: "Fulano",
};

describe("semDadosDeAcesso", () => {
  it("tira a session, o login e as permissões, em qualquer nível", () => {
    const resposta = { status: "200", session: "abc", data: [{ ...evento, filhos: [evento] }] };
    expect(semDadosDeAcesso(resposta)).toEqual({
      status: "200",
      data: [{ ...permitido, filhos: [permitido] }],
    });
  });

  it("tira o INSS/PIS e o link da foto, sem mexer em retenções e permissões de outro nome", () => {
    const pessoa = {
      acesso_geral: "1",
      acessovistoonline: "1",
      st_inss_fav: "00000000000",
      st_fotourl_pes: "https://exemplo.test/foto?hash=abc",
      fl_reterpis_pes: "0",
      vl_inss_mov: "10.00",
    };
    expect(semDadosDeAcesso([pessoa])).toEqual([
      { acessovistoonline: "1", fl_reterpis_pes: "0", vl_inss_mov: "10.00" },
    ]);
  });

  it("só no histórico de manutenção mantém o e-mail de quem alterou, sem máscara", async () => {
    const alteracao = { id_historico_mhis: "1", st_email_usu: "autor@example.com", st_nome_usu: "login@example.com" };
    const cliente = () => new SuperlogicaClient({ ...SL, timeoutMs: 1_000 }, mockFetch({ data: [alteracao] }));
    await expect(cliente().get("/manutencoes/historico")).resolves.toEqual({
      data: [{ id_historico_mhis: "1", st_email_usu: "autor@example.com" }],
    });
    for (const resposta of [cliente().get("/contratos/historico"), cliente().getFinanceiro("/fornecedores")])
      await expect(resposta).resolves.toEqual({ data: [{ id_historico_mhis: "1" }] });
  });

  it("devolve valores simples sem mudança", () => {
    expect(semDadosDeAcesso(null)).toBeNull();
    expect(semDadosDeAcesso("texto")).toBe("texto");
  });

  it("o cliente filtra as duas APIs", async () => {
    const corpo = { status: "200", session: "abc", data: [evento] };
    const esperado = { status: "200", data: [permitido] };
    const cfg = { ...SL, timeoutMs: 1_000 };
    await expect(new SuperlogicaClient(cfg, mockFetch(corpo)).get("/vistorias/historico")).resolves.toEqual(esperado);
    await expect(new SuperlogicaClient(cfg, mockFetch(corpo)).getFinanceiro("/fornecedores")).resolves.toEqual(
      esperado,
    );
  });
});

describe("detalhar_vistoria", () => {
  const ferramenta = FERRAMENTAS_IMOBILIARIA.find((t) => t.name === "detalhar_vistoria");

  it("no histórico, só devolve os campos permitidos", () => {
    const data = { status: "200", data: [{ ...permitido, campo_novo_da_api: "x" }] };
    expect(ferramenta?.transform?.(data, { dado: "historico" })).toEqual({ status: "200", data: [permitido] });
  });

  it("nos modelos, não recorta os campos", () => {
    const data = { status: "200", data: [{ id_modelo_vmo: "1", st_nome_vmo: "Modelo" }] };
    expect(ferramenta?.transform?.(data, { dado: "modelos" })).toEqual(data);
  });
});
