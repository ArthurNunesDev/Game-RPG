// Sala multijogador do campo de treino sobre Supabase Realtime (presença + broadcast).
// Nada é gravado no banco: posições, golpes e estado dos bonecos vivem só no canal.
//
// Autoridade: o "anfitrião" é quem entrou primeiro (menor joinedAt). Ele define a semente do mapa,
// manda periodicamente o estado dos bonecos e conduz o combate por turnos (ordem e vez).

import type { RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../../lib/supabase";
import type { CharacterAppearance } from "../character/appearance";
import type { Attributes } from "../character/classes";
import type { Locomotion, TargetStatus } from "./types";
import type { Affinity, DamageType } from "../sheet";
import type { StatusId } from "../status";
import type { EncounterState } from "./encounter";
import type { DummyDef } from "./fighters";

export interface PeerInfo {
  readonly id: string;
  readonly name: string;
  readonly heroName: string;
  readonly appearance: CharacterAppearance;
  readonly seed: number;
  readonly mapId: string;
  readonly joinedAt: number;
}

export interface RemoteState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  loco: Locomotion;
  at: number;
}

export type RoomEvent =
  | { type: "act"; from: string; clip: string; nonce: number }
  | { type: "hits"; from: string; fromName: string; ability: string; hits: readonly HitEvent[] }
  | { type: "fx"; from: string; text: string; tone: "heal" | "status"; log: string }
  | { type: "seed"; from: string; seed: number; mapId: string }
  // rosterVersion: o estado só vale para quem já está com o mesmo elenco de criaturas.
  | { type: "targets"; from: string; rosterVersion: number; targets: readonly TargetSnapshot[] }
  | { type: "support"; from: string; fromName: string; to: string; ability: string; kind: "heal" | "status" | "cleanse"; amount: number; statusId: StatusId | "none"; potency: string; turns: number }
  // Combate por turnos: o anfitrião manda o estado; os outros pedem e informam.
  | { type: "encounter"; from: string; state: EncounterState | null; reason: string }
  | { type: "encounterRequest"; from: string; fromName: string; action: "start" | "stop" | "endTurn" }
  | { type: "initiative"; from: string; encounterId: string; total: number; text: string }
  | { type: "vitals"; from: string; hp: number; hpMax: number; dead: boolean }
  | { type: "npcAttack"; from: string; npcId: string; npcName: string; to: string; test: string; damage: string; damageType: DamageType | null; attributes: Attributes | null; statusId: StatusId | "none"; clip: string; outgoing: number }
  // Elenco de criaturas escolhido pelo mestre (vale o de versão mais nova).
  | { type: "roster"; from: string; version: number; author: string; defs: readonly DummyDef[] };

export interface TargetSnapshot {
  readonly id: string;
  readonly hp: number;
  readonly dead: boolean;
  readonly statuses: readonly TargetStatus[];
  readonly position: readonly [number, number, number];
  readonly facing: number;
}

export interface HitEvent {
  readonly targetId: string;
  readonly outcome: "hit" | "crit" | "miss" | "fumble" | "tick";
  readonly amount: number;
  readonly statusId: StatusId | "none";
  readonly statusPotency: string;
  readonly statusTurns: number;
  readonly testText: string;
  /** Como o tipo de dano afetou o alvo (para o texto flutuante e o registro). */
  readonly affinity: Affinity;
}

type Status = "solo" | "connecting" | "online" | "error";

interface Options {
  readonly room: string;
  /** Usa BroadcastChannel (abas do mesmo navegador) em vez do Supabase. */
  readonly local?: boolean;
  readonly self: Omit<PeerInfo, "joinedAt">;
  onEvent(event: RoomEvent): void;
}

const LOCAL_HEARTBEAT_MS = 1000;
const LOCAL_TIMEOUT_MS = 3500;

