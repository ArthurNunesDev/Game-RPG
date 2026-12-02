# Game RPG

RPG 3D no navegador para jogar com amigos: contas no Supabase e criador de personagem modular.

**Estado atual:** contas (cadastro, login, recuperação de senha), lista de personagens e criador 3D
(misturar peças de classes, cores, proporções e prévia de animações). O criador pode ser testado sem
conta em `/demo`.

## Decisões

| Tema | Escolha |
| --- | --- |
| Visual | Low-poly modular (KayKit Adventurers, CC0) |
| Gameplay | Híbrido: exploração em tempo real, combate por turnos |
| Plataforma | Navegador: React 19 + TypeScript estrito + Vite + React Three Fiber |
| Backend | Supabase (Auth, Postgres com RLS) |
| Hospedagem | GitHub Pages (`.github/workflows/deploy-pages.yml`) |

## Estrutura

| Parte | Onde |
| --- | --- |
| Catálogo de peças (ids persistidos) | `src/game/character/catalog.ts` |
| Tipo, presets e validação da aparência | `src/game/character/appearance.ts` |
| Montagem do personagem 3D (rebind de skins num esqueleto único) | `src/game/character/ModularCharacter.tsx` |
| Cena do criador | `src/game/character/CharacterViewer.tsx` |
| Auth e acesso a dados | `src/contexts/AuthContext.tsx`, `src/lib/` |
| Schema, RLS e validação no banco | `supabase/migrations/` |
| Pipeline de assets | `scripts/build-character-assets.mjs` |

### Como funciona o personagem modular

As 5 classes do KayKit compartilham o mesmo esqueleto e 76 animações. O criador clona um esqueleto
base uma única vez e religa a ele as malhas (cabeça, tronco, braços, pernas) escolhidas de qualquer
classe; chapéus, capas e armas são presos aos ossos `head`, `chest` e `handslot.*`. As proporções
escalam ossos (`spine`, `head`) e a raiz.

O pipeline de assets separa malhas e animações, remove as trilhas de escala constantes (senão o
mixer sobrescreveria os sliders a cada frame) e comprime com meshopt: ~17,5 MB → 2,7 MB.

## Executar localmente

```bash
npm install
cp .env.example .env.local   # preencha URL e publishable key do Supabase
npm run dev                  # http://localhost:5173/Game-RPG/
```

`npm run build` roda o typecheck e gera `dist/`.

## Banco de dados

```bash
supabase link --project-ref ujaozzgjxhmjwtaiydqq
supabase db push
supabase gen types typescript --linked > src/lib/database.types.ts
```

O projeto está no plano gratuito, que **pausa após cerca de 7 dias sem uso** (o site mostra
"Failed to fetch" ao entrar). Para voltar, use "Restore project" no painel do Supabase.

A validação de `characters.appearance` no Postgres (`private.is_valid_character_appearance`) espelha
o catálogo. Ao adicionar peças em `catalog.ts`, crie uma migration atualizando a função.

## Regerar assets de personagem

```bash
git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 /tmp/kaykit
npm run assets:characters -- /tmp/kaykit/addons/kaykit_character_pack_adventures/Characters/gltf
```

Créditos dos assets em [CREDITS.md](CREDITS.md).
