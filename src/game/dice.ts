// Fórmulas de dados: termos NdM, números e atributos, somados ou subtraídos.
// Ex.: "1d20+FOR", "2d6+1d4+3", "1d8-1". Atributos viram modificador: floor((valor - 10) / 2).

import { ATTRIBUTE_INFO, ATTRIBUTES, type Attribute, type Attributes } from "./character/classes";

const MAX_TERMS = 8;
const MAX_DICE = 50;
const MAX_SIDES = 1000;

const ATTRIBUTE_BY_SHORT = new Map<string, Attribute>(ATTRIBUTES.map((key) => [ATTRIBUTE_INFO[key].short, key]));

export type DiceTerm =
  | { readonly kind: "dice"; readonly sign: 1 | -1; readonly count: number; readonly sides: number }
  | { readonly kind: "flat"; readonly sign: 1 | -1; readonly value: number }
  | { readonly kind: "attribute"; readonly sign: 1 | -1; readonly attribute: Attribute };

export class DiceFormulaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DiceFormulaError";
  }
}

export function attributeModifier(value: number): number {
  return Math.floor((value - 10) / 2);
}

export function parseDiceFormula(formula: string): DiceTerm[] {
  const source = formula.replace(/\s+/g, "").toUpperCase();
  if (!source) throw new DiceFormulaError("Fórmula vazia.");
  const tokens = source.match(/[+-]?[^+-]+/g);
  if (!tokens || tokens.join("") !== source) throw new DiceFormulaError("Fórmula inválida.");
  if (tokens.length > MAX_TERMS) throw new DiceFormulaError(`Use no máximo ${MAX_TERMS} termos.`);

  return tokens.map((token) => {
    const sign: 1 | -1 = token.startsWith("-") ? -1 : 1;
    const body = token.replace(/^[+-]/, "");
    const dice = body.match(/^(\d{0,2})D(\d{1,4})$/);
    if (dice) {
      const count = dice[1] ? Number(dice[1]) : 1;
      const sides = Number(dice[2]);
      if (count < 1 || count > MAX_DICE || sides < 2 || sides > MAX_SIDES) {
        throw new DiceFormulaError("Quantidade ou faces de dados fora do limite.");
      }
      return { kind: "dice", sign, count, sides };
    }
    if (/^\d{1,4}$/.test(body)) return { kind: "flat", sign, value: Number(body) };
    const attribute = ATTRIBUTE_BY_SHORT.get(body);
    if (attribute) return { kind: "attribute", sign, attribute };
    throw new DiceFormulaError(`Termo desconhecido: "${body}". Use dados (2d6), números ou FOR, DES, CON, INT, SAB.`);
  });
}

export function isValidFormula(formula: string): boolean {
  if (!formula.trim()) return true;
  try {
    parseDiceFormula(formula);
    return true;
  } catch {
    return false;
  }
}

export interface DiceRoll {
  readonly formula: string;
  readonly total: number;
  readonly rolls: ReadonlyArray<{ readonly sides: number; readonly value: number }>;
  readonly modifier: number;
  /** Todos os dados de d20 tiraram 20. */
  readonly critical: boolean;
  /** Todos os dados de d20 tiraram 1. */
  readonly fumble: boolean;
}

export function rollFormula(formula: string, attributes?: Attributes, random: () => number = Math.random): DiceRoll {
  const terms = parseDiceFormula(formula);
  const rolls: Array<{ sides: number; value: number }> = [];
  let modifier = 0;
  let total = 0;

  for (const term of terms) {
    if (term.kind === "dice") {
      for (let i = 0; i < term.count; i += 1) {
        const value = Math.floor(random() * term.sides) + 1;
        rolls.push({ sides: term.sides, value });
        total += term.sign * value;
      }
    } else {
      const value = term.kind === "flat" ? term.value : attributes ? attributeModifier(attributes[term.attribute]) : 0;
      modifier += term.sign * value;
      total += term.sign * value;
    }
  }

  const d20s = rolls.filter((roll) => roll.sides === 20);
  return {
    formula,
    total,
    rolls,
    modifier,
    critical: d20s.length > 0 && d20s.every((roll) => roll.value === 20),
    fumble: d20s.length > 0 && d20s.every((roll) => roll.value === 1),
  };
}
