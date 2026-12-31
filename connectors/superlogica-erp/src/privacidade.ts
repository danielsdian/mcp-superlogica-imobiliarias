// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * O que a API devolve e o modelo não precisa ver, além do que a máscara do núcleo cobre: o
 * identificador de sessão do envelope, o login e as permissões de usuários do ERP, o INSS/PIS de
 * favorecidos e o link com hash para a foto de uma pessoa. Aplicado na leitura, antes de qualquer
 * ferramenta, resumo ou relatório.
 */

/** O que passa de um usuário do ERP em qualquer rota: só quem fez a ação (ID e apelido). */
const CAMPOS_DE_USUARIO_PERMITIDOS = new Set(["id_usuario_usu", "st_apelido_usu"]);

/** No histórico de manutenção, o e-mail é a única identificação do autor que a API dá. */
const ROTA_COM_EMAIL_DO_AUTOR = "/manutencoes/historico";

const CAMPO_OCULTO = [
  // Permissões: acesso[1060], acesso_geral e os grupos.
  /^acesso(\[|_geral$)/iu,
  /^usuario_grupos$/iu,
  // Número de INSS/PIS (identificador de governo).
  /^st_(inss|pis|nit)_/iu,
  // Endereço público de download da foto, com hash.
  /^st_fotourl_/iu,
];

function oculto(campo: string, rota?: string): boolean {
  if (CAMPO_OCULTO.some((p) => p.test(campo))) return true;
  if (!campo.endsWith("_usu") || CAMPOS_DE_USUARIO_PERMITIDOS.has(campo)) return false;
  return !(campo === "st_email_usu" && rota === ROTA_COM_EMAIL_DO_AUTOR);
}

function filtrar(valor: unknown, rota?: string): unknown {
  if (Array.isArray(valor)) return valor.map((item) => filtrar(item, rota));
  if (valor === null || typeof valor !== "object") return valor;
  return Object.fromEntries(
    Object.entries(valor)
      .filter(([campo]) => !oculto(campo, rota))
      .map(([campo, v]) => [campo, filtrar(v, rota)]),
  );
}

/** Tira a "session" do envelope e os campos acima em qualquer nível. */
export function semDadosDeAcesso(resposta: unknown, rota?: string): unknown {
  if (resposta === null || typeof resposta !== "object" || Array.isArray(resposta)) return filtrar(resposta, rota);
  const { session: _session, ...resto } = resposta as Record<string, unknown>;
  return filtrar(resto, rota);
}
