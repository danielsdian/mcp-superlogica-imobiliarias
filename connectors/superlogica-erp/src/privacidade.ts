// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * O que a API devolve e o modelo não precisa ver, além do que a máscara do núcleo cobre: o
 * identificador de sessão do envelope, o login e as permissões de usuários do ERP, o INSS/PIS de
 * favorecidos e o link com hash para a foto de uma pessoa. Aplicado na leitura, antes de qualquer
 * ferramenta, resumo ou relatório.
 */

/**
 * O que passa de um usuário do ERP: só quem fez a ação (ID, apelido e, no histórico de manutenção,
 * o e-mail, que é a única identificação que a API dá ali).
 */
const CAMPOS_DE_USUARIO_PERMITIDOS = new Set(["id_usuario_usu", "st_apelido_usu", "st_email_usu"]);

const CAMPO_OCULTO = [
  // Permissões: acesso[1060], acesso_geral e os grupos.
  /^acesso(\[|_geral$)/i,
  /^usuario_grupos$/i,
  // Número de INSS/PIS (identificador de governo).
  /^st_(inss|pis|nit)_/i,
  // Endereço público de download da foto, com hash.
  /^st_fotourl_/i,
];

const oculto = (campo: string) =>
  (campo.endsWith("_usu") && !CAMPOS_DE_USUARIO_PERMITIDOS.has(campo)) || CAMPO_OCULTO.some((p) => p.test(campo));

function filtrar(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(filtrar);
  if (valor === null || typeof valor !== "object") return valor;
  return Object.fromEntries(
    Object.entries(valor)
      .filter(([campo]) => !oculto(campo))
      .map(([campo, v]) => [campo, filtrar(v)]),
  );
}

/** Tira a "session" do envelope e os campos acima em qualquer nível. */
export function semDadosDeAcesso(resposta: unknown): unknown {
  if (resposta === null || typeof resposta !== "object" || Array.isArray(resposta)) return filtrar(resposta);
  const { session: _session, ...resto } = resposta as Record<string, unknown>;
  return filtrar(resto);
}
