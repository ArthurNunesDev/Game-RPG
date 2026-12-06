// Escolha de fonte: sugestões (cada uma escrita na própria fonte), qualquer família do Google
// Fonts pelo nome, fontes instaladas no aparelho e arquivo enviado (.ttf, .otf, .woff, .woff2).

import { FolderOpen, RotateCcw, Search, Upload } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { retryFonts, useFontStatus } from "./apply";
import { FONT_FILE_ACCEPT, FONT_FILE_MAX_BYTES, loadFontFile, saveFontFile, type FontRole } from "./fontFiles";
import { canListLocalFonts, fontStack, isFontInstalled, listLocalFonts, loadGoogleFont, readableFont, registerFontFile } from "./fonts";
import { BODY_FONTS, DISPLAY_FONTS, cleanFontName, findFontPreset, fontKey, type FontChoice } from "./model";
import { getSettings } from "./store";

interface FontPickerProps {
  readonly role: FontRole;
  readonly label: string;
  readonly value: FontChoice;
  onChange(choice: FontChoice): void;
}

type Note = { readonly tone: "info" | "ok" | "error"; readonly text: string } | null;

const titleCase = (name: string) => name.replace(/\b\p{L}/gu, (letter) => letter.toUpperCase());

function sourceLabel(choice: FontChoice): string {
  switch (choice.source) {
    case "google":
      return "Google Fonts";
    case "local":
      return "instalada neste aparelho";
    case "file":
      return "arquivo enviado";
    default:
      return "";
  }
}

