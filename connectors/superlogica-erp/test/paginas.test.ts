// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
import { describe, expect, it, vi } from "vitest";
import { buscarTodasPaginas } from "../src/paginas.js";

const registros = (de: number, quantos: number) => Array.from({ length: quantos }, (_, i) => ({ id: String(de + i) }));
const envelope = (data: unknown[]) => ({ status: "200", session: "abc", data });
const opcoes = { idCampo: "id", itensPorPagina: 2 };

/** Devolve a resposta da página pedida (a partir de 1). */
const api = (...paginas: unknown[]) => vi.fn(async (pagina: number) => paginas[pagina - 1]);

describe("buscarTodasPaginas", () => {
  it("avança até a página incompleta e junta tudo, sem a session", async () => {
    const buscar = api(envelope(registros(1, 2)), envelope(registros(3, 1)));
    expect(await buscarTodasPaginas(buscar, opcoes)).toEqual({ status: "200", data: registros(1, 3) });
    expect(buscar).toHaveBeenCalledTimes(2);
    expect(buscar).toHaveBeenLastCalledWith(2, 2);
  });

  it("para na página vazia e aceita lista direta", async () => {
    const buscar = api(registros(1, 2), []);
    expect(await buscarTodasPaginas(buscar, opcoes)).toEqual(registros(1, 2));
    expect(buscar).toHaveBeenCalledTimes(2);
  });

  it("para quando a rota repete a página, sem duplicar, e avisa", async () => {
    const buscar = api(envelope(registros(1, 2)), envelope(registros(1, 2)));
    expect(await buscarTodasPaginas(buscar, opcoes)).toEqual({
      status: "200",
      data: registros(1, 2),
      avisoPaginacao: expect.stringContaining("repetiu"),
    });
    expect(buscar).toHaveBeenCalledTimes(2);
  });

  it("não avisa quando a rota ignora o limite e devolve tudo de novo", async () => {
    const buscar = api(envelope(registros(1, 3)), envelope(registros(1, 3)));
    expect(await buscarTodasPaginas(buscar, opcoes)).toEqual({ status: "200", data: registros(1, 3) });
  });

  it("não aceita página seguinte com status de erro, mesmo com data, e aceita 2xx sem data como fim", async () => {
    const falha = api(envelope(registros(1, 2)), { status: "500", data: [] });
    expect(await buscarTodasPaginas(falha, opcoes)).toMatchObject({
      avisoPaginacao: expect.stringContaining("página 2"),
    });
    const fim = api(envelope(registros(1, 2)), { status: "200" });
    expect(await buscarTodasPaginas(fim, opcoes)).toEqual({ status: "200", data: registros(1, 2) });
  });

  it("para na página que traz o registro procurado", async () => {
    const buscar = api(envelope(registros(1, 2)));
    await buscarTodasPaginas(buscar, { ...opcoes, parar: (i) => (i as { id: string }).id === "1" });
    expect(buscar).toHaveBeenCalledTimes(1);
  });

  it("avisa quando para no limite de páginas", async () => {
    const buscar = api(envelope(registros(1, 2)), envelope(registros(3, 2)));
    const r = await buscarTodasPaginas(buscar, { ...opcoes, maxPaginas: 2 });
    expect(r).toMatchObject({ data: registros(1, 4), avisoPaginacao: expect.stringContaining("2 páginas") });
  });

  it("avisa quando uma página seguinte volta com erro no corpo", async () => {
    const buscar = api(registros(1, 2), { status: "500", msg: "erro" });
    expect(await buscarTodasPaginas(buscar, opcoes)).toEqual({
      data: registros(1, 2),
      avisoPaginacao: expect.stringContaining("página 2"),
    });
  });

  it("devolve como veio uma primeira resposta sem lista", async () => {
    const erro = { status: "500", msg: "erro" };
    expect(await buscarTodasPaginas(api(erro), opcoes)).toBe(erro);
  });
});