export function useArenaRoom({ room, self, onEvent, local = false }: Options) {
  const useLocal = local || !supabase;
  const [peers, setPeers] = useState<PeerInfo[]>([]);
  const [status, setStatus] = useState<Status>("connecting");
  const localChannel = useRef<BroadcastChannel | null>(null);
  const [hostId, setHostId] = useState<string>(self.id);
  const remoteStates = useRef(new Map<string, RemoteState>());
  const channelRef = useRef<RealtimeChannel | null>(null);
  const joinedAt = useRef(Date.now());
  const selfRef = useRef(self);
  selfRef.current = self;
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  const applyPeers = useCallback((all: PeerInfo[]) => {
    const host = [...all].sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id))[0];
    setHostId(host?.id ?? selfRef.current.id);
    const others = all.filter((peer) => peer.id !== selfRef.current.id);
    for (const id of remoteStates.current.keys()) if (!others.some((p) => p.id === id)) remoteStates.current.delete(id);
    setPeers(others);
  }, []);

  // Transporte local: presença emulada com batimentos periódicos.
  useEffect(() => {
    if (!useLocal || typeof BroadcastChannel === "undefined") return undefined;
    const channel = new BroadcastChannel(`arena:${room}`);
    localChannel.current = channel;
    const seen = new Map<string, { info: PeerInfo; at: number }>();
    const me = () => ({ ...selfRef.current, joinedAt: joinedAt.current });
    const refresh = () => {
      const now = Date.now();
      for (const [id, entry] of seen) if (now - entry.at > LOCAL_TIMEOUT_MS) seen.delete(id);
      applyPeers([me(), ...[...seen.values()].map((e) => e.info)]);
    };
    channel.onmessage = ({ data }) => {
      const message = data as { kind: string; payload: unknown };
      if (message.kind === "hello" || message.kind === "bye") {
        const info = message.payload as PeerInfo;
        if (message.kind === "bye") seen.delete(info.id);
        else {
          const isNew = !seen.has(info.id);
          seen.set(info.id, { info, at: Date.now() });
          if (isNew) channel.postMessage({ kind: "hello", payload: me() });
        }
        refresh();
      } else if (message.kind === "pos") {
        const p = message.payload as RemoteState & { id: string };
        remoteStates.current.set(p.id, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, loco: p.loco, at: performance.now() });
      } else if (message.kind === "evt") {
        onEventRef.current(message.payload as RoomEvent);
      }
    };
    channel.postMessage({ kind: "hello", payload: me() });
    const heartbeat = window.setInterval(() => {
      channel.postMessage({ kind: "hello", payload: me() });
      refresh();
    }, LOCAL_HEARTBEAT_MS);
    setStatus("online");
    refresh();
    return () => {
      window.clearInterval(heartbeat);
      channel.postMessage({ kind: "bye", payload: me() });
      channel.close();
      localChannel.current = null;
    };
  }, [useLocal, room, applyPeers]);

  useEffect(() => {
    if (useLocal || !supabase) return undefined;
    const client = supabase;
    const channel = client.channel(`arena:${room}`, {
      config: { broadcast: { self: false }, presence: { key: self.id } },
    });
    channelRef.current = channel;
    setStatus("connecting");

    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<PeerInfo>();
        applyPeers(Object.values(state).flatMap((entries) => entries.slice(0, 1)) as PeerInfo[]);
      })
      .on("broadcast", { event: "pos" }, ({ payload }) => {
        const p = payload as RemoteState & { id: string };
        remoteStates.current.set(p.id, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, loco: p.loco, at: performance.now() });
      })
      .on("broadcast", { event: "evt" }, ({ payload }) => onEventRef.current(payload as RoomEvent))
      .subscribe(async (subscribeStatus) => {
        if (subscribeStatus === "SUBSCRIBED") {
          setStatus("online");
          await channel.track({ ...selfRef.current, joinedAt: joinedAt.current });
        } else if (subscribeStatus === "CHANNEL_ERROR" || subscribeStatus === "TIMED_OUT") {
          setStatus("error");
        }
      });

    return () => {
      channelRef.current = null;
      void client.removeChannel(channel);
    };
  }, [useLocal, room, self.id, applyPeers]);

  // Atualiza a presença quando muda o herói, a aparência ou a semente.
  const { name, heroName, appearance, seed, mapId } = self;
  useEffect(() => {
    if (status !== "online" || useLocal) return;
    void channelRef.current?.track({ ...selfRef.current, joinedAt: joinedAt.current });
  }, [status, useLocal, name, heroName, appearance, seed, mapId]);

  const sendPosition = useCallback((state: Omit<RemoteState, "at">) => {
    const payload = { id: selfRef.current.id, ...state };
    if (localChannel.current) localChannel.current.postMessage({ kind: "pos", payload });
    else void channelRef.current?.send({ type: "broadcast", event: "pos", payload });
  }, []);

  const sendEvent = useCallback((event: RoomEvent) => {
    if (localChannel.current) localChannel.current.postMessage({ kind: "evt", payload: event });
    else void channelRef.current?.send({ type: "broadcast", event: "evt", payload: event });
  }, []);

  return { peers, status, isHost: hostId === self.id, hostId, remoteStates, sendPosition, sendEvent };
}

export function randomRoomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 6 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
}