export function FontPicker({ role, label, value, onChange }: FontPickerProps) {
  const presets = role === "body" ? BODY_FONTS : DISPLAY_FONTS;
  const status = useFontStatus()[role];
  const inputId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const [storedFile, setStoredFile] = useState<string | null>(null);
  const [localFonts, setLocalFonts] = useState<string[] | null>(null);
  const [localFilter, setLocalFilter] = useState("");
  const custom = findFontPreset(presets, value) ? null : value;

  // Prévia: cada sugestão do Google Fonts é carregada para aparecer escrita na própria fonte.
  useEffect(() => {
    for (const preset of presets) {
      if (preset.choice.source === "google") void loadGoogleFont(preset.choice.family, preset.weights);
    }
  }, [presets]);

  useEffect(() => {
    let active = true;
    loadFontFile(role)
      .then((stored) => active && setStoredFile(stored?.name ?? null))
      .catch(() => active && setStoredFile(null));
    return () => {
      active = false;
    };
  }, [role]);

  const pick = (choice: FontChoice) => {
    setNote(null);
    onChange(choice);
  };

  async function applyTypedName() {
    const family = cleanFontName(typed);
    if (!family || busy) return;
    setBusy(true);
    setNote({ tone: "info", text: `Procurando “${family}”...` });
    try {
      for (const candidate of [...new Set([family, titleCase(family)])]) {
        const result = await loadGoogleFont(candidate);
        if (result.ok) {
          onChange({ source: "google", family: candidate });
          setNote({ tone: "ok", text: `Usando “${candidate}” do Google Fonts.` });
          setTyped("");
          return;
        }
      }
      if (isFontInstalled(family)) {
        onChange({ source: "local", family });
        setNote({ tone: "ok", text: `Usando “${family}”, instalada neste aparelho.` });
        setTyped("");
        return;
      }
      setNote({ tone: "error", text: `Não encontrei “${family}” no Google Fonts nem neste aparelho. Confira o nome em fonts.google.com (sem internet, só as fontes instaladas funcionam).` });
    } finally {
      setBusy(false);
    }
  }

  async function showLocalFonts() {
    setNote(null);
    try {
      setLocalFonts(await listLocalFonts());
    } catch (error) {
      const denied = error instanceof Error && (error.name === "NotAllowedError" || error.name === "SecurityError");
      setNote({
        tone: "error",
        text: denied ? "O navegador não deu permissão para ver as fontes do computador." : error instanceof Error ? error.message : "Não foi possível listar as fontes.",
      });
    }
  }

  async function uploadFile(file: File) {
    if (file.size > FONT_FILE_MAX_BYTES) {
      setNote({ tone: "error", text: "Arquivo grande demais (máximo 8 MB)." });
      return;
    }
    setBusy(true);
    setNote({ tone: "info", text: "Lendo o arquivo..." });
    try {
      const data = await file.arrayBuffer();
      if (!(await readableFont(data))) {
        setNote({ tone: "error", text: "Esse arquivo não parece ser uma fonte que o navegador consegue usar (use .ttf, .otf, .woff ou .woff2)." });
        return;
      }
      const name = cleanFontName(file.name.replace(/\.(ttf|otf|woff2?)$/i, "")) || "Fonte enviada";
      await saveFontFile({ role, name, data, savedAt: Date.now() });
      await registerFontFile(role, data);
      setStoredFile(name);
      onChange({ source: "file", family: name });
      retryFonts(getSettings());
      setNote({ tone: "ok", text: `Usando “${name}”. O arquivo fica guardado neste aparelho.` });
    } catch (error) {
      setNote({ tone: "error", text: error instanceof Error ? error.message : "Não foi possível usar o arquivo." });
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  const filteredLocal = useMemo(() => {
    if (!localFonts) return [];
    const query = localFilter.trim().toLocaleLowerCase("pt-BR");
    return (query ? localFonts.filter((family) => family.toLocaleLowerCase("pt-BR").includes(query)) : localFonts).slice(0, 400);
  }, [localFonts, localFilter]);

  const selectedKey = fontKey(value);
  const fileChoice: FontChoice | null = storedFile ? { source: "file", family: storedFile } : null;

  return (
    <div className="font-picker">
      <div className="font-options" role="radiogroup" aria-label={label}>
        {presets.map((preset) => (
          <button
            key={preset.id}
            type="button"
            role="radio"
            aria-checked={fontKey(preset.choice) === selectedKey}
            className={fontKey(preset.choice) === selectedKey ? "font-option active" : "font-option"}
            onClick={() => pick(preset.choice)}
          >
            <span className="font-option-sample" style={{ fontFamily: fontStack(preset.choice, role) }}>
              {preset.label}
            </span>
            {preset.note && <small>{preset.note}</small>}
          </button>
        ))}
        {custom && custom.source !== "file" && (
          <button type="button" role="radio" aria-checked className="font-option active" onClick={() => pick(custom)}>
            <span className="font-option-sample" style={{ fontFamily: fontStack(custom, role) }}>
              {custom.family}
            </span>
            <small>{sourceLabel(custom)}</small>
          </button>
        )}
        {fileChoice && (
          <button
            type="button"
            role="radio"
            aria-checked={fontKey(fileChoice) === selectedKey}
            className={fontKey(fileChoice) === selectedKey ? "font-option active" : "font-option"}
            onClick={() => pick(fileChoice)}
          >
            <span className="font-option-sample" style={{ fontFamily: fontStack(fileChoice, role) }}>
              {fileChoice.family}
            </span>
            <small>arquivo enviado</small>
          </button>
        )}
      </div>

      {status.key === selectedKey && status.state === "loading" && <p className="settings-note">Carregando a fonte...</p>}
      {status.key === selectedKey && status.state === "missing" && (
        <p className="settings-note error">
          Não foi possível carregar esta fonte agora; o texto usa a padrão até ela chegar.{" "}
          <button type="button" className="link-btn" onClick={() => retryFonts(getSettings())}>
            <RotateCcw size={12} /> Tentar de novo
          </button>
        </p>
      )}
      {status.key === selectedKey && status.state === "file-missing" && (
        <p className="settings-note error">O arquivo desta fonte foi enviado em outro aparelho. Envie o arquivo aqui também para usá-la.</p>
      )}

      <details className="font-more">
        <summary>Usar outra fonte</summary>
        <form
          className="font-search"
          onSubmit={(event) => {
            event.preventDefault();
            void applyTypedName();
          }}
        >
          <label htmlFor={inputId} className="settings-hint">
            Qualquer família do{" "}
            <a href="https://fonts.google.com" target="_blank" rel="noreferrer">
              Google Fonts
            </a>{" "}
            ou instalada neste aparelho, pelo nome.
          </label>
          <div className="font-search-row">
            <input id={inputId} className="settings-input" value={typed} onChange={(event) => setTyped(event.target.value)} placeholder="Ex.: Playfair Display" maxLength={64} autoComplete="off" spellCheck={false} />
            <button type="submit" className="btn" disabled={busy || cleanFontName(typed) === ""}>
              <Search size={15} /> Usar
            </button>
          </div>
        </form>
        <div className="font-more-actions">
          {canListLocalFonts() && (
            <button type="button" className="btn btn-ghost" onClick={() => void showLocalFonts()} disabled={busy}>
              <FolderOpen size={15} /> Fontes do computador
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={() => fileInput.current?.click()} disabled={busy}>
            <Upload size={15} /> Enviar arquivo de fonte
          </button>
          <input
            ref={fileInput}
            type="file"
            accept={FONT_FILE_ACCEPT}
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadFile(file);
            }}
          />
        </div>
        {localFonts && (
          <div className="local-fonts">
            <input className="settings-input" value={localFilter} onChange={(event) => setLocalFilter(event.target.value)} placeholder={`Filtrar ${localFonts.length} fontes`} aria-label="Filtrar fontes do computador" />
            <ul>
              {filteredLocal.map((family) => (
                <li key={family}>
                  <button
                    type="button"
                    className={value.source === "local" && value.family === family ? "active" : undefined}
                    style={{ fontFamily: `"${cleanFontName(family)}", ${fontStack({ source: "bundled", family: "" }, role)}` }}
                    onClick={() => {
                      pick({ source: "local", family: cleanFontName(family) });
                      setNote({ tone: "ok", text: `Usando “${family}”.` });
                    }}
                  >
                    {family}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </details>
      {note && <p className={`settings-note ${note.tone}`}>{note.text}</p>}
    </div>
  );
}
