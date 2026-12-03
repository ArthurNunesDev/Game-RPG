// Atalhos Q/E/R/F: escolhidos pelo jogador no inventário e lembrados por herói (localStorage).

import { useCallback, useEffect, useRef, useState } from "react";
import { isUsableItem, loadQuickSlots, saveQuickSlots } from "./ArenaHud";
import type { Fighter } from "./fighters";

export function useQuickSlots(fighter: Fighter) {
  const [quickSlots, setQuickSlots] = useState<readonly (string | null)[]>([]);
  const fighterRef = useRef(fighter);
  fighterRef.current = fighter;

  // Só recarrega ao trocar de herói: a ficha atualizada (ex.: item gasto) mantém os atalhos.
  useEffect(() => {
    setQuickSlots(loadQuickSlots(fighterRef.current.id, fighterRef.current.sheet.inventory));
  }, [fighter.id]);

  const change = useCallback((recipe: (current: readonly (string | null)[]) => (string | null)[]) => {
    setQuickSlots((current) => {
      const next = recipe(current);
      saveQuickSlots(fighterRef.current.id, next, fighterRef.current.sheet.inventory);
      return next;
    });
  }, []);

  /** Coloca o item no atalho; se veio de outro atalho, troca os dois de lugar. */
  const assign = useCallback((slot: number, itemId: string, fromSlot: number | null = null) => {
    const item = fighterRef.current.sheet.inventory.find((entry) => entry.id === itemId);
    if (!item || !isUsableItem(item)) return;
    change((current) => {
      const next = current.map((id) => (id === itemId ? null : id));
      if (fromSlot !== null && fromSlot !== slot) next[fromSlot] = current[slot] ?? null;
      next[slot] = itemId;
      return next;
    });
  }, [change]);

  const unassign = useCallback((itemId: string) => change((current) => current.map((id) => (id === itemId ? null : id))), [change]);
  const clear = useCallback((slot: number) => change((current) => current.map((id, index) => (index === slot ? null : id))), [change]);

  return { quickSlots, assign, unassign, clear };
}
