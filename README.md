# Game RPG

RPG 3D no navegador para jogar com amigos: contas no Supabase e criador de personagem modular.

**Estado atual:**

- Tela de carregamento inicial (baixa os assets 3D com progresso), cortina de transição entre telas
  e menu inicial com cena 3D (grupo ao redor de uma fogueira).
- Contas (cadastro, login, recuperação de senha) e seleção de personagem com prévia 3D.
- Criador em 7 etapas: 28 classes jogáveis em 5 grupos (Combate, Precisão, Arcano, Fé e natureza,
  Mortos-vivos), cada uma com atributos, visual e habilidades iniciais próprios; peças humanas e
  mortas-vivas misturáveis e mais de 100 opções na etapa Corpo (abas Cabeça, Corpo e Acessórios):
  barbas, máscaras e óculos, orelhas e chifres, chapéus e coroas, ombreiras, itens nas costas e na
  cintura. Recolor de pele/cabelo/olhos, tinta por região, 5 proporções, 30 armas/escudos,
  distribuição de pontos, desfazer/refazer e zoom no rosto. Testável sem conta em `/demo`.
- Papéis como no REALMS (mestre, jogador, observador), escolhidos após o login; a interface muda
  conforme o papel. Área logada com menu lateral: início, campanhas, heróis, bestiário, mapas,
  dados, guia de regras e conta.
- Ficha do personagem: recursos (vida/mana/vigor), defesa, iniciativa, identidade, inventário,
  anotações e habilidades de combate (ataque, ativa, magia, reação, passiva) com teste, dano/cura,
  crítico, condição, custo, alcance, alvo e recarga. Cada classe começa com habilidades sugeridas.
- Mestre: campanhas com PIN fixo, bestiário de inimigos/aliados/neutros (com aparência 3D e ficha),
  escolha de mapa e abertura/encerramento da sessão; lobby ao vivo via Supabase Realtime.
- Campo de treino (`/arena`): mapa aleatório com semente (`?seed=`), movimento em 3ª pessoa
  (WASD, Shift, Espaço), bonecos de treino (ou criaturas do bestiário, para o mestre) e as
  habilidades da ficha nas teclas 1–9, com teste contra defesa, crítico, área, condições, custo
  de mana/vigor, recarga, números flutuantes e log de combate. Funciona sem conta.
- Treino em conjunto: cada campo é uma sala (`?room=`) sincronizada pelo Supabase Realtime
  (presença + broadcast, sem tabelas). Pela campanha, todos caem na sala `c-<id>`; fora dela,
  o link da página é o convite. Posições interpoladas, animações, golpes e bonecos compartilhados;
  quem entrou primeiro é o anfitrião e define o mapa. `?local=1` usa BroadcastChannel (abas do
  mesmo navegador) para testar sem rede.
- Mapas provisórios por tema (floresta, cripta, deserto, neve, pântano, ruínas), gerados por
  semente e ligados ao catálogo de mapas da campanha.
- Condições com mecânica (`src/game/status.ts`): veneno, queimadura, sangramento, regeneração,
  atordoado, lento, acelerado, enfraquecido, enfurecido, vulnerável, protegido, abençoado e escudo.
  Itens consumíveis (poções, antídoto, arremessáveis), purificar, cura e bônus em aliados,
  armadura, imunidades e bonecos que revidam (opcional) no campo de treino.
- Combate por turnos (botão "Combate por turnos" no campo de treino): todos na sala rolam a
  iniciativa da ficha, o anfitrião fecha a ordem e passa a vez. Cada turno tem ação padrão,
  movimento (o deslocamento da ficha, gasto ao andar), ação bônus (itens) e uma reação por rodada,
  usável fora da vez; o custo de cada habilidade vem do campo "Ação" da ficha. Condições,
  recargas e recuperação de mana/vigor contam por turno; criaturas andam até o herói mais
  próximo e atacam; quem cai fica fora até o fim (vitória, derrota ou encerramento manual).
