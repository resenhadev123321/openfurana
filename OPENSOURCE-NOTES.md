# Kobi / Furana — build de código aberto

Fonte do app (conteúdo do `resources/app.asar`, versão 4.9.30) com:

- validação de conta desligada;
- nome de usuário obrigatório na primeira abertura;
- Avisos (feed da equipe) e a aba Avisos removidos.

## O que foi mudado

| Arquivo | Mudança |
|---|---|
| `license.js` | Flag `OPEN_BUILD = true`. `licensed()` sempre `true`, `isLaunch()` sempre `false`, e `status()` / `isRevoked()` / `bindKey()` / `fromEmail()` não falam com o servidor. |
| `main.js` | `checkRevoked()` e `openActivate()` viram no-op. Boot segue direto para o app. |
| `main.js` | Gate de nome: sem `settings.namePrompted` ou sem `settings.userName`, abre `src/name.html` e não inicializa o resto. |
| `main.js` | Removido o handler IPC `news:get` (`/avisos`). |
| `preload.js` | `openBuild: true`, `nameSet`/`nameQuit`; removidos `licenseOpen` e `newsGet`. |
| `src/name.html` | Tela de nome (480×360, frameless): botão só libera com texto, Enter confirma, ✕ encerra o app. |
| `src/panel.js` | Removidos: aba Avisos (`TABS`), card de Avisos do Início, view `vAvisos`, estado `AVISOS`, `loadAvisos`/`markAvisos`, botão do sininho na barra de cima, bagulho do contador e a entrada da busca. |
| `src/notch.js` | Removido `avisosCheck` (o feed de avisos não empurra mais nada pro sininho do entalho). |
| `src/panel.js` | Minha conta mostra "Código aberto / Sem validação de conta" em vez de "Não ativo". |

O nome do sistema (`os.userInfo()`) não é mais usado como fallback. A condição no
`boot()` é `(!state.settings.namePrompted || !state.settings.userName)`; para pedir o
nome em toda abertura, troque por `true`.

## Reverter

- Modo licenciado: `license.js` → `const OPEN_BUILD = false;`
- Avisos: voltam só com o código original (foram removidos, não desativados).

## Rodar em desenvolvimento

```bash
npm install          # se as dependências não estiverem em node_modules
npx electron .
```

Precisa de display. Em máquina sem tela: `xvfb-run npx electron . --no-sandbox`.
Para dados isolados: `DW_DATA=/tmp/teste npx electron .`.
Para tirar screenshot de uma tela sem abrir janela:
`DW_CAPTURE=/tmp/home.png|panel.html|tab=home npx electron . --no-sandbox`.

## Reempacotar o AppImage

```bash
# 1. reempacotar o app.asar (o koffi tem binários nativos, por isso o unpack-dir)
npx @electron/asar pack . app.asar --unpack-dir node_modules/koffi

# 2. substituir resources/app.asar e resources/app.asar.unpacked no AppDir extraído

# 3. gerar o squashfs
mksquashfs <AppDir> app.squashfs -noappend -comp gzip -b 131072 -no-xattrs -all-root

# 4. juntar com o runtime original (os 188392 primeiros bytes do AppImage original)
head -c 188392 Furana-Linux.AppImage > runtime.bin
cat runtime.bin app.squashfs > Furana-OpenSource.AppImage
chmod +x Furana-OpenSource.AppImage
```

## Antes de publicar

- Escolha uma licença (MIT, Apache-2.0, GPL-3.0...) e coloque o texto em `LICENSE`.
- Revise os assets de terceiros em `assets/`, `src/logos/` e `src/loja/`.
- Nenhuma chave privada ou token de API foi encontrado na fonte; as chaves do usuário
  ficam em `secrets.bin` na pasta de dados, não no código.
