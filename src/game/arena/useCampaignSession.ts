// Sala de campanha ("c-<id>"): carrega a campanha e acompanha o estado da sessão ao vivo.
// Quem não participa da campanha (ou está sem conta) simplesmente não recebe nada.

import { useEffect, useState } from "react";
import { getCampaign, subscribeCampaign, type Campaign } from "../../lib/campaigns";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function campaignIdFromRoom(room: string): string | null {
  const id = room.startsWith("c-") ? room.slice(2) : "";
  return UUID.test(id) ? id : null;
}

export function useCampaignSession(room: string, userId: string | null) {
  const campaignId = campaignIdFromRoom(room);
  const [campaign, setCampaign] = useState<Campaign | null>(null);

  useEffect(() => {
    setCampaign(null);
    if (!campaignId || !userId) return undefined;
    let active = true;
    const load = () => {
      getCampaign(campaignId)
        .then((loaded) => {
          if (active) setCampaign(loaded);
        })
        .catch(() => {
          if (active) setCampaign(null);
        });
    };
    load();
    // O mestre abrindo ou fechando a sessão chega aqui na hora.
    const unsubscribe = subscribeCampaign(campaignId, load);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [campaignId, userId]);

  return {
    campaignId,
    campaign,
    live: campaign?.session_status === "live",
    isOwner: campaign !== null && campaign.owner_id === userId,
  };
}