- Tipos de dano (corte, perfuração, impacto, fogo, gelo, raio, veneno, necrótico, sagrado,
  arcano) em habilidades e arremessáveis; na ficha, resistência (½), fraqueza (×1,5) ou
  imunidade por tipo. Equipamentos com espaço (arma, mão secundária, armadura, cabeça, dois
  acessórios), bônus de defesa, armadura, acerto, dano e máximos, e resistência concedida.
- O mestre escolhe as criaturas da sala (painel "Criaturas": bonecos de treino ou fichas do
  bestiário, até 8); o elenco é sincronizado para todos.
- Sessão ao vivo da campanha: itens usados no campo saem da ficha no banco pela função
  `consume_item` (atômica, respeita a RLS). A página da ficha detecta alterações feitas em
  outro lugar antes de salvar, em vez de sobrescrever.
- Celular, tablet e qualquer tamanho de tela, em pé ou deitado: áreas seguras (entalhe e barra de
  gestos), menu lateral recolhível, criador com o modelo sempre à vista e o painel rolando por
  dentro, conteúdo centralizado em telas largas. No campo de treino, controles de toque
  (analógico que corre na borda, pular, próximo alvo), arrastar para girar a câmera, pinça para
  zoom, segurar um botão para ver os detalhes, opções da barra num menu compacto, registro de
  combate num botão e tela cheia onde o navegador permite. Teclado e mouse continuam como antes.
- Configurações (menu inicial, menu lateral ou engrenagem no campo de treino; abrem por cima da
  tela pelo endereço `#configuracoes`, e voltar fecha):
  - Visual: 7 temas ou cores próprias (destaque, fundo, painéis e texto, com ajuste automático de
    contraste), cantos, enfeites das molduras, alto contraste e animações.
  - Texto: qualquer fonte, para o texto e para os títulos (sugestões, qualquer família do Google
    Fonts pelo nome, fontes instaladas no aparelho ou arquivo .ttf/.otf/.woff/.woff2), tamanho,
    peso e espaçamento.
  - Jogo: qualidade gráfica, desfoque dos painéis, FPS, sensibilidade da câmera, nomes sobre os
    personagens e números de dano. Controles: analógico automático/sempre/nunca, tamanho e lado.
  - Dados: exportar, importar e restaurar. Com conta, tema, fontes e opções de jogo vão para
    outros aparelhos (tabela `user_settings`, vence a mudança mais recente); tamanho do texto,
    gráficos e controles de toque ficam em cada aparelho.

## Decisões

| Tema | Escolha |
| --- | --- |
| Visual | Low-poly modular (KayKit Adventurers + Skeletons, CC0) |
| Gameplay | Híbrido: exploração em tempo real, combate por turnos |
| Plataforma | Navegador: React 19 + TypeScript estrito + Vite + React Three Fiber |
| Backend | Supabase (Auth, Postgres com RLS) |
| Hospedagem | GitHub Pages (`.github/workflows/deploy-pages.yml`) |

## Estrutura

