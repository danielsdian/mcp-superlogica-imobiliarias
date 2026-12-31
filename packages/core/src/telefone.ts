// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Normalização de telefones para comparar a agenda do Google com o cadastro do ERP.
 *
 * Os dois lados guardam o mesmo número de jeitos diferentes: "(19) 99999-0000",
 * "+55 19 99999-0000", "019 99999 0000", "1999990000" (sem o nono dígito, como em
 * cadastros antigos). A chave de comparação ignora formatação, DDI 55, zero de
 * tronco e o nono dígito do celular, que é a forma mais comum de divergência.
 */

export interface TelefoneNormalizado {
  /** Número em E.164 (+5519999990000) quando dá para deduzir país e DDD; senão, só os dígitos. */
  e164?: string;
  /** Chave de comparação: para o Brasil, "55" + DDD + 8 últimos dígitos. */
  chave: string;
  /** true quando o número não tem DDD (8 ou 9 dígitos): só compara pelos 8 últimos dígitos. */
  semDdd: boolean;
}

/** Prefixos não geográficos (0800, 0300, 0500, 0900): não têm DDD nem E.164. */
export const NAO_GEOGRAFICO = /^0[3589]00/u;

/** Separa um campo com vários números ("(19) 3333-0000 / (19) 99999-0000", um por linha). */
export function separarTelefones(texto: string): string[] {
  return texto
    .split(/[\r\n,;/|]|\b(?:e|ou)\b/iu)
    .map((t) => t.trim())
    .filter((t) => t.replace(/\D/gu, "").length >= 8);
}

/**
 * Número escrito sem DDI: devolve o resultado, quando não há o que completar (0800 e afins, ou sem DDD),
 * ou os dígitos, com o 55 na frente quando têm DDD.
 */
function semDdi(digitos: string): TelefoneNormalizado | string {
  // 0800 e afins: compara pelo número inteiro, sem virar DDD 80.
  if (NAO_GEOGRAFICO.test(digitos)) return { chave: digitos, semDdd: false };
  // Zero de tronco ("019 99999-0000").
  const limpo = digitos.length >= 11 && digitos.startsWith("0") ? digitos.replace(/^0+/u, "") : digitos;
  if (limpo.length === 8 || limpo.length === 9) return { chave: limpo.slice(-8), semDdd: true };
  return limpo.length === 10 || limpo.length === 11 ? `55${limpo}` : limpo;
}

/** Recebe os dígitos já com o DDI e monta o E.164 quando são 55 + DDD (2) + 8 ou 9 dígitos. */
function comDdi(digitos: string): TelefoneNormalizado {
  if (!digitos.startsWith("55") || (digitos.length !== 12 && digitos.length !== 13)) {
    return { chave: digitos, semDdd: false };
  }
  const ddd = digitos.slice(2, 4);
  const assinante = digitos.slice(4);
  // Celular antigo sem o nono dígito (começa com 6 a 9 e tem 8 dígitos): completa no E.164.
  const completo = assinante.length === 8 && /^[6-9]/u.test(assinante) ? `9${assinante}` : assinante;
  return { e164: `+55${ddd}${completo}`, chave: `55${ddd}${assinante.slice(-8)}`, semDdd: false };
}

/** Normaliza um número (formato brasileiro por padrão). Devolve undefined se não parecer telefone. */
export function normalizarTelefone(texto: string): TelefoneNormalizado | undefined {
  const bruto = texto.trim();
  let digitos = bruto.replace(/\D/gu, "");
  if (digitos.length < 8 || digitos.length > 15) return undefined;

  const internacional = bruto.startsWith("+") || digitos.startsWith("00");
  if (digitos.startsWith("00")) digitos = digitos.slice(2);

  if (!internacional) {
    const nacional = semDdi(digitos);
    return typeof nacional === "string" ? comDdi(nacional) : nacional;
  }
  // Número de outro país: compara pelo número inteiro.
  if (!digitos.startsWith("55")) return { e164: `+${digitos}`, chave: digitos, semDdd: false };
  return comDdi(digitos);
}

/** true se os dois números são o mesmo (pela chave, ou pelos 8 últimos dígitos quando um não tem DDD). */
export function mesmoTelefone(a: TelefoneNormalizado, b: TelefoneNormalizado): boolean {
  if (a.semDdd || b.semDdd) return a.chave.slice(-8) === b.chave.slice(-8);
  return a.chave === b.chave;
}
