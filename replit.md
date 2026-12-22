# MirtiloTrack — Sistema de Pesagem de Mirtilo

## Visão Geral

PWA para Android (Chrome) que regista pesagens de caixas de mirtilo em campo. Comunica com uma balança **FFN Baxtran** via RS-232 (USB-OTG + conversor FTDI) usando a Web Serial API. Trabalhadores identificados por QR code; só são autorizadas pesagens de quem deu entrada nesse dia. Ranking diário e exportação CSV.

## Stack

- **Monorepo**: pnpm workspaces
- **Node.js**: 24
- **TypeScript**: 5.9
- **API**: Express 5 + Drizzle ORM + PostgreSQL
- **Frontend**: React + Vite (PWA) + Tailwind CSS + shadcn/ui
- **API codegen**: Orval (OpenAPI → React Query hooks + Zod schemas)
- **Build**: esbuild

## Estrutura

```text
├── artifacts/
│   ├── api-server/         # Express API — porta 8080, rota /api
│   ├── mirtilo-app/        # React + Vite PWA — rota /
│   └── mirtilo-site/       # Página de apresentação do produto (React + Vite, estática)
├── lib/
│   ├── api-spec/           # OpenAPI 3.1 spec + Orval config
│   ├── api-client-react/   # React Query hooks gerados
│   ├── api-zod/            # Zod schemas gerados
│   └── db/                 # Drizzle schema + ligação PostgreSQL
└── scripts/                # Scripts utilitários
```

## Base de Dados

**Tabelas:**
- `workers` — trabalhadores (id, name, active, createdAt)
- `weigh_records` — pesagens (id, workerId, weightGrams, unit, scaleId, rawLine, timestamp, editedAt, **qualityIssues** text[])
- `worker_attendance` — entradas/saídas diárias (id, workerId, date, checkInAt, checkOutAt). Único por (workerId, date).

**Quality issues:** cada pesagem pode ter 0+ tags do conjunto `CALIBRE | PENDUNCULOS | VERDE | MOLE | OUTROS`. Reportadas opcionalmente no momento da pesagem (chips por cima do REGISTAR), editáveis no modal de edição, e agregadas em Ranking (coluna "Ocor." por trabalhador) e Timesheet (coluna "Ocor." por dia + total).

**Seed inicial:** W001–W004 (Maria Silva, João Costa, Ana Pereira, Carlos Matos)

## Leitor de QR/Códigos de Barras (USB HID)

Suporta pistolas HID tipo **Iatech BCST-35** (USB ou Bluetooth, modo teclado). Detalhes:
- Input manual de ID na página de pesagem só identifica o trabalhador no **submit** (Enter / botão OK). Sem `<datalist>` e sem autocomplete (evita matches parciais que escolhiam sempre o mesmo trabalhador).
- `WeighingPage` regista um listener global `keydown` que faz buffer de teclas rápidas (gap < 60ms) e, quando recebe ≥3 caracteres seguidos de Enter, encaminha para `handleQRScan`. Permite trocar de trabalhador mid-shift mesmo com outro já identificado.
- Inputs de texto/textarea/contentEditable são ignorados pelo buffer global para não interferir com edição manual (pesos, nomes, etc.).

## Configuração de ambiente

- A app usa Supabase apenas para `access_logs`. As variáveis no Replit estão sem prefixo (`SUPABASE_URL`, `SUPABASE_ANON_KEY`); o `vite.config.ts` mapeia-as via `define` para `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` em build time. O Supabase é opcional: sem estas variáveis a app arranca na mesma e apenas deixa de registar `access_logs` (aviso na consola).
- `VITE_API_URL` (opcional) — base do API quando não é servido na mesma origem. Usar sempre `apiUrl()` de `src/lib/api.ts` em vez de concatenar a variável.

## API Endpoints

| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/api/healthz` | Health check |
| GET | `/api/workers` | Lista trabalhadores |
| POST | `/api/workers` | Cria trabalhador |
| GET | `/api/workers/:id` | Trabalhador por ID |
| PATCH | `/api/workers/:id` | Actualiza trabalhador |
| DELETE | `/api/workers/:id` | Remove trabalhador |
| GET | `/api/weigh-records` | Lista pesagens (filtros: workerId, date, limit). `date` é interpretado em fuso horário **Europe/Lisbon**. |
| POST | `/api/weigh-records` | Regista pesagem (rejeita 403 se trabalhador inativo ou sem entrada) |
| PATCH | `/api/weigh-records/:id` | Corrige peso (50–10000 g, inteiro). Marca `editedAt`. |
| DELETE | `/api/weigh-records/:id` | Remove pesagem |
| GET | `/api/attendance?date=` | Lista entradas/saídas de um dia (default: hoje). Mostra apenas trabalhadores **ativos**, mais inativos com linha aberta nesse dia (para permitir fechar turno após desativação). |
| POST | `/api/attendance/check-in` | Entrada de um trabalhador (rejeita 403 se inativo) |
| POST | `/api/attendance/check-out` | Saída de um trabalhador (permitida mesmo inativo se já houver linha aberta) |
| POST | `/api/attendance/check-in-all` | Entrada em massa (body: `{workerIds?: string[]}` — opcional; ignora inativos; se omitido aplica a todos os activos; reabre quem já tinha saído) |
| POST | `/api/attendance/check-out-all` | Saída em massa (body: `{workerIds?: string[]}` — opcional; se omitido aplica a todos os que ainda estão no terreno) |
| GET | `/api/reports/daily?date=YYYY-MM-DD` | Ranking diário por kg |
| GET | `/api/reports/export?date=YYYY-MM-DD` | Exporta CSV |
| GET | `/api/workers/:id/timesheet?from=&to=&hourlyRate=` | Folha de horas: dias trabalhados, total horas e valor a pagar |
| GET | `/api/workers/:id/timesheet/export?from=&to=&hourlyRate=` | Exporta folha de horas em CSV |

## Frontend — Páginas

- **`/`** — Pesagem: identificação do trabalhador (QR ou manual), modos Balança e Manual, botão de registo, histórico do dia. Bloqueia se o trabalhador não tem entrada nesse dia.
- **`/attendance`** — Entradas/Saídas diárias: caixa de selecção por trabalhador + barra fixa com 2 botões "Entrada (N)" e "Saída (N)" que aplicam a acção apenas aos seleccionados. Mostra hora de entrada, saída e total trabalhado.
- **`/ranking`** — Ranking diário: filtro por data, ordenação por kg/kg-h/caixas/horas, opção "só com horas registadas", colunas Horas e **Kg/h** (calculados a partir de check-in/check-out reais), kg/h da equipa, exportação CSV.
- **`/workers`** — Gestão de trabalhadores: listagem, pesquisa, criação, badges QR e **Folha de Horas** (modal por trabalhador com filtro de datas, valor/hora editável, cálculo automático do valor a pagar e exportação CSV). Botão Power por cartão para **ativar/desativar** (confirma na desativação) + filtro "Mostrar todos / Só ativos". Modal de edição com nome, switch ativo/inativo e Apagar (preferir desativar para preservar histórico). Inativos: nome riscado, pill vermelha "Inativo".

## Página de apresentação (`artifacts/mirtilo-site`)

Site de uma só página que apresenta o produto: demonstração animada do ecrã de pesagem, passos de utilização, funcionalidades, relatórios e equipamento. Mesma stack e mesmos tokens de marca da app (React, Vite, Tailwind), com `framer-motion` para as animações. É estático: não fala com a API.

- Todos os números vêm de `src/lib/demo.ts` e são **dados de demonstração**.
- `VITE_APP_URL` (opcional) — endereço da app; quando definido, aparecem os botões "Abrir a app".
- `BASE_PATH` (opcional) — caminho base, se o site for servido numa subpasta.
- Desenvolvimento: `pnpm --filter @workspace/mirtilo-site run dev` (porta 5174). Build: `pnpm --filter @workspace/mirtilo-site run build` → `artifacts/mirtilo-site/dist`.

## Componentes-chave

- `ChecklistModal.tsx` — Modal de verificação diária obrigatório (localStorage para controlo diário, data local)
- `Layout.tsx` — Header com logótipo, estado da balança, botão "Ligar balança" e terminar sessão + navegação inferior (4 separadores: Pesar, Entrada/Saída, Ranking, Equipa)
- `Logo.tsx` — Marca MirtiloTrack (mesmo desenho de `public/favicon.svg` e dos ícones em `public/icons/`)
- `Modal.tsx` — Base de todos os modais (role="dialog", Escape, animação). Usar sempre este componente para novos modais.
- `ConfirmProvider.tsx` — `useConfirm()` substitui `window.confirm`: `if (!(await confirm({ title, destructive }))) return;`
- `ShiftEditorModal.tsx` — Criar/editar um turno (partilhado por Entradas/Saídas e Folha de Horas)
- `QualityChips.tsx` — Chips de ocorrências de qualidade (seleccionáveis e badges compactos)
- `components/workers/` — Modais da página Equipa (novo, editar, QR/código de barras, folha de horas) e exportação PDF da folha de horas
- `components/ranking/ranking-export.ts` — Cartão de ranking para exportar em PNG/PDF
- `lib/brand.ts` — Nome da app e cores de marca (usar `APP_NAME`, nunca escrever o nome à mão)
- `lib/format.ts` — `todayISO`, `fmtTime`, `fmtHours`, `fmtDate`, `localDateTimeToISO`
- `lib/api.ts` — `apiUrl()` e chamadas tipadas para endpoints fora do OpenAPI (`/reports/range`, `/attendance/shift/bulk-update`)
- `lib/export-image.ts` — Captura PNG/PDF (html-to-image e jsPDF carregados a pedido)
- `lib/supabase.ts` — `logAccess(role)`: registo de acessos, sem bloquear o login (cliente Supabase carregado a pedido)
- `hooks/use-online.ts` — Estado da ligação; o `Layout` mostra um aviso quando não há internet

## Tabelas, pesquisa e filtros

Todas as listagens usam as mesmas peças, para ficarem compactas e coerentes:

- `components/DataTable.tsx` — classes de tabela compacta (`tableClass`, `thClass`, `tdClass`, `trClass`), `SortTh` (cabeçalho ordenável), `WorkerCell` (nome + ID, empilhados no telemóvel) e `TableEmpty`.
- `components/SearchInput.tsx` — caixa de pesquisa com botão de limpar; usar com `matchesQuery` de `lib/search.ts` (ignora acentos, várias palavras em qualquer ordem).
- `components/FilterChips.tsx` — `FilterBar`, `FilterChips` (escolha única com contagens), `ToggleChip` e `FilterSummary` ("N de M · Limpar filtros").
- `hooks/use-sort.ts` + `compareValues` — estado e comparação de ordenação (valores em falta ficam sempre no fim).

Onde: Ranking (ranking e pesagens), Entrada/Saída (lista e modal de turnos), Equipa (tabela em vez de cartões) e Folha de Horas.

## Notas de comportamento (UX)

- O `Layout` é montado uma vez em `App.tsx`; as páginas Entrada/Saída, Ranking e Equipa são carregadas a pedido (`React.lazy`) e pré-carregadas em segundo plano após o login.
- **Pesar**: trabalhador sem entrada tem botão "Dar entrada agora"; a última caixa registada pode ser anulada ("Anular"); o botão REGISTAR fica fixo acima da navegação; Enter no peso manual regista; o modo (Balança/Manual) é lembrado por dispositivo.
- **Balança**: religa automaticamente à porta já autorizada (se for só uma); leituras repetidas não provocam re-render; `localStorage.mirtilo_scale_debug = "1"` volta a registar cada linha na consola.
- **Entrada/Saída**: filtros por estado (Por entrar / No terreno / Já saíram) e pesquisa; "Seleccionar todos" actua só sobre a lista visível.
- **Ranking**: intervalo de datas validado; ordenar por kg/h deixa quem não tem horas no fim; CSV e separador "Pesagens" referem-se sempre ao primeiro dia do intervalo.
- **Equipa**: novo trabalhador recebe sugestão do próximo ID livre e abre o cartão QR ao guardar; cartões exportados a 4× para impressão.
- `use-scale.ts` — Hook Web Serial API (9600 8N1, parser regex `ST,GS:`)
- `use-qr-scanner.ts` — Hook jsQR para scanner de câmara
- `use-beep.ts` — Feedback sonoro (sucesso, erro, aviso)

## Protocolo FFN Baxtran

- Baud: 9600 | Data: 8 | Parity: None | Stop: 1 | Modo: StC
- Formato: `ST,GS: X.XXXXkg\r\n`
- Overload: `----` | Underload: `lo -` | Bateria baixa: `bA lo`
- DB9 pin 2(RXD)↔3(TXD), pin 5(GND)
- `scaleId` registado: `FFN-BAXTRAN-01` (balança) ou `MANUAL-MANUAL` (entrada manual)

## Simulador de balança

Para testar sem a balança física (qualquer browser, mesmo sem Web Serial):

- Ligar: abrir a app com `?simulador=1` (fica lembrado no dispositivo). Desligar: `?simulador=0` ou "Desativar" no painel. Em desenvolvimento há também o atalho "Testar com balança simulada" no separador Balança.
- `lib/scale-simulator.ts` cria uma porta série falsa que envia as mesmas tramas da FFN (`ST,GS:+  1.234kg\r\n`, 10 por segundo, em pedaços como no Bluetooth). O `use-scale.ts` usa-a em vez de `navigator.serial`, por isso o parser, a estabilidade, o watchdog e a recuperação de erros são os de produção.
- `components/ScaleSimulatorPanel.tsx` — painel flutuante: modo **Manual** (peso escolhido, sobrecarga) e **Automático** (põe e tira caixas com pesos ao acaso), mais "Pausar envio" e "Cortar ligação" para testar falhas.
- As pesagens feitas com o simulador ficam com `scaleId` `SIMULADOR-01` e aparecem como "simulador" no histórico.

## Modos de Pesagem

A página de pesagem tem 2 modos seleccionáveis por separadores:

| Modo | Descrição |
|------|-----------|
| **Balança** | Leitura directa via Web Serial API (FFN Baxtran) |
| **Manual** | Campo numérico para introdução directa em gramas |

O botão "REGISTAR" usa a fonte activa. O histórico do dia mostra a origem de cada pesagem com cor e ícone.

## Módulo Entradas/Saídas

- Cada trabalhador faz uma única entrada/saída por dia (registo idempotente).
- Pesagens só são aceites se houver entrada activa (sem saída) nesse dia — caso contrário API devolve 403.
- Botões "Entrada — Todos" e "Saída — Todos" para arranque e fim de dia em massa.
- Horas trabalhadas calculadas como `(checkOutAt − checkInAt)` em horas decimais.
- **Trabalhadores inativos** não aparecem na lista (e API rejeita check-in/pesagem). Excepção: se já tinham linha aberta para o dia quando foram desativados, continuam visíveis para que o turno possa ser fechado normalmente.

## Anti-error UX

- Peso válido: **50 g – 10 000 g**
- Bloqueio de pesagem se trabalhador sem entrada para hoje (com link directo para Entradas/Saídas)
- Confirmação para re-pesagem em menos de 15 s
- Debounce de 1.5 s no botão de registo
- Checklist diário obrigatório ao lançar a app

## Workflows

- `artifacts/api-server: API Server` — dev server do backend
- `artifacts/mirtilo-app: web` — dev server do frontend

## Comandos Úteis

```bash
# Codegen OpenAPI → hooks/schemas
pnpm --filter @workspace/api-spec run codegen

# Push schema para DB
pnpm --filter @workspace/db run push

# Build API
pnpm --filter @workspace/api-server run build

# Build Frontend
pnpm --filter @workspace/mirtilo-app run build
```

## TypeScript & Composite Projects

- `tsconfig.base.json` — opções partilhadas (composite, bundler resolution, es2022)
- `tsc --build --emitDeclarationOnly` — typecheck completo (correr da raiz)
- Cada package tem `references` para os seus deps no tsconfig