| Parte | Onde |
| --- | --- |
| Catálogo de peças (ids persistidos) | `src/game/character/catalog.ts` |
| Classes e atributos | `src/game/character/classes.ts` |
| Shader de recolor da paleta | `src/game/character/paletteMaterial.ts` |
| Acessórios modelados em código (barbas, chapéus, ombreiras...) | `src/game/character/accessories.ts`, `modeler.ts` |
| Espaço do esqueleto e superfícies medidas (rosto, cabelo, tronco) | `src/game/character/rigSpace.ts`, `surfaceTables.ts` |
| Carregamento inicial e transições | `src/app/` |
| Cenas 3D (menu) | `src/game/scenes/` |
| Nome do jogo e dicas de carregamento | `src/config.ts` |
| Ficha e habilidades | `src/game/sheet.ts`, `src/pages/SheetPage.tsx` |
| Fórmulas de dados (`1d20+FOR`) | `src/game/dice.ts` |
| Campanhas, membros e PIN | `src/lib/campaigns.ts`, RPC `join_campaign` |
| Catálogo de mapas | `src/game/maps.ts` |
| Campo de treino (gerador, cena, combate) | `src/game/arena/`, `src/pages/ArenaPage.tsx` |
| Controles de toque do campo de treino | `src/game/arena/TouchControls.tsx` |
| Media queries, modo de toque e tela cheia | `src/app/useViewport.ts` |
| Configurações (modelo, tema, fontes, tela, sincronização) | `src/settings/` |
| Layout logado (menu lateral) | `src/app/AppShell.tsx` |
| Tipo, presets e validação da aparência | `src/game/character/appearance.ts` |
| Montagem do personagem 3D (rebind de skins num esqueleto único) | `src/game/character/ModularCharacter.tsx` |
| Cena do criador | `src/game/character/CharacterViewer.tsx` |
| Auth e acesso a dados | `src/contexts/AuthContext.tsx`, `src/lib/` |
| Schema, RLS e validação no banco | `supabase/migrations/` |
| Pipeline de assets | `scripts/build-character-assets.mjs` |

### Como funciona o personagem modular

Os dois packs do KayKit (Adventurers e Skeletons) compartilham o mesmo esqueleto e as animações. O criador clona um esqueleto
base uma única vez e religa a ele as malhas (cabeça, tronco, braços, pernas) escolhidas de qualquer
classe; chapéus, capas e armas são presos aos ossos `head`, `chest` e `handslot.*`. As proporções
escalam ossos (`spine`, `head`) e a raiz.

Barbas, chifres, chapéus novos, ombreiras e acessórios de costas e cintura são gerados em código
(`accessories.ts`) a partir de primitivas (tubos, chapas, tornos, superelipsoides) e pintados com
células das mesmas paletas, então seguem o estilo dos KayKit e as cores do criador. Eles são
descritos no espaço do modelo, encaixados em superfícies medidas por raycast nos modelos
(`surfaceTables.ts`) e convertidos para o espaço do osso onde ficam presos (`rigSpace.ts`). Armas e
escudos dos packs também podem ir nas costas ou na cintura: um quadro no espaço do modelo faz o papel
da mão. A aparência salva é a versão 3; fichas da versão 2 são convertidas ao ler.

As texturas são paletas 8×4; nas dos Adventurers as três primeiras células são pele, cabelo e olhos.
Um shader recolore essas células preservando o gradiente e aplica a tinta da região só no resto.

O pipeline de assets separa malhas e animações, remove trilhas de escala (e os clipes que animam
escala, senão o mixer sobrescreveria os sliders) e comprime com meshopt: ~37 MB → 4 MB.

## Executar localmente

```bash
npm install
cp .env.example .env.local   # preencha URL e publishable key do Supabase
npm run dev                  # http://localhost:5173/Game-RPG/
```

`npm run build` roda o typecheck e gera `dist/`.

## Banco de dados

```bash
supabase link --project-ref gjkmjgfctpxvmdohbomd
supabase db push
supabase gen types typescript --linked > src/lib/database.types.ts
```

O projeto está no plano gratuito, que **pausa após cerca de 7 dias sem uso** (o site mostra
"Failed to fetch" ao entrar). Para voltar, use "Restore project" no painel do Supabase.

A validação no Postgres espelha o código do cliente: `private.is_valid_character_appearance`
(catálogo) e `private.class_base_attributes` / `private.is_valid_character_attributes` (classes).
Ao adicionar peças ou classes, crie uma migration atualizando essas funções.

## Regerar assets de personagem

```bash
git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 /tmp/adventurers
git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0 /tmp/skeletons
npm run assets:characters -- /tmp/adventurers /tmp/skeletons
```

Créditos dos assets em [CREDITS.md](CREDITS.md).
