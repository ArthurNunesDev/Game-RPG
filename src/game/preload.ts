import { useGLTF } from "@react-three/drei";
import { DefaultLoadingManager } from "three";
import { CHARACTER_ASSET_URLS } from "./character/ModularCharacter";

/**
 * Baixa e decodifica todos os assets 3D, reportando progresso de 0 a 1.
 * Carregado sob demanda (import dinâmico) para o bundle inicial não incluir o three.js.
 */
export function preloadGameAssets(onProgress: (fraction: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const manager = DefaultLoadingManager;
    const previous = {
      onStart: manager.onStart,
      onProgress: manager.onProgress,
      onLoad: manager.onLoad,
      onError: manager.onError,
    };
    const restore = () => Object.assign(manager, previous);

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      restore();
      onProgress(1);
      resolve();
    };

    let started = false;
    manager.onStart = () => {
      started = true;
    };
    manager.onProgress = (_url, loaded, total) => onProgress(total > 0 ? loaded / total : 0);
    manager.onLoad = finish;
    manager.onError = (url) => {
      restore();
      reject(new Error(`Falha ao carregar ${url}`));
    };

    for (const url of CHARACTER_ASSET_URLS) useGLTF.preload(url);

    // Se tudo já estava em cache, nenhum download começa e o manager não dispara eventos.
    setTimeout(() => {
      if (!started) finish();
    }, 0);
  });
}
